"""Market analysis inputs. Quest turn-ins curated from Forever zh_TW quest descriptions."""
import json
from pathlib import Path

CACHE=Path(__file__).parent/'cache'
QUESTS=[
 [7791,'捐獻毛料','暴風城',[[2592,60]]],
 [7793,'捐獻絲綢','暴風城',[[4306,60]]],
 [7794,'捐獻魔紋布','暴風城',[[4338,60]]],
 [7795,'捐獻符文布','暴風城',[[14047,60]]],
 [7796,'更多的符文布','暴風城',[[14047,20]]],
 [38,'西部荒野燉肉','西部荒野',[[729,3],[730,3],[731,3],[732,3]]],
 [174,'觀星','暮色森林',[[4371,1]]],
 [92,'赤脊山燉肉','赤脊山',[[1080,5],[1081,5],[2296,5]]],
 [2847,'蠻皮護甲','製皮',[[4304,10]]],
 [2848,'蠻皮護肩','製皮',[[8173,6],[8153,1]]],
 [2849,'蠻皮外衣','製皮',[[8189,2],[8187,2],[8153,1]]],
 [2850,'蠻皮頭盔','製皮',[[8175,2],[8176,2],[8153,1]]],
 [2851,'蠻皮長靴','製皮',[[8193,2],[8197,2],[8153,2]]],
 [2852,'蠻皮護腿','製皮',[[8191,2],[8198,2],[8153,2]]],
 [4781,'魔化金線血袍','術士',[[3577,1]]],
]

def learning():
    rows=json.loads((CACHE.parent/'learning.json').read_text())
    # Manually checked mining products. Keep these separate from the Ledger index.
    for key,out,skill in [(1599,2842,75),(1600,2841,65),(1846,3577,155),(1847,3575,125),
                          (1848,3576,65),(2037,3859,165),(5386,6037,230),(5387,3860,175),
                          (8796,12359,250),(58875,251291,300),(59104,249726,275)]:
        rows[str(key)]=dict(kind='trainer',skill=skill,out=out)
    rows['3324']=dict(kind='starter',skill=1,out=2840)
    rows['8016']=dict(kind='quest',skill=230,out=11371,route=['黑石深淵 · 鬼魂之杯（任務 #4083）'])
    rows['57016']=dict(kind='recipes',skill=300,out=279948,pattern=273097)
    rows['57040']=dict(kind='recipes',skill=300,out=279952,pattern=273122)
    rows['52643']=dict(kind='trainer',skill=20,out=279960,route=['可向採礦訓練師查詢，另有任務取得途徑'])
    rows['12382']=dict(kind='special',skill=310,out=17771,route=['黑翼之巢 · 向大元素師克里希克斯學習，請確認永恆版條件'])
    return rows

def inputs(names):
    de=CACHE/'de.json'
    outputs={}
    if de.exists():
        data=json.loads(de.read_text())
        # Additional wands flagged by Forever Goldmaker. Omit pending game verification.
        exclude=set(data['excluded']) | {11287,11288,11289,11290,217287,249237}
        for k,x in names.items():
            if not x or len(x)<8 or x[1] not in (2,4) or x[5]=='THROWN' or x[4]!='UNCOMMON' or not x[7] or not x[3] or int(k) in exclude:continue
            kind='w' if x[1]==2 or x[5] in ('SHIELD','HOLDABLE') else 'a'
            table=next((t for level,t in data['rules'][kind] if x[3]<=level),None)
            if table:outputs[k]=data['loot'][str(table)]
    recipes=CACHE/'recipes.json'
    rows=json.loads(recipes.read_text()) if recipes.exists() else {}
    return dict(learning=learning(),quests=QUESTS,de=outputs,recipes={k:v for k,v in rows.items() if v})
