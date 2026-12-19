"""Read only market levels and daily lows from the owner's initial scan cache."""
import json
from pathlib import Path
from datetime import date,timedelta

def summary(folder):
    if not all((folder/f).exists() for f in ['AU.data','DF.data']):return {}
    df=json.loads((folder/'DF.data').read_text())
    au=json.loads((folder/'AU.data').read_text())
    if df.get('mk')!='rules:1:forever:2:000:Alliance' or not df.get('c'):return {}
    day=(df['t']-1577808000)//86400
    out={'DF':{},'AU':{}}
    for k,item in df['items'].items():
        levels=sorted([row['1'],row['2']] for row in item.get('d',{}).values())
        if not levels:continue
        out['DF'][k]=[df['t'],levels[0][0],levels[:6]]
        a=au.get(k,{})
        if str(day) not in a.get('h',{}):continue
        history={i:a['l'].get(str(i),a['h'][str(i)]) for i in range(day-14,day+1) if str(i) in a['h']}
        out['AU'][k]=[(date(2020,1,1)+timedelta(days=day)).isoformat(),a['m'],[],history]
    return out
