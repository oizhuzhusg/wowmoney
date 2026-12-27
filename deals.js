// Stock declines are an observable signal, not completed auctions.
function demandFor(m,id,uses){
 const [name,cls]=m.names[id]
 const [units,declines,intervals]=m.activity?.[id]||[0,0,0]
 const material=cls===7||!!uses[id]?.craft
 const consumable=[0,6].includes(cls)
 const special=cls===9||/^(工匠令狀|遭攔截的木箱|圖樣：|圖紙：|設計圖：|配方：|結構圖：|公式：)/.test(name)
 const repeat=!special&&(material||consumable)
 const type=special?'圖樣或特殊物品':consumable?'消耗品':material?'製作材料':'其他物品'
 return {units,declines,intervals,type,repeat}
}
function byDemand(a,b){
 return Number(b.demand.repeat)-Number(a.demand.repeat)
   || (b.turnover??0)-(a.turnover??0)
   || b.demand.units-a.demand.units
   || b.demand.declines-a.demand.declines
   || b.profit-a.profit
}
function findDeals(market,book,budget,rank,uses={}){
 const result=[]
 for(const row of Object.values(book)){
   const {id,levels,p,n,ref,matched,risk}=row
   const item=market.names[id]
   if(risk||!item?.[0]||[2,4].includes(item[1])||/DNT|OMIT|PH\]/i.test(item[0])||levels.length<3)continue
   const [, [q,r],[z,s]]=levels
   const cost=Math.ceil(p*n)
   if((budget&&cost>budget)||q<1.15*p||z>1.15*q||r+s<n)continue
   const target=Math.floor(Math.min(q-1,ref??Infinity,row.sales.average??Infinity))
   const profit=Math.floor(target*n*95/100)-cost
   if(profit<100||profit>cost*1.2)continue
   const daily=row.sales.perDay
   const turnover=daily==null?0:daily*2>=n?1:-1
   result.push({...row,turnover,demand:demandFor(market,id,uses),q,cost,profit,roi:profit/cost*100,target,confirmed:!!(matched&&ref)})
 }
 if(rank==='demand')return result.sort(byDemand)
 return result.sort((a,b)=>rank==='cost'?a.cost-b.cost:b[rank]-a[rank])
}
function coins(v){
 const n=Math.round(v)
 return [Math.floor(n/10000),Math.floor(n/100)%100,n%100].map((x,i)=>x?x+['金','銀','銅'][i]:'').join('')||'0銅'
}
function titleOf(id){
 const item=market.names[id]
 return item?.[0]?item[0]+(item[2]==='forever'?'':' †'):'尚無繁中名稱'
}
let visible=6
function showDeals(){
 const all=findDeals(market,book,+$('budget').value,$('rank').value,analysis.uses)
   .filter(x=>!$('belowMedian').checked||x.ref&&x.p<x.ref)
   .filter(x=>!$('repeat').checked||x.demand.repeat)
 const verified=all.filter(x=>x.confirmed)
 const strict=$('mode').value==='strict'||($('mode').value==='auto'&&verified.length>0)
 const list=strict?verified:all
 $('score').textContent=list.length+' 筆'+(strict?' · 同日比價一致，有歷史參考':' · 含僅依掛單估算')
 const target=$('ideas')
 const expanded=new Set(Array.from(target.querySelectorAll('details[open]'),e=>e.dataset.id))
 target.replaceChildren()
 for(const x of list.slice(0,visible)){
   const card=document.createElement('section')
   const add=(el,tag,txt,cls='')=>{
     const v=document.createElement(tag);v.textContent=txt;v.className=cls;el.append(v);return v
   }
   add(card,'small',x.source+' · '+tw(x.t))
   add(card,'h2',titleOf(x.id))
   add(card,'div',priceContext(x),x.ref?'caption':'age')
   const d=x.demand
   add(card,'div',d.type+' · '+(d.intervals?(d.units?'在售量累減 '+d.units+' 件':'未觀察到在售量下降'):'快照不足'), 'demand')
   const use=analysis.uses[x.id]
   if(use?.task)add(card,'button',use.task+' 個任務需要','usage').onclick=()=>goAnalysis('task',false,x.id)
   if(use?.craft)add(card,'button',use.craft+' 個配方使用','usage').onclick=()=>goAnalysis('craft',false,x.id)
   const age=Math.floor((Date.now()-x.t)/60000)
   add(card,'div',age>=15?'報價已過 '+age+' 分鐘，先確認掛單':'請先確認首檔仍在','age')
   add(card,'div','預估淨利 · 扣費後','caption')
   add(card,'strong','+'+coins(x.profit)+'  ·  '+x.roi.toFixed(1)+'%','profit')
   const pair=(el,a,b)=>{
     const row=add(el,'div','','pair')
     add(row,'span',a);add(row,'strong',b)
   }
   pair(card,'買入單價 × 數量',coins(x.p)+' × '+x.n)
   pair(card,'所需本金',coins(x.cost))
   const sales=x.sales
   if(sales.perDay==null)add(card,'div','買量待估 · 已觀測 '+Math.floor(sales.hours)+'/12 小時','caption')
   else{
     pair(card,'推估日銷量',sales.perDay.toFixed(1)+' 件')
     add(card,'div',x.turnover>0?'建議最多買首檔 '+x.n+' 件':'建議暫緩 · 首檔超過兩天推估銷量',x.turnover>0?'demand':'age')
   }
   pair(card,'轉售參考單價',coins(x.target))
   add(card,'button','走勢與提醒','usage').onclick=()=>openTracker(x.id,'A')
   const more=add(card,'details','')
   more.dataset.id=x.id;more.open=expanded.has(x.id)
   add(more,'summary','查看掛單及歷史價')
   x.levels.slice(0,4).forEach(([p,n],i)=>pair(more,'第 '+(i+1)+' 檔',coins(p)+' × '+n))
   pair(more,'保留 10% 報酬的單價上限',cash(Math.floor(Math.floor(x.target*x.n*.95)*10/(11*x.n))))
   pair(more,'低價區均價（前 15%）',cash(x.lowAvg))
   pair(more,'7 天內推估售出均價',cash(sales.average))
   pair(more,'掛單減量 ／ 推估整筆售出',sales.partial+' ／ '+sales.vanished+' 件')
   add(more,'p','間隔超過 2 小時、可能到期或仍有更低價掛單的消失紀錄不計。撤單仍可能被計入。建議按兩天推估銷量核對，買不完首檔就無法按次檔轉售。')
   pair(more,'近 24 小時可比區間',d.intervals+' 段 · 下降 '+d.declines+' 段')
   add(more,'p','累減只加總各段在售量的降幅，撤單與到期也會造成下降，補貨則可能掩蓋成交。')
   pair(more,'近 30 天日低中位價',cash(x.ref))
   pair(more,'近 7 天日低中位價',cash(x.weekRef)+' · '+x.weekDays+' 天')
   add(more,'p','前 30 天有 '+x.samples+' 天報價，官方 '+x.officialDays+' 天，Auctionator 補 '+(x.samples-x.officialDays)+' 天。')
   add(more,'p',x.matched?'Auctionator 同日最低報價一致。':'缺同日相符的 Auctionator 報價。')
   add(more,'button','查看行情  #'+x.id).onclick=()=>{
     $('filter').value=x.id;limit=30;$('house').value='A';switchTab('compare');draw()
   }
   target.append(card)
 }
 if(!list.length)target.textContent='暫無符合條件的機會。可提高預算、取消品類限制或選擇全部價差。'
 $('expand').hidden=list.length<=visible
}
function switchTab(id){
 for(const tab of ['home','research','compare','cross','farm','adventure','character','supplies','track','upload']){
   $(tab).hidden=tab!==id
   $('go-'+tab).setAttribute('aria-pressed',String(tab===id))
 }
 if(id==='character')renderBrief()
 if(id==='adventure')renderAdventure()
 if(id==='farm')renderFarm()
 if(id==='supplies')renderSupplies()
 if(id==='track')renderTracker()
 if(id==='cross')renderCross()
 window.scrollTo(0,0)
}
for(const id of ['home','research','compare','cross','farm','adventure','character','supplies','track','upload'])$('go-'+id).onclick=()=>{switchTab(id);if(id==='research')renderAnalysis()}
for(const id of ['rank','budget','mode','repeat','belowMedian'])$(id).onchange=()=>{visible=6;showDeals()}
$('expand').onclick=()=>{visible+=6;showDeals()}
