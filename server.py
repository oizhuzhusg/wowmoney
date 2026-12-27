from datetime import date,datetime,timezone,timedelta
from snapshot import summary
from daily import daily_lows, TAIPEI, EPOCH, publication_day
from sales import recent_flow
from activity import inventory_activity
from opportunities import inputs
import hashlib,json,sqlite3,time,re,os,threading,sys
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
ROOT=Path(__file__).resolve().parent
db=ROOT.parent/'tw-normal-alliance.sqlite'
slots=ROOT/'cache'
slots.mkdir(exist_ok=True,mode=0o700)
lock=threading.Lock()

def house(db):
    empty=dict(stamps=[],prices={},depth={},activity={},history=[],daily={},checked=None,flow={})
    if not db.exists():
        return empty

    with sqlite3.connect(db) as c:
        c.execute("BEGIN")
        tables={r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {'checks','prices','depth'} <= tables:
            return empty
        stamps=c.execute('select modified,checked from checks order by checked desc limit 2').fetchall()
        data=c.execute('''select item,min(lowest_copper),sum(quantity) from prices
        join (select kind,max(checked) checked from prices group by kind) using(kind,checked) group by item''')
        prices={i:[p,q] for i,p,q in data}
        depth={i:json.loads(v) for i,v in c.execute('select id,levels from depth')}
        history={}
        since=(datetime.now(timezone.utc)-timedelta(days=1)).isoformat()
        for stamp,item,low in c.execute("""
            SELECT COALESCE(modified,checked),item,min(lowest_copper)
            FROM prices JOIN checks USING(checked,kind)
            WHERE checked>=? GROUP BY checked,kind,item ORDER BY checked DESC
        """,(since,)):
            history.setdefault(stamp,{})[item]=low
        return dict(stamps=[x[0] for x in stamps],checked=stamps[0][1] if stamps else None,prices=prices,depth=depth,
                    daily=daily_lows(db,stamps[0][1]) if stamps else {},
                    flow=recent_flow(c,time.time()),activity=inventory_activity(c),history=list(history.items())[:48])

def archived_prices(path, day):
    """Compare older saves with the same Taipei publication date."""
    if not path.exists():
        return []
    start=datetime.combine(day,datetime.min.time(),TAIPEI).astimezone(timezone.utc)
    end=start+timedelta(days=2)
    with sqlite3.connect(path) as c:
        if c.execute("SELECT count(*) FROM sqlite_master WHERE name IN ('prices','checks')").fetchone()[0]<2:
            return []
        checks={(ts,kind) for ts,kind,modified in c.execute(
            'SELECT checked,kind,modified FROM checks WHERE checked>=? AND checked<?',
            (start.isoformat(),end.isoformat())) if publication_day(modified,ts)==(day-EPOCH).days}
        snapshots={}
        for ts,kind,item,price in c.execute(
                'SELECT checked,kind,item,lowest_copper FROM prices WHERE checked>=? AND checked<? ORDER BY checked',
                (start.isoformat(),end.isoformat())):
            if (ts,kind) in checks:
                values=snapshots.setdefault(ts,{})
                values[item]=min(price,values.get(item,price))
        return list(snapshots.values())[-96:]

def market(offline=False):
    names=slots/'names.json'
    catalog=json.loads(names.read_text()) if names.exists() else {}
    seed={} if offline else summary(slots)
    return dict(**house(db),neutral=house(db.with_name('tw-normal-blackwater.sqlite')),
                names=catalog,seed=seed,**inputs(catalog))

def check(ok):
    if not ok:raise ValueError()

def validate(obj):
    check(type(obj)==dict and obj and set(obj)<={'DF','AU','NDF','NAU'})
    for source,items in obj.items():
        source=source.removeprefix("N")
        check(type(items)==dict and 0<len(items)<=50000)
        for k,row in items.items():
            check(re.fullmatch('[1-9][0-9]{0,8}',k) and type(row)==list and (len(row)==3 or source=="AU" and len(row)==4))
            t,p,levels=row[:3]
            if len(row)==4:
                history=row[3]
                check(type(history)==dict and len(history)<=31)
                for day,low in history.items():
                    check(re.fullmatch('[0-9]{1,5}',day) and type(low) in (int,float) and 0<low<1e13)
            if source=='AU' and type(t)==str:
                check(re.fullmatch(r'\d{4}-\d{2}-\d{2}',t) and date(2020,1,1)<=date.fromisoformat(t)<=datetime.now(timezone(timedelta(hours=8))).date())
            else:
                check(type(t)==int and 0<t<=time.time()+60)
            check(type(p) in (float,int) and 0<p<1e13)
            check(type(levels)==list and (source=='DF' or not levels))
            last=0
            for pair in levels:
                check(type(pair)==list and len(pair)==2)
                a,q=pair
                check(type(a) in (float,int) and last<a<1e13 and type(q)==int and 0<q<=100000000)
                last=a

def page(offline=False):
    html=(ROOT/'page.html').read_text()
    for key,filename in {'FARM_HTML':'farming.html','HUNT_DATA':'hunt_data.js','FARM_JS':'farming.js','WATCH_JS':'watch.js',
                         'TRACK_HTML':'tracker.html','TRACK_JS':'tracker.js',
                         'ENCHANTING':'enchanting.js','ANALYSIS':'analysis.js','DEALS':'deals.js',
                         'VENDOR':'vendor.js','BATCH':'batch.js','BRIEF':'brief.js','ADVENTURE':'adventure.js','FOREVER':'forever.js','INVENTORY':'inventory.js','SUPPLIES':'shopping.js','CROSS':'cross.js','IMPORT':'import.js'}.items():
        html=html.replace('/*'+key+'*/',(ROOT/filename).read_text())
    html=html.replace('/*COLLECTOR*/',json.dumps((ROOT/'Collect-WowMoney.cmd').read_text()))
    payload=json.dumps(market(offline),ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    return html.replace('/*BOOT*/', 'const offline='+json.dumps(offline)+',market='+payload+';')

class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # send_response logs before sending headers. A detached terminal may
        # close stderr while the server is still accepting requests.
        try:
            super().log_message(format, *args)
        except (OSError, ValueError):
            pass

    def reply(self,status,data,mime='application/json'):
        body=(json.dumps(data) if mime=='application/json' else data).encode()
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        route=self.path.split('?')[0]
        if route in ('/','/index.html'):return self.reply(200,page(),'text/html')
        if route.startswith('/history/'):
            try:
                day=date.fromisoformat(route[9:])
                if not 0<=(datetime.now(TAIPEI).date()-day).days<=30:
                    return self.reply(400,{})
                return self.reply(200,[archived_prices(db,day),
                    archived_prices(db.with_name('tw-normal-blackwater.sqlite'),day)])
            except ValueError:
                return self.reply(400,{})
        if route=='/market.json':return self.reply(200,market())
        if route!='/scan':return self.reply(404,{})
        self.scan()

    def scan(self):
        key=self.headers.get('X-WowMoney-Key','')
        if self.path!='/scan' or not re.fullmatch('[a-f0-9]{64}',key):return self.reply(403,{})
        file=slots/(hashlib.sha256(key.encode()).hexdigest()+'.json')
        try:
            if self.command=='POST':
                n=int(self.headers.get('Content-Length','0'))
                check(0<n<=8388608 and self.headers.get_content_type()=='application/json')
                self.connection.settimeout(20)
                obj=json.loads(self.rfile.read(n).decode())
                validate(obj)
            with lock:
                if self.command=='DELETE':file.unlink(missing_ok=True)
                current=json.loads(file.read_text()) if file.exists() else {}
                if self.command=='POST':
                    current.update(obj)
                    temp=file.with_suffix('.tmp')
                    temp.write_text(json.dumps(current))
                    temp.replace(file)
            self.reply(200,current)
        except (TypeError,ValueError,RecursionError):self.reply(400,{})
        except OSError:self.reply(503,{})
    do_POST=do_DELETE=scan

if __name__=='__main__':
    if '--export' in sys.argv:(ROOT/'index.html').write_text(page(True))
    else:
        host='127.0.0.1' if '--local' in sys.argv else '0.0.0.0'
        ThreadingHTTPServer((host,3000),Handler).serve_forever()
