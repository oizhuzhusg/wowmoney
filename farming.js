// Curated classic routes. Quantities always come from the player.
const gathering={
 '採礦':[
  [2770,1,'艾爾文森林、丹莫洛','銅礦脈'],[2835,1,'艾爾文森林、丹莫洛','銅礦伴生'],
  [2771,65,'洛克莫丹、赤脊山','錫礦脈'],[2772,125,'阿拉希高地、荒蕪之地','鐵礦脈'],
  [3858,175,'荒蕪之地、塔納利斯','秘銀礦脈'],[10620,245,'安戈洛環形山、燃燒平原','瑟銀礦脈'],
  [12365,245,'安戈洛環形山、燃燒平原','瑟銀伴生'],[12363,275,'冬泉谷、希利蘇斯','富瑟銀礦脈伴生']],
 '採藥':[
  [2447,1,'艾爾文森林、泰達希爾'],[765,1,'艾爾文森林、泰達希爾'],[3358,185,'悲傷沼澤、辛特蘭'],
  [8846,250,'費伍德森林、淒涼之地'],[13464,260,'費伍德森林、安戈洛環形山'],
  [13463,270,'東瘟疫之地、艾薩拉'],[13465,280,'冬泉谷、燃燒平原'],[13466,285,'東瘟疫之地、西瘟疫之地'],
  [13467,290,'冬泉谷'],[13468,300,'冬泉谷、希利蘇斯']],
 '剝皮':[
  [2318,1,'艾爾文森林','低等野獸'],[2319,75,'濕地、暮色森林','野獸'],[4234,150,'荊棘谷','虎、豹'],
  [4304,200,'菲拉斯、塔納利斯','野獸'],[8170,250,'冬泉谷、安戈洛環形山','高等野獸']],
 '釣魚':[[6358,null,'西部荒野、黑海岸','沿岸魚群'],[6359,null,'荊棘谷、濕地','沿岸魚群'],[13422,null,'艾薩拉、菲拉斯','沿岸水域']],
 '刷怪':[
  [2589,null,'西部荒野','迪菲亞人形怪'],[2592,null,'濕地、暮色森林','人形怪'],[4306,null,'血色修道院','人形怪'],
  [4338,null,'祖爾法拉克、塔納利斯','人形怪'],[14047,null,'冬泉谷、東瘟疫之地','人形怪'],[14256,null,'費伍德森林、艾薩拉','薩特'],
  [7078,null,'安戈洛環形山','火元素'],[7080,null,'費伍德森林、東瘟疫之地','水元素'],
  [7082,null,'希利蘇斯','風元素'],[12808,null,'東瘟疫之地','不死族'],[12803,null,'費伍德森林','樹人'],
  [7974,null,'艾薩拉、塔納利斯','巨型蚌殼'],[13926,null,'艾薩拉、塔納利斯','巨型蚌殼稀有產物']]
}
const haul=new Map()
function farmUnit(item,row){
 const vendor=item?.[2]==='forever'?item[6]||null:null
 const unit=materialPrice(row)
 const auction=unit==null||row.risk?null:Math.floor(unit*.95)
 const shop=vendor!=null&&(auction==null||vendor>=auction)
 return {price:shop?vendor:auction,shop}
}
function estimateRun(lines,minutes,expense){
 if(!lines.length||!Number.isInteger(minutes)||minutes<=0||expense<0||
    lines.some(x=>x.price==null||!Number.isInteger(x.qty)||x.qty<=0))return null
 const total=lines.reduce((sum,x)=>sum+x.price*x.qty,0)
 return {total,net:total-expense,hour:Math.floor((total-expense)*60/minutes)}
}
function updateRun(){
 const lines=Array.from(haul,([id,qty])=>({qty,...farmUnit(market.names[id],book[id])}))
 const valid=$('minutes').validity.valid&&$('expenses').validity.valid
 const result=valid?estimateRun(lines,+$('minutes').value,asCopper('expenses')):null
 $('farmRate').textContent=result?'預估每小時 '+cash(result.hour):''
 $('farmTotal').textContent=result?'整批估值 '+cash(result.total)+' · 扣支出後 '+cash(result.net):
   !haul.size?'從下方加入物品，再填寫實際取得的件數。':'請核對耗時、支出、件數與缺少的價格。'
 $('farmReset').disabled=!haul.size
}
function renderHaul(){
 const target=$('harvest')
 target.replaceChildren()
 for(const [id,qty] of haul){
   const line=trackNode(target,'div','','controls')
   trackNode(line,'strong',titleOf(id))
   const field=trackNode(line,'input','')
   field.type='number';field.min=1;field.max=999999;field.required=true;field.value=qty||''
   field.setAttribute('aria-label',titleOf(id)+' 件數')
   const {price,shop}=farmUnit(market.names[id],book[id])
   trackNode(line,'span',(shop?'賣店':'拍賣稅後')+' '+cash(price)+'／件')
   const subtotal=trackNode(line,'strong','')
   field.oninput=()=>{
     const quantity=field.validity.valid?+field.value:0
     haul.set(id,quantity)
     subtotal.textContent=quantity&&price!=null?cash(price*quantity):'待確認'
     updateRun()
   }
   field.oninput()
   trackNode(line,'button','移除','usage').onclick=()=>{haul.delete(id);renderFarm()}
 }
 updateRun()
}
function renderFarm(){
 renderHunts()
 const target=$('farmCards'),query=$('farmSearch').value.trim()
 const kind=$('farmKind').value,skill=+$('farmSkill').value
 const rows=[]
 for(const [group,items] of Object.entries(gathering)){
   if(kind&&group!==kind)continue
   for(const [id,threshold,zone,source] of items){
     if(skill&&threshold&&threshold>skill)continue
     if(query&&String(id)!==query&&![titleOf(id),zone,source].some(t=>t?.includes(query)))continue
     rows.push({id,group,threshold,zone,source,...farmUnit(market.names[id],book[id])})
   }
 }
 $('farmStamp').textContent=feedStatus(market,offline,Date.now())
 $('farmCount').textContent=rows.length+' 種'
 target.replaceChildren()
 for(const r of rows.sort((a,b)=>(b.price??-1)-(a.price??-1))){
   const card=trackNode(target,'section','')
   trackNode(card,'small',r.group+(r.threshold?' · 技能參考 '+r.threshold:'')+(r.source?' · '+r.source:''))
   trackNode(card,'h2',titleOf(r.id))
   trackNode(card,'div',r.zone)
   trackNode(card,'strong',(r.shop?'賣店 ':'拍賣稅後 ')+cash(r.price),'profit')
   const quote=book[r.id]
   if(quote)trackNode(card,'div',quote.source+' · '+tw(quote.t)+(quote.risk?' · 已排除異常價':Date.now()-quote.t>=900000?' · 請核價':''),'age')
   const add=trackNode(card,'button',haul.has(r.id)?'編輯數量':'加入收穫','usage')
   add.onclick=()=>{
     if(!haul.has(r.id))haul.set(r.id,1)
     renderHaul();add.textContent='編輯數量'
     const input=$('harvest').querySelectorAll('input')[[...haul.keys()].indexOf(r.id)]
     input.focus();input.select()
   }
   trackNode(card,'button','走勢與提醒','usage').onclick=()=>openTracker(r.id,'A')
 }
 if(!rows.length)target.textContent='沒有符合的採集目標，請調整條件。'
 if(!$('harvest').contains(document.activeElement))renderHaul()
}
for(const group of Object.keys(gathering))$('farmKind').add(new Option(group,group))
for(const id of ['farmKind','farmSkill','farmSearch'])$(id).oninput=renderFarm
$('minutes').oninput=$('expenses').oninput=updateRun
$('farmReset').onclick=()=>{haul.clear();$('expenses').value=0;renderFarm()}

