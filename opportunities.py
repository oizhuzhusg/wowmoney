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

def inputs(names):
    de=CACHE/'de.json'
    outputs={}
    if de.exists():
        data=json.loads(de.read_text())
        exclude=set(data['excluded'])
        for k,x in names.items():
            if not x or len(x)<8 or x[4]!='UNCOMMON' or not x[7] or not x[3] or int(k) in exclude:continue
            kind='w' if x[1]==2 or x[5] in ('SHIELD','HOLDABLE') else 'a'
            table=next((t for level,t in data['rules'][kind] if x[3]<=level),None)
            if table:outputs[k]=data['loot'][str(table)]
    recipes=CACHE/'recipes.json'
    rows=json.loads(recipes.read_text()) if recipes.exists() else {}
    return dict(quests=QUESTS,de=outputs,recipes={k:v for k,v in rows.items() if v})
