"""Extract classic gear tables as data, without running Lua."""
import io,json,re,sys,urllib.request,zipfile
from pathlib import Path

def build(path=None):
    if path:
        source=Path(path)
    else:
        with urllib.request.urlopen('https://codeload.github.com/gusnino123/goonberg/zip/HEAD',timeout=60) as res:
            source=io.BytesIO(res.read())
    with zipfile.ZipFile(source) as archive:
        def read(name):
            return archive.read(next(f for f in archive.namelist() if f.endswith('/Disenchant/'+name+'.lua'))).decode()
        text=read('Tables')
        excluded=[int(v) for v in re.findall(r'\[(\d+)\] = \d',read('NoDE'))]
    loot={}
    for k,row in re.findall(r'^    \[(\d+)\] = (.*)$',text.split('  rules =')[0],re.M):
        values=re.findall(r'{ (\d+), ([\d.]+), (\d+), (\d+) }',row)
        loot[k]=[[int(m),float(p),int(a),int(b)] for m,p,a,b in values]
    tiers={}
    section=text.split('  rules =')[1].split('  items =')[0]
    for number,name in [(2,'UNCOMMON'),(3,'RARE'),(4,'EPIC')]:
        block=section.split(f'[{number}] = {{')[1].split('\n    },')[0]
        rules={k:[[int(v),int(t)] for v,t in re.findall(r'{ (\d+), (\d+) }',row)]
               for k,row in re.findall(r'([aw]) = (.*)',block)}
        if len(rules)!=2 or not excluded:raise ValueError('Missing rules')
        for rows in rules.values():
            if not rows:raise ValueError('Missing tier')
            for _,t in rows:
                if abs(sum(x[1] for x in loot[str(t)])-1)>0.001:raise ValueError('Unexpected odds')
        tiers[name]=rules
    rules=tiers['UNCOMMON']
    path=Path(__file__).parent/'cache'/'de.json'
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(dict(rules=rules,tiers=tiers,excluded=excluded,loot=loot)))
    print('Disenchant rules',len(rules['a']),len(rules['w']),len(excluded))

if __name__=='__main__':build(sys.argv[1] if len(sys.argv)>1 else None)