// Farmer Joe Data.lua line numbers, item, expected units per 100 kills, location, mob, advice.
// Only use reported drop assumptions. Never import US prices or quoted hourly returns.
const hunts=[
 [1759,7080,15,'費伍德森林 · 鐵木森林','水元素 53–54','沿鐵木洞穴外綠色水池繞圈，寵物先接怪，站岸上射擊。水池有人清場可南下刷火元素。'],
 [1568,7080,5,'東瘟疫之地 · 米雷達爾湖','水元素 55–56','沿南部湖岸逐隻拉上岸，別下水追怪。鐵木森林人多時可改來這裡。'],
 [1663,7077,31,'費伍德森林 · 碎痕谷','火元素 51–54','鐵木森林南側，沿谷地外圍單拉。也會掉火焰精華與元素火焰。'],
 [1591,8394,63,'詛咒之地 · 巨槌要塞南側','石化蜥蜴 51–52','讓寵物先接觸，保持遠距離。大腦是任務交付品，先確認需求，避免囤貨。'],
 [1615,14256,14,'艾薩拉 · 北岸 52,18 至 65,18','雷加什薩特 51–55','沿營地邊緣單拉，以冰凍陷阱控第二隻。注意背後重生，也能收符文布。'],
 [1830,14256,10,'詛咒之地 · 57,50','惡魔守衛 54–55','只拉外圍非精英哨兵，讓寵物先建立仇恨。可順便收符文布。'],
 [1808,7078,5.8,'安戈洛環形山 · 火羽山','火元素 53–54','沿山腳繞圈，用寵物把單隻引下斜坡，避免山石擋住視線。'],
 [2103,7082,4.5,'希利蘇斯 · 41,58','旋風戰士 57–59','先清出身後走道，保持射擊距離。等級偏高，注意巡邏怪。'],
 [1247,4338,null,'塔納利斯 · 落帆海灣','南海海盜 43–47','從加基森往東南穿過洞穴，沿海灘清營地外圈。想省心可選這裡，另有零錢與賣店收入。'],
 [1735,15419,null,'西瘟疫之地 · 33,61','生病的黑熊 51–52','沿西側山坡找落單的熊，寵物先接怪，剝皮後再移動。'],
 [1639,4304,null,'安戈洛環形山 · 東南側','暴掠龍 48–49','沿林地外緣清低等恐龍，避開巡邏的魔暴龍。'],
 [1937,15422,null,'冬泉谷 · 霜刀石','霜刃豹 56–57','從山腳往上繞，優先拉普通霜刃豹，注意潛行怪。'],
 [1985,8170,null,'冬泉谷 · 66.5,42.5','冰草雪人 55–56','從永望鎮往東，先清洞口再進洞，避免在狹窄處連拉。'],
 [2055,15408,null,'燃燒平原 · 26,57','火尾蠍 56–57','沿西側空地繞圈，避開附近龍類，先撿毒囊再剝蠍鱗。']
]

