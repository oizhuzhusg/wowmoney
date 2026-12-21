// Distinguish an executable whole conversion from a long-run expected yield.
const essencePairs=[[10938,10939],[10998,11082],[11134,11135],[11174,11175],[16202,16203]]
const conversions=essencePairs.flatMap(([lesser,greater])=>[
 {input:greater,id:lesser,take:1,give:3,group:'拆分'},
 {input:lesser,id:greater,take:3,give:1,group:'合併'}
])
function materialPrice(row){
 return row?Math.min(row.p,row.ref??Infinity,row.sales?.average??Infinity):null
}
function essenceRoutes(quotes,batch){
 return conversions.map(route=>{
   const buy=quotes[route.input],sell=quotes[route.id]
   const units=route.take*batch,n=route.give*batch
   const cost=fillOrder(buy,units),unit=materialPrice(sell)
   const value=unit==null?null:Math.floor(unit*n*95/100)
   const profit=value==null||cost==null?null:value-cost
   const suspect=!!(buy?.risk||sell?.risk)
   const thin=!!sell&&sell.qty<=1&&!sell.ref
   return {...route,n,units,cost,unit,value,profit,thin,suspect,
     parts:[{id:route.input,n:units,cost}],good:profit>0&&!suspect&&!thin}
 })
}

// Forever Goldmaker's green gear assumptions, on the same Taiwan material prices.
// Keep the two sets of weights separate, including shields and off-hand items.
const dustIds=new Set([10940,11083,11137,11176,16204])
function disenchantParts(values,cls,level,quotes){
 return values.map(([id,chance,min,max])=>{
   const price=materialPrice(quotes[id])
   const route=conversions.find(r=>r.input===id)
   const other=route&&quotes[route.id]
   const alternate=other&&!other.risk&&(other.qty>1||other.ref)
     ?materialPrice(other)*route.give/route.take:null
   const convert=price!=null&&alternate>price?route:null
   const essence=!!route,dust=dustIds.has(id)
   let odds=.05,mean=1
   if(dust){
     odds=(cls===2 ? .20 : .75)+(level<=15 ? .05 : 0)
     mean=(min+max)/2
   }else if(essence){
     odds=cls===2 ? .75 : .20
     mean=level>60?2.5:1.5
   }
   return {id,chance,min,max,price,convert,odds,classic:chance*(min+max)/2,
     goldmaker:odds*mean,best:convert?alternate:price}
 })
}
function expectedReturns(parts,count,cost){
 function net(weight,price){
   const probability=weight==='classic'?'chance':'odds'
   if(Math.abs(parts.reduce((sum,p)=>sum+p[probability],0)-1)>1e-6||parts.some(p=>p[price]==null&&(p[weight]>0||p[weight]==null)))return null
   return Math.floor(parts.reduce((sum,p)=>sum+p[weight]*(p[price]??0),0)*count*.95+1e-8)
 }
 const classic=net('classic','price'),goldmaker=net('goldmaker','price')
 if(classic==null||goldmaker==null)return {classic,goldmaker,value:null,profit:null}
 const value=Math.min(classic,goldmaker)
 const converted=Math.min(net('classic','best'),net('goldmaker','best'))
 return {classic,goldmaker,value,converted,profit:cost==null?null:value-cost,
   disagreement:cost!=null&&value<=cost&&Math.max(classic,goldmaker)>cost,
   needsConversion:cost!=null&&value<=cost&&converted>cost}
}
function renderReturns(node,x,add,pair){
 const panel=add(node,'div','','model')
 pair(panel,'cMaNGOS',cash(x.classic))
 pair(panel,'Goldmaker',cash(x.goldmaker))
 if(x.profit>0&&x.value>0){
   const cushion=100*x.profit/x.value
   add(panel,'div','分解產物跌價約 '+cushion.toFixed(1)+'% 即損益兩平',cushion<10?'age':'demand')
 }
 if(x.disagreement)add(panel,'div','兩套模型的盈虧判斷不同','age')
 if(x.converted>x.value){
   pair(panel,'含精華轉換試算',cash(x.converted))
   if(x.cost!=null)pair(panel,'轉換後期望損益',cash(x.converted-x.cost))
   const part=(x.outputs||x.parts).find(p=>p.convert)
   const route=part.convert
   add(panel,'div',titleOf(route.input)+' × '+route.take+' → '+titleOf(route.id)+' × '+route.give,'demand')
   add(panel,'small',x.needsConversion?'保守估算須轉換才獲利，請先核對':'轉換按長期湊足整組估算，請先核對')
   add(panel,'button','查精華價差','usage').onclick=()=>goAnalysis('essence',false,String(route.input))
 }
}
function renderEssence(node,x,add,pair){
 const from=book[x.input],to=book[x.id]
 add(node,'h2',titleOf(x.input)+' × '+x.units)
 add(node,'div','→ '+titleOf(x.id)+' × '+x.n,'demand')
 pair(node,'逐檔買入成本',cash(x.cost))
 pair(node,'產物估售單價',cash(x.unit))
 pair(node,'扣費後收入',cash(x.value))
 add(node,'strong','預估損益 '+cash(x.profit),x.good?'profit':'muted')
 if(x.value!=null)pair(node,'每件買入上限（留 10%）',cash(Math.floor(x.value*10/(11*x.units))))
 if(!from||x.cost==null)add(node,'div','買方缺價或數量不足','age')
 if(x.thin)add(node,'div','產物掛單稀少，銷量未知','age')
 if(to)pair(node,'產物在售量',to.qty+' 件')
 const oldest=Math.min(from?.t??Infinity,to?.t??Infinity)
 if(Number.isFinite(oldest))add(node,'div','較早報價 '+tw(oldest)+(Date.now()-oldest>=900000?' · 請核價':''),'age')
 for(const [id,label] of [[x.input,'買入行情'],[x.id,'產物行情']]){
   add(node,'button',label,'usage').onclick=()=>{
     $('house').value='A';$('filter').value=id;limit=30;switchTab('compare');draw(false)
   }
 }
}

