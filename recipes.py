"""Download official Forever recipes. No Lua execution or third-party recipe database."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import base64,json,os,time,urllib.request
from collect import fetch

def sync():
    pair=os.environ["BLIZZARD_CLIENT_ID"].strip()+":"+os.environ["BLIZZARD_CLIENT_SECRET"]
    auth,_=fetch("OAuth",urllib.request.Request("https://oauth.battle.net/token",
        data=b"grant_type=client_credentials",headers={"Authorization":"Basic "+base64.b64encode(pair.encode()).decode()}))
    def get(path):
        for attempt in range(3):
            try:
                return fetch(path,urllib.request.Request('https://tw.api.blizzard.com/data/wow/'+path+'?namespace=static-forever-tw&locale=zh_TW',
                    headers={'Authorization':'Bearer '+auth['access_token']}))[0]
            except RuntimeError as e:
                if '404' in str(e):return {}
                if attempt==2:raise
                time.sleep(2+attempt)
    def profession(pid):
        prof=get(f'profession/{pid}')
        out=[]
        for tier in prof.get('skill_tiers',[]):
            skill=get(f"profession/{pid}/skill-tier/{tier['id']}")
            for cat in skill.get('categories',[]):
                for r in cat.get('recipes',[]):out.append((str(r['id']),prof['name']))
        return out
    def recipe(pair):
        k,name=pair
        x=get('recipe/'+k)
        product=x.get('crafted_item') or x.get('alliance_crafted_item')
        n=x.get('crafted_quantity',{}).get('value')
        mats=x.get('reagents')
        if not product or not n or not mats or not all(y.get('quantity') and y.get('reagent',{}).get('id') for y in mats):
            return k,None
        return k,[name,product['id'],product.get('name') or x['name'],n,[[y['reagent']['id'],y['quantity'],y['reagent'].get('name')] for y in mats]]
    path=Path(__file__).parent/'cache'/'recipes.json'
    path.parent.mkdir(exist_ok=True)
    data=json.loads(path.read_text()) if path.exists() else {}
    def save():
        tmp=path.with_suffix('.tmp')
        tmp.write_text(json.dumps(data,ensure_ascii=False))
        tmp.replace(path)
        print(len(data),sum(bool(v) for v in data.values()),flush=True)
    with ThreadPoolExecutor(8) as pool:
        jobs=[row for group in pool.map(profession,[186,171,185,129,197,165,164,202,333,40]) for row in group if row[0] not in data]
        print('recipes',len(jobs),flush=True)
        try:
            for k,row in pool.map(recipe,jobs):
                data[k]=row
                if len(data)%50==0:save()
        finally:save()

if __name__=='__main__':sync()
