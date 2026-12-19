import json,urllib.request
from pathlib import Path
from collect import fetch

CACHE=Path(__file__).parent/'cache'

def update(ids,headers):
    ids=list(ids)
    for namespace in ['forever','classic1x']:
        lookup(ids,headers,namespace)

def lookup(ids,headers,namespace):
    path=CACHE/'names.json'
    names=json.loads(path.read_text()) if path.exists() else {}
    missing=sorted(int(k) for k in ids if not names.get(str(k)) or
                   (len(names[str(k)])==3 and names[str(k)][1] in [2,4] and names[str(k)][2]==namespace))
    while missing:
        lo=missing[0]
        hi=max(k for k in missing if k<lo+400)
        missing=[k for k in missing if k>hi]
        url=f'https://tw.api.blizzard.com/data/wow/search/item?namespace=static-{namespace}-tw&locale=zh_TW&_pageSize=500&id=[{lo},{hi}]'
        try:
            result,_=fetch('catalog',urllib.request.Request(url,headers=headers))
        except RuntimeError as exc:
            print(exc,flush=True)
            return
        for obj in result['results']:
            x=obj['data']
            k=str(x['id'])
            name=x.get('name',{}).get('zh_TW')
            if name and x.get('item_class') and (namespace=='forever' or k not in names or names[k][2]==namespace):
                names[k]=[name,x['item_class']['id'],namespace]
                if x['item_class']['id'] in (2,4):
                    names[k].extend([x.get('level'),x.get('quality',{}).get('type'),
                                     x.get('inventory_type',{}).get('type'),x.get('sell_price'),x.get('is_equippable')])
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(names,ensure_ascii=False))
        tmp.replace(path)
    print('catalog',len(names),flush=True)
