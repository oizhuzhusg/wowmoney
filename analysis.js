function priceHistory(day,official={},auctionator={}){
 const lows=[],week=[]
 let officialDays=0
 for(let i=day-30;i<day;i++){
   const low=official[i]??auctionator[i]
   if(!(low>0))continue
   if(official[i]>0)officialDays++
   lows.push(low)
   if(i>=day-7)week.push(low)
 }
 function median(values,min){
   if(values.length<min)return null
   values.sort((a,b)=>a-b)
   const mid=Math.floor(values.length/2)
   return values.length%2?values[mid]:(values[mid-1]+values[mid])/2
 }
 return {samples:lows.length,officialDays,ref:median(lows,7),weekDays:week.length,weekRef:median(week,4)}
}

function priceContext(row){
 if(!row.ref)return '歷史不足 · '+row.samples+'/7 天，僅看掛單'
 const delta=(row.p/row.ref-1)*100
 const label=Math.abs(delta)<.05?'持平':(delta<0?'低 ':'高 ')+Math.abs(delta).toFixed(1)+'%'
 return '比近 30 天日低中位價'+label+' · '+row.samples+' 天樣本'
}

// One order book per item. A reference quote alone is never executable inventory.
function quoteBook(m,saved){
 const stamp=Math.max(...m.stamps.map(Date.parse))
 const df=saved.DF||m.seed?.DF||{},au=saved.AU||m.seed?.AU||{}
 const book={}
 for(const id of new Set([...Object.keys(m.depth),...Object.keys(df)])){
   const scan=df[id],local=scan?.[2]?.length&&scan[0]*1000>stamp
   const levels=local?scan[2]:m.depth[id]
   if(!levels?.length)continue
   const t=local?scan[0]*1000:stamp
   const source=local?(saved.DF?'副本手冊':'副本手冊 · 初始掃描'):'暴雪官方'
   const day=Math.floor((t/1000-1577808000)/86400)
   const quote=au[id]
   const history=priceHistory(day,m.daily?.[id],quote?.[3])
   const [[p,n]]=levels
   const matched=quote?.[1]===p&&(typeof quote[0]==='number'?Math.floor((quote[0]-1577808000)/86400)===day:quote[0]===new Date(t+28800000).toISOString().slice(0,10))
   const qty=local?levels.reduce((sum,x)=>sum+x[1],0):m.prices[id]?.[1]||n
   let head=0,risk=false
   for(let i=0;i<Math.min(5,levels.length-1);i++){
     head+=levels[i][1]
     if(head>0.05*qty)break
     if(qty>=5&&levels[i][0]<=levels[i+1][0]*0.6){risk=true;break}
   }
   book[id]={id,p,n,qty,t,source,levels,...history,matched,risk}
 }
 return book
}
function fillOrder(row,units){
 let cost=0
 for(const [p,n] of row?.levels||[]){
   const take=Math.min(units,n)
   cost+=take*p
   units-=take
   if(!units)return Math.ceil(cost)
 }
 return null
}
const factionNames={59:'瑟銀兄弟會',270:'贊達拉部族',529:'銀色黎明',576:'木喉要塞',609:'塞納里奧議會',749:'海達希亞水元素',2740:'祈倫托',2758:'夜爪德魯伊',2787:'陶土議會'}
const standingNames=['','仇恨','敵對','不友好','中立','友好','尊敬','崇敬','崇拜']
function recipeGuide(m,key,id){
 const source=m.learning?.[key]
 if(!source||source.out!==id)return {kind:'unknown',method:'取得方式待核對',route:[]}
 const {kind,pattern}=source
 const method=pattern?m.names[pattern]?.[0]||'使用配方物品 #'+pattern:
  ({trainer:'專業訓練師',starter:'學習專業時自動學會',quest:'完成任務',special:'特殊教學'})[kind]
 return {...source,method,route:source.route||[]}
}
function matchesRoute(g,filter){
 if(!filter||g.kind===filter)return true
 if(filter==='unknown')return !g.skill||g.variant||(g.pattern&&!g.route.length)
 const tag={vendor:'商人',drop:'掉落',quest:'任務'}[filter]
 return tag&&g.route.some(line=>line.includes(tag))
}
function renderGuide(node,x,add){
 const g=x.guide
 const panel=add(node,'div','','learn')
 add(panel,'strong',x.group+' '+(g.skill||'等級待核對')+' · '+g.method)
 if(g.pattern){
   const price=book[g.pattern]?.p
   add(panel,'small','圖樣物品 #'+g.pattern+(price?' · 拍賣最低 '+cash(price):''))
 }
 if(g.fee!=null)add(panel,'small','訓練費參考 '+cash(g.fee))
 for(const line of g.route)add(panel,'p',line)
 if(g.pattern&&!g.route.length)add(panel,'p','取得地點待核對，請先確認圖樣能否交易。')
 if(g.rep){
   const [faction,level]=g.rep
   add(panel,'small','聲望 · '+(factionNames[faction]||'#'+faction)+' '+(standingNames[level]||'等級待核對'))
 }
 if(g.variant)add(panel,'small','版本差異 · 材料表不同，技能和來源僅供參考')
 if(g.pattern===279307)add(panel,'small','10 人團隊副本 · 製作需縫紉機')
 const link=add(panel,'a','配方連結')
 link.href='#recipe='+x.key
 link.onclick=()=>{if(location.hash===link.hash)openRecipe()}
}