// CMaNGOS ClassicDB z2815. Guide line -> NPC, copper/100, skinning skill,
// direct loot and skinning expected counts/100 (chance % × mean stack).
// Exclude conditional, quest-only, pooled world drops and rates below 0.5%.
const huntLoot={
 1759:[7132,0,0,[[4791,145.7115],[7070,6.4896],[7079,9.5066],[7080,7.1664]],[]],
 1568:[8520,0,0,[[4791,168.6783],[7070,9.5307],[7079,7.9023],[7080,3.2088]],[]],
 1663:[9879,0,0,[[3857,21.4722],[4787,45.251],[7068,7.7001],[7077,6.7843],[7078,3.019]],[]],
 1591:[5991,0,260,[[4092,34.1805],[8146,6.1688],[8394,40.0],[10593,3.0],[11387,33.6543],[11388,10.0873],[11389,10.2441]],[[4304,42.5979],[8169,3.1291],[8170,50.5653],[8171,3.7076]]],
 1615:[6200,10750,0,[[14256,3.7603],[14047,37.038],[13446,2.88],[13443,1.44],[12662,4.0834],[8952,4.7864],[8766,2.4358]],[]],
 1830:[6011,13750,0,[[14256,5.0098],[14047,37.1625],[13446,2.86],[13443,1.44],[12662,6.8885],[8948,4.8141],[8766,2.8571]],[]],
 1808:[6520,0,0,[[3857,21.2006],[4787,41.9143],[7068,6.7757],[7077,6.9464],[7078,3.2222]],[]],
 2103:[11745,0,0,[[7069,10.3774],[7081,11.4555],[7082,11.186]],[]],
 1247:[7855,9600,0,[[9276,6.0],[9260,6.7914],[6149,1.42],[4338,36.96135],[4306,14.42985],[3928,1.4051],[3927,4.8302],[1645,3.56325]],[]],
 1735:[1815,0,260,[[11410,23.1527],[11409,33.7698],[11408,33.329],[8146,6.5076]],[[4304,36.3154],[8169,3.1146],[8170,47.1504],[8171,4.0093],[15419,9.4102]]],
 1639:[6505,0,245,[[4587,30.47],[4588,18.1058],[8146,5.8574],[11018,31.72],[12184,48.7752],[20015,12.4863]],[[4304,76.7324],[8169,2.8269],[8170,20.4407]]],
 1937:[7431,0,285,[[1688,39.4227],[4580,60.261],[4581,12.6928],[8146,5.773],[12202,47.1728]],[[4304,9.6774],[8170,50.9154],[8171,4.1848],[15422,35.2223]]],
 1985:[7458,14100,280,[[13446,1.88],[13443,0.98],[8952,4.6138],[8766,2.358],[8146,4.8888]],[[4304,43.0],[8169,3.0],[8170,50.0],[8171,4.0]]],
 2055:[9698,0,285,[[4867,29.96],[4872,18.94],[12037,52.3881],[19441,4.3284],[19933,30.2985],[19934,43.2836]],[[4304,10.1504],[8169,1.8797],[8170,48.1203],[15408,59.7744]]],
}
// Rates quoted for these routes only. Do not extrapolate to unrelated camps.
const huntPace={1759:70,1568:165,1663:70,1591:70,1615:75,1247:80,1639:100,1937:140}

