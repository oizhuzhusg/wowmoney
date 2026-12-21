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