const trialKey='wowmoney.tw.pve.alliance.de.v1'
function readTrials(){
 const data=JSON.parse(localStorage.getItem(trialKey)||'[]')
 if(!Array.isArray(data)||!data.every(r=>[r.item,r.drop,r.qty,r.time].every(Number.isSafeInteger)))throw Error()
 return data
}
function withTrials(action){
 try{
   const rows=readTrials()
   if(action(rows))localStorage.setItem(trialKey,JSON.stringify(rows))
   const recent=rows.filter(r=>r.item===+$('trialItem').value)
   const totals=new Map()
   for(const {drop,qty} of recent){
     const sum=totals.get(drop)||{times:0,qty:0}
     sum.times++
     sum.qty+=qty
     totals.set(drop,sum)
   }
   const lines=['這件裝備累計 '+recent.length+' 次 · 全部 '+rows.length+' 次']
   for(const [id,sum] of totals)lines.push(titleOf(id)+' × '+sum.qty+' · 出現 '+sum.times+' 次（'+(sum.times*100/recent.length).toFixed(1)+'%）')
   if(recent.length)lines.push('最近一筆 '+tw(recent.at(-1).time)+' · '+titleOf(recent.at(-1).drop)+' × '+recent.at(-1).qty)
   $('trialStats').textContent=lines.join('\n')
   $('trialUndo').disabled=!recent.length
   $('trialExport').disabled=!rows.length
 }catch{
   $('trialStats').textContent='無法讀寫實測紀錄，請核對瀏覽器儲存權限與剩餘空間。'
 }
}
function selectTrial(){
 const drops=market.de[$('trialItem').value]||market.highDe?.[$('trialItem').value]||[]
 const ids=new Set([...drops,...Object.values(market.de).flat(),...Object.values(market.highDe||{}).flat()].map(row=>row[0]))
 $('trialDrop').replaceChildren(...Array.from(ids,id=>new Option(titleOf(id)+' #'+id,id)))
 $('trialQty').value=1
 withTrials(()=>false)
}
function openTrial(item){
 const keys=new Set([...Object.keys(market.de),...Object.keys(market.highDe||{})])
 try{for(const r of readTrials())keys.add(String(r.item))}catch{}
 const ordered=[...keys].sort((a,b)=>titleOf(a).localeCompare(titleOf(b),'zh-TW'))
 $('trialItem').replaceChildren(...ordered.map(id=>new Option(titleOf(id)+' #'+id,id)))
 if(item)$('trialItem').value=item
 selectTrial()
 $('trialDialog').showModal()
}
$('trials').onclick=()=>openTrial()
$('trialItem').onchange=selectTrial
$('trialClose').onclick=()=>$('trialDialog').close()
$('trialForm').onsubmit=event=>{
 event.preventDefault()
 const item=+$('trialItem').value,drop=+$('trialDrop').value,qty=+$('trialQty').value
 if(item&&drop&&Number.isInteger(qty)&&qty>0&&qty<=999)
   withTrials(rows=>rows.push({time:Date.now(),item,drop,qty}))
}
$('trialUndo').onclick=()=>withTrials(rows=>{
 const index=rows.findLastIndex(r=>r.item===+$('trialItem').value)
 if(index<0)return false
 rows.splice(index,1)
 return true
})
$('trialExport').onclick=()=>withTrials(rows=>{
 const lines=['時間 UTC,裝備 ID,裝備,產物 ID,產物,數量']
 const name=id=>'"'+titleOf(id).replace(/"/g,'""')+'"'
 for(const r of rows)lines.push([new Date(r.time).toISOString(),r.item,name(r.item),r.drop,name(r.drop),r.qty].join(','))
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
 link.download='WowMoney-DE.csv'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 return false
})

// Independent comparison table for rare/epic equipment. Never extrapolate past 65.
function shardYields(level,quality){
 if(level>65||level<1)return null
 if(level>=56)return quality==='EPIC'
   ?[[20725,1,level>60?1.5:1]]
   :[[14344,.995,1],[20725,.005,1]]
 const shard=[10978,11084,11138,11139,11177,11178,14343][Math.max(0,Math.ceil((level-25)/5))]
 return [[shard,1,1]]
}
function rareDeals(m,quotes){
 const results=[]
 for(const [id,loot] of Object.entries(m.highDe||{})){
   const gear=quotes[id]
   if(!gear)continue
   const [,cls,source,level,quality]=m.names[id]
   const vendor=source==='forever'?m.names[id][6]:null
   const second=shardYields(level,quality)
   const ids=new Set([...loot,...(second||[])].map(x=>x[0]))
   const parts=[...ids].map(id=>{
     const [,chance,min,max]=loot.find(x=>x[0]===id)||[id,0,0,0]
     const [,odds,mean]=second?.find(x=>x[0]===id)||[id,0,0]
     const price=materialPrice(quotes[id])
     return {id,chance,min,max,price,best:price,classic:chance*(min+max)/2,
       odds,goldmaker:second?odds*mean:null}
   })
   const cost=Math.ceil(gear.p)
   const estimate=expectedReturns(parts,1,cost)
   const thin=parts.some(p=>quotes[p.id]?.qty===1&&!quotes[p.id].ref)
   const suspect=gear.risk||parts.some(p=>quotes[p.id]?.risk)
   const group=(quality==='EPIC'?'紫裝':'藍裝')+' · '+(cls===2?'武器':'護甲')
   results.push({id,level,quality,group,cost,parts,thin,suspect,vendor,...estimate,
     unsupported:!second,good:!thin&&!suspect&&estimate.profit>0&&vendor>0&&estimate.value>vendor})
 }
 return results
}