// ClassicDB z2815: densest 150-yard cluster, respawn seconds, loop yards per
// target, optional share of the spawn pool. Rebuild with spawn_routes.py.
const spawnStats={
 7132:[12,300,55],8520:[10,345,73.1],9879:[17,300,56.2,.5],
 5991:[3,300,91.8],6200:[7,333,57.8],6011:[2,300,92.1],
 6520:[6,300,103.8],11745:[2,300,91.4],7855:[22,300,41.1],
 1815:[13,315,60.6],6505:[17,300,63.1],7431:[13,333,68.4],
 7458:[20,333,51.6],9698:[7,500,76.1]
}
function huntSpeed(npc,line,skin,{fight=20,skinTime=3,players=1,refresh=1,guideCap=true}={}){
 const [points,seconds,distance,share=1]=spawnStats[npc]
 const walk=distance/7,peel=skin?skinTime:0,respawn=seconds*refresh
 const capacity=3600/(fight+walk+peel)
 const supply=points*share*3600/((respawn+fight)*players)
 // Guide speeds are already end-to-end figures, so never subtract time from them.
 const guide=huntPace[line]
 const rate=Math.min(capacity,supply,guideCap&&guide?guide:Infinity)
 const limit=rate===supply?'刷新與競爭':rate===capacity?'擊殺與移動':'攻略速度上限'
 return {points,share,respawn,walk,peel,guide,limit,rate}
}

function lootLine(id,qty,skin,quotes,m){
 const q=quotes[id],item=m.names[id]
 const vendor=item?.[2]==='forever'?item[6]||0:0
 const blocked=!item||item?.[4]==='POOR'||id===12662||!q||q.risk||(!q.ref&&!q.sales?.average)
 const sale=blocked?0:Math.floor(materialPrice(q)*.95)
 const price=Math.max(vendor,sale)
 return {id,qty,skin,price,shop:vendor>=sale,value:Math.floor(price*qty),vendor,
   stale:sale>vendor&&(offline||Date.now()-q.t>=900000)}
}

