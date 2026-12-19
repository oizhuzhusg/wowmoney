"""Cross-reference official recipes against ForeverAuctionatorLedger's DB2 and route data.
Run python3 learn.py PATH_TO_LEDGER_ZIP after recipes.py. No Lua execution.
"""
import collections,json,re,sys,zipfile
from pathlib import Path

root=Path(__file__).resolve().parent
prof=['','鍊金術','鍛造','烹飪','附魔','工程學','急救','製皮','裁縫']
def parse(line):
    return json.loads(re.sub(r'\bnil\b','null',line.replace('{','[').replace('}',']')))

def read_tables(zip_path):
    with zipfile.ZipFile(zip_path) as z:
        text=z.read(next(n for n in z.namelist() if n.endswith('/Source/Data/RecipeSources.lua'))).decode()
    data={}
    for line in text.splitlines():
        if line.startswith('  zones = '):
            data['zones']=['']+parse(line.split(' = ')[1].rstrip(','))
        match=re.match(r'^  (\w+) = \{$',line)
        if match:
            part=data[match[1]]={}
        item=re.match(r'^\[(\d+)\]=(\{.*\}),?$',line)
        if item:part[int(item[1])]=parse(item[2])
    return data

def prepare(db):
    results=collections.defaultdict(list)
    for section in ('recipes','trainer','starter'):
        for key,row in db[section].items():
            v=row+[None]*16
            if section=='recipes':
                skill,spell,out,n,mats=v[1],v[3],v[4],v[5],v[6]
            else:
                skill,spell,out,n,mats=(1 if section=='starter' else v[6]),key,v[3],v[4],v[5]
            if not out or not mats or not n:continue
            info={'skill':skill,'spell':spell,'kind':section}
            if section=='recipes':
                info['pattern']=key
                route=[]
                def npc(i):
                    name,zone,side=db['npcs'].get(i,[None,0,None])
                    if not name or side=='H':return None
                    return name+(' · '+db['zones'][zone] if zone else '')
                def label(s):return s+'（經典對照）'
                for i,name,zone,price,currency,amount,side in db['sold'].get(key,[]):
                    if side!='H':route.append('商人 · '+name+(' · '+db['zones'][zone] if zone else ''))
                if not route and v[8]:
                    route.extend(label('商人 · '+npc(i)) for i in v[8] if npc(i))
                if v[11]:
                    giver=db['quests'].get(v[11],[None])[0]
                    if not giver or db['npcs'].get(giver,['',0,''])[2]!='H':
                        route.append(label('任務 #'+str(v[11])+(' · '+npc(giver) if npc(giver) else '')))
                if v[9]:
                    for i in v[9][::2][:2]:
                        if npc(i):route.append('掉落 · '+npc(i)+('' if v[14] else '（經典對照）'))
                if v[12]:info['rep']=[v[12],v[13]]
                if key==279307:
                    route=['深穴（Barrow Deeps）· 小怪掉落或寶箱／物件，拾取綁定']
                if route:info['route']=list(dict.fromkeys(route))[:4]
            elif section=='trainer' and v[7]!=None:info['fee']=v[7]
            results[(prof[v[0]],out,n,tuple(sorted(zip(mats[::2],mats[1::2]))))].append(info)
    return results

if __name__=='__main__':
    db=read_tables(sys.argv[1])
    index=prepare(db)
    recipes=json.loads((root/'cache/recipes.json').read_text())
    rows={}
    by_product=collections.defaultdict(list)
    for signature,found in index.items():by_product[signature[:3]].extend(found)
    for key,r in recipes.items():
        if not r:continue
        group,out,title,n,materials=r
        signature=tuple(sorted((k,q) for k,q,name in materials))
        matches=index.get((group,out,n,signature),[])
        if not matches and len(by_product[group,out,n])==1:
            matches=[dict(by_product[group,out,n][0],variant=True)]
        if len(matches)==1:
            rows[key]=dict(matches[0],out=out)
    print('matches',len(rows),'skills',sum(bool(x['skill']) for x in rows.values()),'routes',sum(bool(x.get('route')) for x in rows.values()))
    print('examples',rows.get('58889'),rows.get('1378'))
    print('missing',collections.Counter(v[0] for k,v in recipes.items() if v and k not in rows))
    (root/'learning.json').write_text(json.dumps(rows,ensure_ascii=False,sort_keys=True,indent=1)+'\n')
