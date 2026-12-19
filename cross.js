function neutralFiles(){
 return {DF:saved.NDF,AU:saved.NAU}
}
function transfer(buy,sell,units,fee,travel){
 if(!buy||!sell||buy.risk||sell.risk)return null
 const cost=fillOrder(buy,units)
 if(cost==null)return null
 const target=Math.floor(Math.min(sell.p-1,sell.ref??Infinity))
 const net=Math.floor(target*units*(100-fee)/100)
 const profit=net-cost-travel
 return profit>0?{buy,sell,cost,target,net,profit,fee}:null
}
let routeLimit=12
function renderCross(){
 const list=[],direction=$('direction').value,query=$('crossSearch').value.trim()
 const target=$('routes')
 const opened=new Set([...target.querySelectorAll('details[open]')].map(x=>x.dataset.key))
 target.replaceChildren()
 $('moreRoutes').hidden=true
 if([...$('cross').querySelectorAll('input[type=number]')].some(x=>!x.value||!x.validity.valid)){
   $('routeCount').textContent='請核對件數、費率與成本'
   return
 }
 const units=+$('units').value,travel=Math.round(10000*$('travel').value)
 const neutral=quoteBook(market.neutral,neutralFiles())
 for(const [id,row] of Object.entries(neutral)){
   const item=market.names[id]
   if(!book[id]||!item?.[0]||[2,4].includes(item[1])||query&&id!==query&&!titleOf(id).includes(query))continue
   for(const reverse of [false,true]){
     if(direction!=='both'&&direction!==(reverse?'N':'A'))continue
     const dest=reverse?market:market.neutral
     const demand=demandFor({names:market.names,activity:dest.activity},id,analysis.uses)
     if(!demand.repeat)continue
     const deal=transfer(reverse?row:book[id],reverse?book[id]:row,units,+$(reverse?'feeA':'feeN').value,travel)
     if(deal)list.push({...deal,id,reverse,demand})
   }
 }
 list.sort(byDemand)
 $('routeCount').textContent=list.length+' 筆 · 優先顯示賣方市場在售量降幅大的物品'
 if(!list.length)target.textContent='沒有符合條件的正價差，請核對雙邊行情、數量或費用。'
 $('moreRoutes').hidden=list.length<=routeLimit
 for(const {id,reverse,buy,sell,cost,target:price,net,profit,fee,demand} of list.slice(0,routeLimit)){
   const card=document.createElement('section')
   target.append(card)
   function add(parent,tag,text,cls=''){
     const el=document.createElement(tag)
     el.textContent=text;el.className=cls;parent.append(el);return el
   }
   add(card,'small',reverse?'黑水買 → 聯盟賣':'聯盟買 → 黑水賣')
   add(card,'h2',titleOf(id)+' × '+units)
   add(card,'strong','預估淨利 '+cash(profit),'profit')
   add(card,'div','買入合計 '+cash(cost)+' · 估售單價 '+cash(price))
   add(card,'div','賣場庫存 '+sell.qty+' 件 · '+(demand.intervals?'24 小時累減 '+demand.units+' 件（含撤單）':'快照不足，銷量未知'),'demand')
   if(sell.qty<=units||!sell.ref)add(card,'div','賣方庫存少或缺少歷史參考，可能賣不掉','age')
   const age=Math.floor((Date.now()-Math.min(buy.t,sell.t))/60000)
   if(age>=15)add(card,'div','較早報價已過 '+age+' 分鐘，請先查價','age')
   const detail=add(card,'details','')
   detail.dataset.key=id
   detail.open=opened.has(id)
   add(detail,'summary','查看成本與兩地歷史')
   add(detail,'p','買入首檔 '+cash(buy.p)+' × '+buy.n+'，按檔買足 '+units+' 件。賣場首檔 '+cash(sell.p)+'，日低中位價 '+cash(sell.ref)+'。扣費 '+fee+'% 後收回 '+cash(net)+'，另扣每趟 '+cash(travel)+'。')
   for(const [label,m,r] of [['聯盟',market,reverse?sell:buy],['黑水',market.neutral,reverse?buy:sell]]){
     add(detail,'div',label+' · '+r.source+' · '+tw(r.t))
     const history=m.history.filter(([,prices])=>prices[id]).slice(0,5)
     add(detail,'p','官方低價（台北時間） '+(history.map(([t,prices])=>tw(Date.parse(t))+' '+cash(prices[id])).join(' ｜ ')||'暫無紀錄'))
   }
 }
}
$('cross').oninput=()=>{routeLimit=12;renderCross()}
$('moreRoutes').onclick=()=>{routeLimit+=12;renderCross()}