function huntRank(quotes,m,{skill=300,classic=false,only=false,byHour=false,tempo={},expenses=0}={}){
 const routes=[]
 for(const [line,id,units,zone,mob,tip] of hunts){
   const [npc,coin,need,drops,skins]=huntLoot[line]
   const skin=need>0&&skill>=need
   if(only&&!skin)continue
   const lines=drops.map(([k,n])=>lootLine(k,!classic&&k===id&&units?units:n,false,quotes,m))
   if(skin)for(const [k,n] of skins)lines.push(lootLine(k,n,true,quotes,m))
   lines.sort((a,b)=>b.value-a.value)
   const sum=fn=>lines.reduce((acc,l)=>acc+(fn(l)?l.value:0),0)
   const vendor=sum(l=>l.shop),auction=sum(l=>!l.shop),peeled=sum(l=>l.skin)
   const value=coin+vendor+auction
   const speed=huntSpeed(npc,line,skin,tempo)
   const hour=Math.floor(value*speed.rate/100)-expenses
   const stale=offline||lines.some(l=>l.stale)
   const caution=id===8394||lines.some(l=>{
     const [,down=0,steps=0]=m.activity?.[l.id]||[]
     return !l.shop&&l.value>=value*.25&&(m.names[l.id]?.[1]===12||!quotes[l.id]?.ref||steps<6||down<2)
   })
   routes.push({line,id,npc,zone,mob,tip,need,skin,lines,coin,vendor,auction,peeled,value,stale,caution,speed,hour})
 }
 return routes.sort((a,b)=>
   Number(a.caution)-Number(b.caution)||Number(a.stale)-Number(b.stale)||
   (byHour?b.hour-a.hour:0)||b.value-a.value)
}
function renderHunts(){
 const target=$('huntCards')
 const expanded=new Set([...target.querySelectorAll('details[open]')].map(d=>d.dataset.id))
 target.replaceChildren()
 const byHour=$('huntSort').value==='hour'
 const options={skill:+$('skinSkill').value,only:$('skinOnly').checked,classic:$('lootModel').value==='classic',byHour}
 if([...$('paceOptions').querySelectorAll('input')].some(x=>!x.validity.valid)){
   target.textContent='請填寫有效的時間與每小時支出。'
   return
 }
 options.tempo={fight:+$('killTime').value,skinTime:+$('peelTime').value,players:+$('hunters').value,
   refresh:+$('respawn').value,guideCap:$('capPace').checked}
 options.expenses=asCopper('huntExpenses')
 const routes=huntRank(book,market,options)
 if(!routes.length)target.textContent='目前地點需要剝皮 245 以上，請調整技能或取消篩選。'
 for(const r of routes){
   const card=trackNode(target,'section','')
   trackNode(card,'small',r.zone)
   trackNode(card,'h2',r.mob)
   const s=r.speed
   trackNode(card,'strong','估計 '+(r.hour/10000).toFixed(2)+' 金／時','profit')
   trackNode(card,'div','約 '+s.rate.toFixed(1)+' 隻／時 · 受限於'+s.limit)
   trackNode(card,'div',s.points+' 個刷新點'+(s.share<1?'（共用）':'')+' · 約 '+Math.round(s.respawn)+' 秒重生')
   trackNode(card,'div','每隻移動 '+s.walk.toFixed(1)+' 秒'+(r.skin?' · 剝皮 '+s.peel+' 秒':''))
   if(s.guide)trackNode(card,'small',(r.line===1568?'玩家紀錄約 3 小時 500 隻，職業不明':'攻略估計 '+s.guide+' 隻／時')+(options.tempo.guideCap?'':'（未限速）'))
   trackNode(card,'p','每百隻合計 '+cash(r.value))
   trackNode(card,'div','拍賣稅後 '+cash(r.auction)+' · 賣店 '+cash(r.vendor))
   trackNode(card,'div','拾取零錢 '+cash(r.coin))
   if(r.need){
     trackNode(card,'b','剝皮 '+r.need+(r.skin?' · 已含 '+cash(r.peeled):' · 技能不足，未計'))
     if(r.skin)trackNode(card,'div',r.lines.filter(l=>l.skin).slice(0,2).map(l=>titleOf(l.id)+' × '+Number(l.qty.toFixed(1))).join('、'))
   }
   if(r.caution)trackNode(card,'div','主要收入依賴任務品或樣本偏少，僅供參考','age')
   if(r.stale)trackNode(card,'div','含快照或超過 15 分鐘的報價，請核價','age')
   const panel=trackNode(card,'details','')
   panel.dataset.id=r.line
   panel.open=expanded.has(String(r.line))
   trackNode(panel,'summary','掉落明細 · '+titleOf(r.lines[0].id)+' 等 '+r.lines.length+' 種')
   for(const l of r.lines){
     const label=(l.skin?'剝皮 · ':'')+titleOf(l.id)+' × '+Number(l.qty.toFixed(2))
     trackNode(panel,'div',label)
     const q=book[l.id]
     trackNode(panel,'small',l.price?(l.shop?'賣店 ':'稅後 ')+cash(l.price)+' → '+cash(l.value):'無可靠價格，未計')
     if(!l.shop)trackNode(panel,'div',q.source+' · '+tw(q.t)+(materialPrice(q)<q.p*.8?' · 已下調偏高掛價':''),'age')
   }
   trackNode(card,'p',r.tip)
   const focus=r.lines.find(l=>!l.shop)?.id||r.id
   trackNode(card,'button','查價格走勢','usage').onclick=()=>openTracker(focus,'A')
   const link=trackNode(card,'a','攻略資料')
   link.href='https://github.com/DismasAU/Farmer_Joe/blob/212e1b7bf9717156d03b7c3eef62f9cb48ed5b6b/Data.lua#L'+r.line
   link.target='_blank';link.rel='noopener noreferrer'
 }
}
for(const id of ['skinSkill','skinOnly','lootModel','huntSort','paceOptions'])$(id).oninput=renderHunts
