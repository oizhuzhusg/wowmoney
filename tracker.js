// All personal records stay on the current origin. Keep the two auction houses separate.
const trackerKey='wowmoney.tw.pve.tracker.v1'
const marketLabel=h=>h==='A'?'聯盟':'黑水'
const taipeiDay=t=>new Date(t+28800000).toISOString().slice(0,10)
const asCopper=field=>Math.round(Number($(field).value)*10000)
let personal={alerts:[],trades:[]},locked=false,otherBook={}
function loadTracker(){
 try{
   const data=JSON.parse(localStorage.getItem(trackerKey)||'{"alerts":[],"trades":[]}')
   if(!['alerts','trades'].every(k=>Array.isArray(data[k])&&data[k].every(r=>
     r&&['A','N'].includes(r.house)&&/^[1-9]\d{0,8}$/.test(r.id)&&
     (k==='alerts'?Number.isSafeInteger(r.target)&&r.target>0:
       /^\d{4}-\d{2}-\d{2}$/.test(r.day)&&[r.qty,r.cost,r.net].every(n=>Number.isSafeInteger(n)&&n>=0)))))throw Error()
   personal=data
   locked=false
 }catch{
   locked=true
   $('trackStatus').textContent='無法讀取紀錄，請確認瀏覽器儲存權限。'
 }
}
function savePersonal(change){
 if(locked)return false
 try{
   const updated=structuredClone(personal)
   change(updated)
   localStorage.setItem(trackerKey,JSON.stringify(updated))
   personal=updated
 }catch{
   $('trackStatus').textContent='儲存失敗，請檢查瀏覽器權限與空間。'
   return false
 }
 renderWatch()
 renderLedger()
 return true
}
function trackNode(parent,tag,label,cls=''){
 const node=document.createElement(tag)
 node.textContent=label;node.className=cls;parent.append(node)
 return node
}
function trackQuote(h,id){return (h==='A'?book:otherBook)[id]}
function trackOptions(preferred){
 const query=$('trackQuery').value.trim()
 const select=$('trackItem'),id=preferred||select.value
 const ids=Object.keys(market.names).filter(k=>!query||k===query||titleOf(k).includes(query))
 const options=ids.slice(0,100)
 if(id&&ids.includes(id)&&!options.includes(id))options.unshift(id)
 if(ids.includes(query)&&!options.includes(query))options.unshift(query)
 if(preferred&&!options.includes(preferred))options.unshift(preferred)
 select.replaceChildren(...options.map(k=>new Option(titleOf(k)+' #'+k,k)))
 if(options.includes(query))select.value=query
 else if(options.includes(id))select.value=id
 if(!options.length)select.add(new Option('找不到物品',''))
}
function openTracker(id,h){
 $('trackQuery').value=''
 $('trackHouse').value=h
 trackOptions(String(id))
 switchTab('track')
}
function chartData(m,au,id,period,now){
 if(period==='24h'){
   const start=now-86400000
   const points=m.history.map(([s,values])=>({t:Date.parse(s),price:values[id],source:'官方'}))
     .filter(x=>x.t>=start&&x.t<=now&&x.price>0).sort((a,b)=>a.t-b.t)
   return {start,end:now,points,maxGap:7200000}
 }
 const end=Math.floor((now-1577808000000)/86400000),start=end-Number(period)+1
 const points=[]
 for(let t=start;t<=end;t++){
   const official=m.daily?.[id]?.[t],price=official??au?.[id]?.[3]?.[t]
   if(price>0)points.push({t,price,source:official?'官方':'Auctionator'})
 }
 return {start,end,points,maxGap:1}
}
function plotHistory(data){
 const {start,end,points,maxGap}=data
 const hourly=maxGap!==1
 const label=p=>hourly?tw(p.t):taipeiDay(1577808000000+p.t*86400000)
 const plot=$('plot'),table=$('points')
 plot.replaceChildren();table.replaceChildren()
 $('pointInfo').textContent=''
 $('coverage').textContent=hourly?'官方有變動的快照，間隔超過兩小時斷線。':'台北日期，含今日。每日取官方觀測低價，缺日用 Auctionator 補足。空白日不補零。'
 if(!points.length){plot.textContent='這段期間沒有報價。';return}
 const low=Math.min(...points.map(p=>p.price)),high=Math.max(...points.map(p=>p.price))
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 560 210')
 svg.setAttribute('aria-label','最低掛單走勢，點選資料點查看價格')
 plot.append(svg)
 function shape(tag,attrs,text){
   const el=document.createElementNS(svg.namespaceURI,tag)
   for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val)
   if(text)el.textContent=text
   svg.append(el)
   return el
 }
 const x=t=>16+528*(t-start)/(end-start)
 const y=v=>high===low?105:165-120*(v-low)/(high-low)
 for(const v of new Set([low,high])){
   shape('line',{x1:16,x2:544,y1:y(v),y2:y(v),stroke:'#49607a','stroke-dasharray':'5 5'})
   shape('text',{x:16,y:y(v)-12,fill:'#c0cee0','font-size':17},cash(v))
 }
 const stamp=t=>hourly?new Date(t+28800000).toISOString().slice(11,16):label({t}).slice(5)
 for(const t of [start,end])shape('text',{x:x(t),y:202,'text-anchor':t===start?'start':'end',fill:'#a6b9d0','font-size':17},stamp(t))
 let last
 for(const p of points){
   if(last&&p.t-last.t<=maxGap)shape('line',{x1:x(last.t),y1:y(last.price),x2:x(p.t),y2:y(p.price),stroke:'#79daca','stroke-width':3})
   const text=label(p)+' · '+p.source+' · '+cash(p.price)
   const dot=shape('circle',{cx:x(p.t),cy:y(p.price),r:6,fill:p.source==='官方'?'#78e2ce':'#efbe74',tabindex:0,'aria-label':text})
   dot.onfocus=dot.onclick=dot.onmouseenter=()=>{$('pointInfo').textContent=text}
   dot.onclick()
   const row=table.insertRow(0)
   for(const cell of [label(p),cash(p.price),p.source])row.insertCell().textContent=cell
   last=p
 }
 $('coverage').textContent=points.length+(hourly?' 筆 · ':' 天 · ')+$('coverage').textContent
}
function renderTracker(reset=true){
 const h=$('trackHouse').value,id=$('trackItem').value
 const row=trackQuote(h,id)
 $('trackName').textContent=id?marketLabel(h)+' · '+titleOf(id):'請搜尋物品'
 $('trackPrice').textContent=row?'最低 '+cash(row.p):'無可買報價'
 $('trackTime').textContent=row?row.source+' · '+tw(row.t)+' 台北時間'+(Date.now()-row.t>=900000?' · 報價已過 15 分鐘，請核價':''):''
 const au=h==='A'?saved.AU||market.seed?.AU:saved.NAU
 plotHistory(chartData(h==='A'?market:market.neutral,au,id,$('period').value,Date.now()))
 if(reset){
   const match=personal.alerts.find(a=>a.house===h&&a.id===id)
   $('threshold').value=match?match.target/10000:''
   $('paid').value=$('received').value=''
   $('tradeQty').value=1
   if(!locked)$('trackStatus').textContent=''
 }
 $('saveAlert').disabled=$('saveTrade').disabled=locked||!id
 renderLedger()
}
function renderWatch(){
 const list=$('watchlist')
 list.replaceChildren()
 const hits=[]
 for(const a of personal.alerts){
   const row=trackQuote(a.house,a.id)
   const hit=!!row&&row.p<=a.target
   if(hit)hits.push(a)
   const line=trackNode(list,'div','')
   const label=marketLabel(a.house)+' · '+titleOf(a.id)
   trackNode(line,'strong',label+(hit?' · 已到價':''),hit?'demand':'')
   trackNode(line,'div','目標 '+cash(a.target)+' ／ '+(row?'現價 '+cash(row.p):'暫無掛單'))
   if(row)trackNode(line,'small',tw(row.t)+(Date.now()-row.t>=900000?' · 請核價':''))
   const actions=trackNode(line,'div','')
   trackNode(actions,'button','查看／修改').onclick=()=>openTracker(a.id,a.house)
   trackNode(actions,'button','移除').onclick=()=>{
     if(savePersonal(data=>{data.alerts=data.alerts.filter(x=>x.house!==a.house||x.id!==a.id)})){
       if($('trackItem').value===a.id&&$('trackHouse').value===a.house)$('threshold').value=''
       $('trackStatus').textContent='已移除提醒'
     }
   }
 }
 if(!personal.alerts.length)list.textContent='還沒有設定到價提醒。'
 const banner=$('alertBanner')
 banner.hidden=!hits.length
 $('go-track').textContent='價格追蹤與記帳'+(hits.length?' · '+hits.length:'')
 if(hits.length){
   const first=hits[0],row=trackQuote(first.house,first.id)
   banner.textContent=hits.length+' 筆到價 · '+marketLabel(first.house)+' '+titleOf(first.id)+' '+cash(row.p)+' · '+tw(row.t)+'，請核價 ↗'
   banner.onclick=()=>openTracker(first.id,first.house)
 }
}
function ledgerRows(){
 const scope=$('scope').value
 return personal.trades.filter(t=>scope==='all'||t.house===$('trackHouse').value&&(scope==='house'||t.id===$('trackItem').value))
   .sort((a,b)=>b.day.localeCompare(a.day))
}
function renderLedger(){
 const rows=ledgerRows(),target=$('tradeRows')
 target.replaceChildren()
 const cost=rows.reduce((v,t)=>v+t.cost,0),net=rows.reduce((v,t)=>v+t.net,0)
 $('realized').textContent=rows.length+' 筆 · 實現損益 '+cash(net-cost)+(cost?' · 報酬率 '+((net-cost)*100/cost).toFixed(1)+'%':'')
 $('ledgerExport').disabled=!rows.length
 for(const t of rows){
   const row=target.insertRow()
   for(const v of [t.day,marketLabel(t.house)+' · '+titleOf(t.id),t.qty,cash(t.cost),cash(t.net),cash(t.net-t.cost)])row.insertCell().textContent=v
   const index=personal.trades.indexOf(t)
   trackNode(row.insertCell(),'button','刪除','usage').onclick=()=>{
     if(confirm('刪除這筆 '+titleOf(t.id)+' 的交易？'))savePersonal(data=>data.trades.splice(index,1))
   }
 }
}
function feedStatus(house,frozen,now){
 if(!house.checked)return '等待首次採集'
 const minutes=Math.max(0,Math.floor((now-Date.parse(house.checked))/60000))
 const status=frozen?'離線快照':minutes>=35?'採集可能中斷 · '+minutes+' 分鐘前檢查':'最近檢查 '+tw(Date.parse(house.checked))
 const published=Math.min(...house.stamps.map(Date.parse))
 return status+' · 暴雪報價 '+(Number.isFinite(published)?tw(published):'時間不明')+'（台北）'
}
function refreshTracker(){
 $('feedStatus').textContent='聯盟 · '+feedStatus(market,offline,Date.now())
 $('feedStatus').className=!offline&&(!market.checked||Date.now()-Date.parse(market.checked)>=2100000)?'age':'caption'
 otherBook=quoteBook(market.neutral,neutralFiles())
 renderWatch()
 if(!$('track').hidden)renderTracker(false)
}
$('threshold').oninput=()=>{$('trackStatus').textContent=''}
$('alertForm').onsubmit=e=>{
 e.preventDefault()
 const id=$('trackItem').value,house=$('trackHouse').value,target=asCopper('threshold')
 if(id&&target>0&&savePersonal(data=>{
   data.alerts=data.alerts.filter(a=>a.id!==id||a.house!==house)
   data.alerts.unshift({house,id,target})
 }))$('trackStatus').textContent='已儲存提醒 · '+cash(target)
}
$('tradeForm').onsubmit=e=>{
 e.preventDefault()
 const t={id:$('trackItem').value,house:$('trackHouse').value,qty:+$('tradeQty').value,
   cost:asCopper('paid'),net:asCopper('received'),day:$('soldOn').value}
 if(t.id&&savePersonal(data=>data.trades.unshift(t))){
   $('paid').value=$('received').value=''
   $('tradeQty').value=1
   $('trackStatus').textContent='已記帳 · 損益 '+cash(t.net-t.cost)
 }
}
$('ledgerExport').onclick=()=>{
 const lines=['日期,市場,物品 ID,名稱,件數,成本銅,實收銅,損益銅']
 for(const t of ledgerRows()){
   const name='"'+titleOf(t.id).replace(/"/g,'""')+'"'
   lines.push([t.day,marketLabel(t.house),t.id,name,t.qty,t.cost,t.net,t.net-t.cost].join(','))
 }
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download='WowMoney-Trades.csv';link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
$('trackQuery').oninput=()=>{trackOptions();renderTracker()}
$('trackItem').onchange=$('trackHouse').onchange=()=>renderTracker()
$('period').onchange=()=>renderTracker(false)
$('scope').onchange=renderLedger
$('soldOn').value=$('soldOn').max=taipeiDay(Date.now())
window.addEventListener('storage',e=>{
 if(e.key===trackerKey){loadTracker();refreshTracker()}
})
loadTracker()
trackOptions('2770')
