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
 [1663,7077,31,'費伍德森林 · 碎痕谷','火元素 51–54','鐵木森林南側，沿谷地外圍單拉。火焰精華與元素火焰另計。'],
 [1591,8394,63,'詛咒之地 · 巨槌要塞南側','石化蜥蜴 51–52','讓寵物先接觸，保持遠距離。大腦是任務交付品，先確認需求，避免囤貨。'],
 [1615,14256,14,'艾薩拉 · 北岸 52,18 至 65,18','雷加什薩特 51–55','沿營地邊緣單拉，以冰凍陷阱控第二隻。注意背後重生，符文布另計。'],
 [1830,14256,10,'詛咒之地 · 57,50','惡魔守衛 54–55','只拉外圍非精英哨兵，讓寵物先建立仇恨。可順便收符文布。'],
 [1808,7078,5.8,'安戈洛環形山 · 火羽山','火元素 53–54','沿山腳繞圈，用寵物把單隻引下斜坡，避免山石擋住視線。'],
 [2103,7082,4.5,'希利蘇斯 · 41,58','旋風戰士 57–59','先清出身後走道，保持射擊距離。等級偏高，注意巡邏怪。'],
 [1247,4338,null,'塔納利斯 · 落帆海灣','南海海盜 43–47','從加基森往東南穿過洞穴，沿海灘清營地外圈。想省心可選這裡，另有零錢與賣店收入。']
]
function huntRank(quotes,m){
 const routes=hunts.map(([line,id,units,zone,mob,tip])=>{
   const q=quotes[id],unit=farmUnit(m.names[id],q)
   const price=q&&!q.risk&&!unit.shop&&unit.price>0&&(q.qty>1||q.ref)?unit.price:null
   const [,drops=0,steps=0]=m.activity?.[id]||[]
   const stale=offline||!q||Date.now()-q.t>=900000
   const value=units&&price?Math.floor(units*price):null
   const caution=id===8394?'任務品，需求有限':!q?.ref?'日低價不足 7 天':steps<6||drops<2?'庫存變化樣本少':''
   return {line,id,units,zone,mob,tip,q,price,drops,steps,stale,value,caution}
 })
 return routes.sort((a,b)=>Number(b.value!=null)-Number(a.value!=null)||
   Number(!!a.caution)-Number(!!b.caution)||Number(a.stale)-Number(b.stale)||b.value-a.value)
}
function renderHunts(){
 const target=$('huntCards')
 target.replaceChildren()
 for(const [i,r] of huntRank(book,market).entries()){
   const card=trackNode(target,'section',''),q=r.q
   const prefix=!i&&r.value&&!r.stale&&!r.caution?'優先考慮 · ':''
   trackNode(card,'small',prefix+r.zone)
   trackNode(card,'h2',r.mob)
   trackNode(card,'strong',r.value?'每百隻約 '+cash(r.value):!r.units?'輕鬆備選 · 缺掉率':'報價不足或異常','profit')
   trackNode(card,'div',titleOf(r.id)+(r.units?' × 約 '+r.units+' 件／百隻':''))
   if(q){
     trackNode(card,'div','最低掛單 '+cash(q.p)+' · 庫存 '+q.qty)
     if(r.price){
       trackNode(card,'div','稅後估值 '+cash(r.price)+'／件')
       if(materialPrice(q)<q.p*.8)trackNode(card,'div','掛價偏高 · 已按較低參考價計算','age')
     }
     if(r.steps)trackNode(card,'div','24 小時內庫存下降 '+r.drops+' / '+r.steps+' 次')
     trackNode(card,'div',q.source+' · '+tw(q.t)+(r.stale?' · 請核價':''),'age')
   }
   if(r.caution)trackNode(card,'div',r.caution+' · 僅供參考','age')
   trackNode(card,'p',r.tip)
   trackNode(card,'button','查價格走勢','usage').onclick=()=>openTracker(r.id,'A')
   const link=trackNode(card,'a','攻略資料')
   link.href='https://github.com/DismasAU/Farmer_Joe/blob/212e1b7bf9717156d03b7c3eef62f9cb48ed5b6b/Data.lua#L'+r.line
   link.target='_blank';link.rel='noopener noreferrer'
 }
}