function evaluate(m,book,batch){
 const craft=[],green=[],task=[],risk=[],uses={}
 const register=(id,kind)=>{const x=uses[id]??={craft:0,task:0};x[kind]++}
 for(const [key,[group,id,name,amount,items]] of Object.entries(m.recipes)){
   const row=book[id]
   const parts=items.map(([k,n,label])=>{
     register(k,'craft')
     return {id:k,label,n:n*batch,cost:fillOrder(book[k],n*batch)}
   })
   const cost=parts.some(x=>x.cost==null)?null:parts.reduce((a,x)=>a+x.cost,0)
   const unit=row?Math.min(row.p,row.ref??Infinity):null
   const thin=!!row&&row.qty<=1&&!row.ref
   const value=row?Math.floor(unit*amount*batch*.95):null
   const profit=cost!=null&&value!=null?value-cost:null
   const suspect=!!row?.risk||parts.some(x=>book[x.id]?.risk)
   craft.push({guide:recipeGuide(m,key,id),key,group,id,name,parts,cost,value,profit,n:amount*batch,suspect,unit,thin,good:profit>0&&!suspect&&!thin})
 }
 for(const [id,values] of Object.entries(m.de)){
   const row=book[id]
   if(!row)continue
   const [,cls,,level,,,vendor]=m.names[id]
   const parts=values.map(([k,chance,min,max])=>{
     const price=book[k]?Math.min(book[k].p,book[k].ref??Infinity):null
     return {id:k,chance,min,max,price,gross:price==null?null:price*chance*(min+max)/2}
   })
   const cost=Math.ceil(row.p)
   const value=parts.some(x=>x.gross==null)?null:Math.floor(.95*parts.reduce((sum,x)=>sum+x.gross,0))
   const profit=value==null?null:value-cost
   const suspect=row.risk||parts.some(x=>book[x.id]?.risk)
   const thin=parts.some(x=>book[x.id]?.qty===1&&!book[x.id].ref)
   green.push({id,group:cls===2?'武器':'護甲',level,parts,vendor,value,cost,profit,suspect,thin,good:profit>0&&!thin&&vendor!=null&&value>vendor&&!suspect})
 }
 for(const [key,quest,group,items] of m.quests){
   const parts=items.map(([id,n])=>({id,n,cost:fillOrder(book[id],n)}))
   for(const {id,n,cost} of parts){
     register(id,'task')
     const row=book[id]
     const value=row?.ref?Math.floor(row.ref*n*.95):null
     const profit=value!=null&&cost!=null?value-cost:null
     const suspect=!!row?.risk
     task.push({id,key,group,quest,parts,n,cost,value,profit,suspect,good:profit>0&&!suspect&&row.p<=row.ref*.85})
   }
 }
 for(const row of Object.values(book)){
   if(row.risk)risk.push({...row,cost:Math.ceil(row.p*row.n),group:'異常低價',good:false,profit:null})
 }
 return {craft,green,task,risk,uses}
}
const labels={craft:'專業製作',green:'綠裝分解',task:'任務需求',risk:'異常低價'}
const tips={
 craft:'按逐檔報價買足材料，成品以最低掛單和歷史日低中位價的較低者估售，扣 5% 手續費。僅計固定產量，技能篩選只看已核對門檻，不代表已學會。未計商店替代價格、訓練費、圖樣費、冷卻與綁定。缺報價或數量不足時不計淨利。',
 green:'按經典版 cMaNGOS 機率試算單件分解，非永恆實測。材料取最低掛單和歷史日低中位價的較低者估售，扣 5% 費用。期望值高於買入及賣店才列為候選。購買前請確認裝備可分解。',
 task:'聯盟任務範例，非完整任務庫。單價低於前 30 天（至少 7 天有資料）每日低價中位數至少 15%，且買足該材料後按中位價轉售仍有淨利才列為候選。任務需求不保證有人購買。',
 risk:'前 5 檔內，低價部分不超過總量 5%，且價格不超過下一檔的 60%。這些可能是誘單或零星急售，已排除於首頁推薦。'
}
let category='craft',resultLimit=12,analysis,book
const cash=x=>x==null?'資料不足':(x<0?'−':'')+coins(Math.abs(x))
function goAnalysis(kind,positive=false,query=''){
 category=kind
 $('query').value=query
 $('positive').checked=positive
 $('category').value=kind
 $('profession').value=''
 $('skill').value=$('routeType').value=''
 resultLimit=12
 switchTab('research')
 renderAnalysis()
}
function updateAnalysis(){
 book=quoteBook(market,saved)
 analysis=evaluate(market,book,Math.floor(Math.max(1,Math.min(999,+$('batch').value||1))))
 const previous=$('profession').value
 $('profession').replaceChildren(new Option('所有專業',''))
 for(const group of new Set(analysis.craft.map(x=>x.group)))$('profession').add(new Option(group,group))
 $('profession').value=previous
 const box=$('paths')
 box.replaceChildren()
 for(const [kind,title] of Object.entries(labels)){
   const rows=analysis[kind]
   const good=rows.filter(x=>x.good).sort((a,b)=>b.profit-a.profit)
   const b=document.createElement('button')
   const line=document.createElement('strong')
   const note=document.createElement('small')
   line.textContent=title+' ↗'
   note.textContent=kind==='risk'?rows.length+' 筆待核對':good.length?good.length+' 筆候選 · '+(good[0].name||titleOf(good[0].id)):kind==='task'?market.quests.length+' 個任務 · 查看材料':'暫無候選 · 查看試算'
   b.dataset.kind=kind
   b.append(line,note)
   b.onclick=()=>goAnalysis(kind,kind==='green'&&!!good.length)
   box.append(b)
 }
 if(!$('research').hidden)renderAnalysis()
}
function renderAnalysis(){
 const kind=category
 $('category').value=kind
 $('skillLabel').hidden=$('routeType').hidden=$('batchLabel').hidden=$('profession').hidden=kind!=='craft'
 $('positiveLabel').hidden=kind==='risk'
 $('method').textContent=tips[kind]
 const query=$('query').value.trim().toLowerCase()
 const group=$('profession').value
 const rows=analysis[kind].filter(x=>{
   if(kind!=='risk'&&$('positive').checked&&!x.good)return false
   if(kind==='craft'&&group&&x.group!==group)return false
   if(kind==='craft'){
     const skill=+$('skill').value
     if(skill>0&&(!x.guide.skill||x.guide.skill>skill||x.guide.variant))return false
     if(!matchesRoute(x.guide,$('routeType').value))return false
   }
   const tokens=[x.guide?.pattern,x.guide?.method,...(x.guide?.route||[]),x.id,x.key,x.group,x.name,titleOf(x.id),x.quest,...(x.parts||[]).flatMap(p=>[p.id,p.label,titleOf(p.id)])]
   return tokens.some(v=>v!=null&&(/^\d+$/.test(query)?String(v)===query:String(v).toLowerCase().includes(query)))
 })
 const sort=$('order').value
 rows.sort((a,b)=>Number(b.good)-Number(a.good)||(sort==='cost'?(a.cost??Infinity)-(b.cost??Infinity):sort==='roi'?(b.profit==null?-Infinity:b.profit/b.cost)-(a.profit==null?-Infinity:a.profit/a.cost):(b.profit??-Infinity)-(a.profit??-Infinity)))
 $('stats').textContent=rows.length+' 筆 · '+rows.filter(r=>r.good).length+' 筆候選'
 const box=$('results')
 const open=new Set([...box.querySelectorAll('details[open]')].map(x=>x.dataset.key))
 box.replaceChildren()
 for(const x of rows.slice(0,resultLimit)){
   const row=book[x.id]
   const node=document.createElement('section')
   const add=(el,tag,str,cls='')=>{
     const child=document.createElement(tag)
     child.className=cls;child.textContent=str;el.append(child);return child
   }
   const pair=(el,label,value)=>{
     const line=add(el,'div','','pair')
     add(line,'span',label);add(line,'strong',value)
   }
   const value=(k,v)=>pair(node,k,cash(v))
   const title=x.name||titleOf(x.id)
   add(node,'small',x.group+' · '+(x.suspect||kind==='risk'?'異常待確認':x.good?'候選':x.profit==null?'資料不足':'僅試算'))
   add(node,'h2',title)
   if(kind==='craft')renderGuide(node,x,add)
   if(kind==='task')add(node,'p',x.quest+' · 需要 '+x.n+' 件')
   if(kind==='green')add(node,'p','物品等級 '+x.level+' · 經典機率估算')
   if(x.thin)add(node,'small',' · 估售僅一件掛單且歷史不足')
   if(kind==='craft')add(node,'p','預計產出 '+x.n+' 件 · '+x.parts.length+' 種材料')
   if(kind==='risk'){
     pair(node,'首檔',cash(row.p)+' × '+row.n)
     pair(node,'次檔',cash(row.levels[1][0])+' × '+row.levels[1][1])
     pair(node,'總在售量',row.qty+' 件')
   }else{
     value(kind==='craft'?'材料成本':kind==='task'?'單項湊齊成本':'單件買價',x.cost)
     if(kind==='green')value('直接賣店',x.vendor)
     if(kind==='task')value('歷史日低中位單價',row?.ref)
     value(kind==='green'?'分解稅後期望值':kind==='task'?'按中位轉售稅後':'成品稅後售值',x.value)
     const label=kind==='task'?'假設轉售淨利':kind==='green'?'期望損益':'估計淨利'
     add(node,'strong',label+' '+cash(x.profit)+(x.profit!=null&&x.cost?' · '+(100*x.profit/x.cost).toFixed(1)+'%':''),x.good?'profit':'muted')
   }
   const detail=add(node,'details','')
   detail.dataset.key=[kind,x.key,x.id].join('-')
   detail.open=open.has(detail.dataset.key)
   add(detail,'summary',({craft:'材料與成本',green:'分解產物與機率',task:'任務材料清單',risk:'查看掛單'})[kind])
   if(kind==='risk')row.levels.slice(0,6).forEach(([p,n],i)=>pair(detail,'第 '+(i+1)+' 檔',cash(p)+' × '+n))
   else for(const part of x.parts){
     const name=part.label||titleOf(part.id)
     if(kind==='green'){
       pair(detail,name+' × '+part.min+(part.max===part.min?'':'–'+part.max),(100*part.chance).toFixed(1)+'%')
       add(detail,'small','估售單價 '+cash(part.price))
     }else pair(detail,name+' × '+part.n,part.cost==null?'缺價或不足':cash(part.cost))
   }
   const usage=analysis.uses[x.id]
   if(kind!=='task'&&usage?.task)add(detail,'button','任務需求 × '+usage.task,'usage').onclick=()=>goAnalysis('task',false,x.id)
   if(kind!=='craft'&&usage?.craft)add(detail,'button','製作用途 × '+usage.craft,'usage').onclick=()=>goAnalysis('craft',false,x.id)
   if(kind==='green')add(detail,'p','機率為長期平均，單次可能虧損。')
   if(kind==='task')add(detail,'p','任務 #'+x.key+' · 利潤只計本項材料。')
   if(kind==='craft')add(detail,'p','配方 #'+x.key+' · 成品最低 '+cash(row?.p)+' · 估售單價 '+cash(x.unit))
   if(row)add(detail,'p',row.source+' · '+tw(row.t))
   if(kind!=='risk'&&row){
     const oldest=Math.min(row.t,...x.parts.map(p=>book[p.id]?.t??Infinity))
     const age=Math.floor((Date.now()-oldest)/60000)
     if(age>=15)add(node,'div','報價已過 '+age+' 分鐘，回遊戲核價','age')
   }
   add(detail,'button','查行情 #'+x.id).onclick=()=>{$('filter').value=x.id;switchTab('compare');draw()}
   box.append(node)
 }
 if(!rows.length)box.textContent='沒有符合項目，請更換關鍵字或取消「只看候選」。'
 $('nextResults').hidden=rows.length<=resultLimit
}
$('category').onchange=()=>goAnalysis($('category').value)
for(const id of ['query','positive','profession','order','skill','routeType'])$(id).oninput=()=>{resultLimit=12;renderAnalysis()}
$('batch').onchange=()=>{$('batch').value=Math.floor(Math.min(999,Math.max(1,+$('batch').value||1)));updateAnalysis()}
$('nextResults').onclick=()=>{resultLimit+=12;renderAnalysis()}
