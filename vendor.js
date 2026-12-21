// Only Forever prices are eligible. Never charge auction fees on NPC sales.
function vendorOffers(names,quotes){
 const offers=[]
 for(const row of Object.values(quotes)){
   const item=names[row.id],vendor=item?.[6]
   if(!item?.[0]||item[2]!=='forever'||!(vendor>row.p))continue
   const levels=row.levels.filter(([p])=>p<vendor)
   const units=levels.reduce((sum,[,n])=>sum+n,0)
   const cost=fillOrder(row,units),profit=units*vendor-cost
   if(profit>0)offers.push({...row,vendor,levels,units,cost,profit})
 }
 return offers.sort((a,b)=>b.profit-a.profit)
}
let vendorLimit=6
function showVendor(){
 const neutral=$('vendorHouse').value==='N'
 const quotes=neutral?quoteBook(market.neutral,neutralFiles()):book
 const all=vendorOffers(market.names,quotes)
 const query=$('vendorSearch').value.trim()
 const list=all.filter(x=>!query||x.id===query||titleOf(x.id).includes(query))
 const best=all[0]
 const stale=best&&Date.now()-best.t>=900000
 $('vendorSummary').textContent=(neutral?'黑水':'聯盟')+'賣店撿漏 · '+all.length+' 種'+(best?'　'+titleOf(best.id)+' × '+best.units+'　預估 +'+cash(best.profit)+(stale?' · 請核價':''):'')
 $('vendorTotal').textContent=list.length?'共 '+list.length+' 種 · 本金 '+cash(list.reduce((s,r)=>s+r.cost,0))+' · 預估淨利 '+cash(list.reduce((s,r)=>s+r.profit,0)):'沒有符合的掛單'
 const target=$('vendorList')
 const expanded=new Set([...target.querySelectorAll('details[open]')].map(x=>x.dataset.id))
 target.replaceChildren()
 for(const x of list.slice(0,vendorLimit)){
   const node=document.createElement('section')
   const add=(parent,tag,label,cls='')=>{
     const e=document.createElement(tag)
     e.textContent=label;e.className=cls;parent.append(e);return e
   }
   add(node,'h2',titleOf(x.id)+' × '+x.units)
   add(node,'strong','賣店預估 +'+cash(x.profit),'profit')
   add(node,'div','買入 '+cash(x.p)+(x.levels.length>1?' ～ '+cash(x.levels.at(-1)[0]):'')+' ／ 件')
   add(node,'div','NPC 收購 '+cash(x.vendor)+' ／ 件')
   add(node,'div','本金 '+cash(x.cost)+' · 回收 '+cash(x.units*x.vendor))
   const age=Math.floor((Date.now()-x.t)/60000)
   add(node,'div',x.source+' · '+tw(x.t)+(age>=15?' · 已過 '+age+' 分鐘':''),'age')
   if(x.risk)add(node,'div','首檔異常，先核對整組價格','age')
   const details=add(node,'details','')
   details.open=expanded.has(x.id)
   details.dataset.id=x.id
   add(details,'summary','查看可買檔位')
   for(const [p,n] of x.levels)add(details,'div',cash(p)+' × '+n+'　預估 +'+cash(Math.floor((x.vendor-p)*n)))
   add(details,'button','查行情 #'+x.id,'usage').onclick=()=>{
     $('house').value=$('vendorHouse').value
     $('filter').value=x.id;limit=30;switchTab('compare');draw(false)
   }
   target.append(node)
 }
 $('vendorMore').hidden=list.length<=vendorLimit
}
$('vendorHouse').onchange=$('vendorSearch').oninput=()=>{vendorLimit=6;showVendor()}
$('vendorMore').onclick=()=>{vendorLimit+=6;showVendor()}
