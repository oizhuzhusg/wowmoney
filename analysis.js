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
function salesEstimate([seconds=0,partial=0,vanished=0,value=0]=[]){
 const units=partial+vanished,hours=seconds/3600
 const perDay=hours>=12?units*24/hours:null
 return {hours,partial,vanished,perDay,average:perDay!=null&&units>=5?value/units:null}
}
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
   const sales=salesEstimate(m.flow?.[id])
   const count=Math.ceil(qty*.15)
   const lowCost=fillOrder({levels},count)
   const lowAvg=lowCost==null?null:lowCost/count
   book[id]={id,p,n,qty,t,source,levels,...history,matched,risk,sales,lowAvg}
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

// Bound the batch by two days of estimated demand, available inventory,
// capital and the marginal profitability of each additional craft.
function craftLimit(recipe,quotes,daily,gold){
 if(daily==null||recipe.unit==null||recipe.suspect||recipe.thin)return null
 const limit=Math.min(999,Math.floor(2*daily/recipe.amount))
 let previous=0
 for(let count=1;count<=limit;count++){
   let current=0
   for(const part of recipe.parts){
     const total=fillOrder(quotes[part.id],count*part.each)
     if(total==null)return count-1
     current+=total
   }
   if(current>gold||current-previous>=Math.floor(recipe.unit*recipe.amount*.95))return count-1
   previous=current
 }
 return limit
}

function evaluate(m,book,batch,chef=0){
 const craft=[],green=[],salvage=[],task=[],risk=[],uses={}
 const register=(id,kind)=>{const x=uses[id]??={craft:0,task:0};x[kind]++}
 for(const [key,[group,id,name,amount,items]] of Object.entries(m.recipes)){
   const row=book[id]
   const parts=items.map(([k,n,label])=>{
     register(k,'craft')
     return {id:k,label,each:n,n:n*batch,cost:fillOrder(book[k],n*batch)}
   })
   const cost=parts.some(x=>x.cost==null)?null:parts.reduce((a,x)=>a+x.cost,0)
   const unit=row?Math.min(row.p,row.ref??Infinity,row.sales.average??Infinity):null
   const thin=!!row&&row.qty<=1&&!row.ref
   const guide=recipeGuide(m,key,id)
   const bonus=chef&&group==='烹飪'&&flKnown(id,guide)?chef:0
   const expected=amount+bonus/100
   const value=row?Math.floor(unit*expected*batch*.95):null
   const profit=cost!=null&&value!=null?value-cost:null
   const suspect=!!row?.risk||parts.some(x=>book[x.id]?.risk)
   craft.push({guide,key,group,id,name,amount:expected,bonus,parts,cost,value,profit,n:+(expected*batch).toFixed(2),suspect,unit,thin,good:profit>0&&!suspect&&!thin})
 }
 const craftByItem=new Map()
 for(const recipe of craft){
   const key=String(recipe.id)
   if(!craftByItem.has(key))craftByItem.set(key,[])
   craftByItem.get(key).push(recipe)
 }
 for(const [id,values] of Object.entries(m.de)){
   const row=book[id]
   const [,cls,,level,,,vendor]=m.names[id]
   const parts=disenchantParts(values,cls,level,book)
   const materialRisk=parts.some(x=>book[x.id]?.risk)
   const thin=parts.some(x=>book[x.id]?.qty===1&&!book[x.id].ref)
   for(const recipe of craftByItem.get(id)||[]){
     const estimate=expectedReturns(parts,recipe.n,recipe.cost)
     const {profit,value:revenue}=estimate
     const suspect=materialRisk||recipe.parts.some(x=>book[x.id]?.risk)
     const store=m.names[id][2]==='forever'&&vendor!=null?vendor*recipe.n:null
     const good=profit>0&&!suspect&&!thin&&revenue>Math.max(recipe.value??0,store??0)
     salvage.push({...recipe,outputs:parts,store,sale:recipe.value,...estimate,suspect,thin,good})
   }
   if(!row)continue
   const cost=Math.ceil(row.p)
   const estimate=expectedReturns(parts,1,cost)
   const {profit,value}=estimate
   const suspect=row.risk||materialRisk
   green.push({id,group:cls===2?'武器':'護甲',level,parts,vendor,...estimate,cost,suspect,thin,good:profit>0&&!thin&&vendor!=null&&value>vendor&&!suspect})
 }
 const deliveries=new Map()
 for(const [key,quest,group,items] of m.quests){
   const signature=JSON.stringify([quest,items])
   const locations=deliveries.get(signature)
   if(locations){
     locations.push({key,group})
     for(const [id] of items)register(id,'task')
     continue
   }
   const places=[{key,group}]
   deliveries.set(signature,places)
   const parts=items.map(([id,n])=>({id,n,cost:fillOrder(book[id],n)}))
   for(const {id,n,cost} of parts){
     register(id,'task')
     const row=book[id]
     const value=row?.ref?Math.floor(row.ref*n*.95):null
     const profit=value!=null&&cost!=null?value-cost:null
     const suspect=!!row?.risk
     task.push({id,key,group,places,quest,parts,n,cost,value,profit,suspect,good:profit>0&&!suspect&&row.p<=row.ref*.85})
   }
 }
 for(const row of Object.values(book)){
   if(row.risk)risk.push({...row,cost:Math.ceil(row.p*row.n),group:'異常低價',good:false,profit:null})
 }
 return {craft,green,salvage,task,risk,uses,rare:rareDeals(m,book),essence:essenceRoutes(book,1)}
}
const labels={craft:'專業製作',salvage:'製作後分解',essence:'精華轉換',green:'綠裝分解',rare:'藍紫裝分解',task:'任務需求',risk:'異常低價'}
const modelNote='兩套綠裝機率（cMaNGOS、Forever Goldmaker）共用台服材料估價並扣 5%，取較低的直接出售期望值。精華轉換另列，兩套模型均未經永恆版實測驗證。'
const tips={
 essence:'聯盟 · 依 1 強效 ⇄ 3 次級試算，永恆版能否轉換請先在遊戲確認。逐檔買足，產物按最低掛單、歷史參考和可用推估售價中的最低值估售，扣 5%。正價差不保證售出。',
 salvage:modelNote+'按材料逐檔買入成本，比較成品拍賣、賣店與分解後出售。期望淨利為正且優於已知其他售價才列候選。請確認可分解、綁定與附魔技能。',
 craft:'按逐檔報價買足材料，成品取最低掛單、歷史日低中位價及可用推估售價中的最低值，扣 5% 手續費。本金只用於建議製作次數，手動試算不限本金。僅計固定產量，技能篩選只看已核對門檻，不代表已學會。未計商店替代價格、訓練費、圖樣費、冷卻與綁定。缺報價或數量不足時不計淨利。',
 rare:'只列有買斷價的藍裝與紫裝。以經典版分解表和 Goldmaker 假設交叉試算，取較低稅後估值。缺價或超過模型等級範圍不推薦。請核對物品等級、綁定、分解限制與永恆版實際產出。單次可能虧損。',
 green:modelNote+'期望值高於買入及賣店才列為候選。購買前請確認裝備可分解。',
 task:'聯盟任務範例，非完整任務庫。單價低於前 30 天（至少 7 天有資料）每日低價中位數至少 15%，且買足該材料後按中位價轉售仍有淨利才列為候選。任務需求不保證有人購買。',
 risk:'前 5 檔內，低價部分不超過總量 5%，且價格不超過下一檔的 60%。這些可能是誘單或零星急售，已排除於首頁推薦。'
}
let category='craft',resultLimit=12,analysis,book
const cash=x=>x==null?'資料不足':(x<0?'−':'')+coins(Math.abs(x))
function goAnalysis(kind,positive=false,query=''){
 category=kind
 $('quality').value=''
 $('deFilter').value=''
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
 analysis=evaluate(market,book,Math.floor(Math.max(1,Math.min(999,+$('batch').value||1))),fl?.chef||0)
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
   b.onclick=()=>goAnalysis(kind,['green','salvage'].includes(kind)&&!!good.length)
   box.append(b)
 }
 if(!$('research').hidden)renderAnalysis()
}
function renderAnalysis(){
 const kind=category
 const making=kind==='craft'||kind==='salvage'
 const gear=kind==='green'||kind==='rare'
 const comparing=kind==='salvage'||gear
 $('quality').hidden=kind!=='rare'
 $('deFilter').querySelector('[value=needsConversion]').disabled=kind==='rare'
 $('deFilter').hidden=$('trials').hidden=!comparing
 $('cyclesLabel').hidden=kind!=='essence'
 $('category').value=kind
 $('skillLabel').hidden=$('routeType').hidden=$('batchLabel').hidden=$('profession').hidden=!making
 $('flOnlyLabel').hidden=!making||!fl?.recipes.length
 $('positiveLabel').hidden=kind==='risk'
 $('craftGoldLabel').hidden=kind!=='craft'
 $('method').textContent=tips[kind]
 const query=$('query').value.trim().toLowerCase()
 const group=$('profession').value
 const current=kind==='essence'?essenceRoutes(book,Math.min(999,Math.max(1,Math.floor(+$('cycles').value||1)))):analysis[kind]
 const rows=current.filter(x=>{
   if(kind==='rare'&&$('quality').value&&x.quality!==$('quality').value)return false
   if(comparing&&$('deFilter').value==='buffer'){
     if(!x.good||Math.floor(x.value*9/10)<x.cost)return false
   }else if(comparing&&$('deFilter').value&&!x[$('deFilter').value])return false
   if(kind!=='risk'&&$('positive').checked&&!x.good)return false
   if(making&&$('flOnly').checked&&!flKnown(x.id,x.guide))return false
   if(making&&group&&x.group!==group)return false
   if(making){
     const skill=+$('skill').value
     if(skill>0&&(!x.guide.skill||x.guide.skill>skill||x.guide.variant))return false
     if(!matchesRoute(x.guide,$('routeType').value))return false
   }
   const tokens=[x.guide?.pattern,x.guide?.method,...(x.guide?.route||[]),x.id,x.key,x.group,x.name,titleOf(x.id),x.quest,...(x.places||[]).flatMap(p=>[p.key,p.group]),...[...(x.parts||[]),...(x.outputs||[])].flatMap(p=>[p.id,p.label,titleOf(p.id)])]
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
   if(kind==='essence'){
     renderEssence(node,x,add,pair)
     box.append(node)
     continue
   }
   add(node,'h2',title)
   if(making&&flKnown(x.id,x.guide))add(node,'small','角色已學'+(x.bonus?' · 大廚師 '+x.bonus+'% 額外一份，產出為期望值':''),'demand')
   if(making)renderGuide(node,x,add)
   if(kind==='task'){
     add(node,'p',x.quest+' · 需要 '+x.n+' 件')
     if(x.places.length>1)add(node,'small',x.places.map(p=>p.group).join(' ／ '))
     add(node,'button','追蹤材料價格','usage').onclick=()=>openTracker(x.id,'A')
   }
   if(gear)add(node,'p','物品等級 '+x.level+(x.unsupported?' · 超出對照範圍':' · 兩套機率對照'))
   if(kind==='rare'&&!x.vendor)add(node,'div','缺少有效賣店價，請確認可分解，暫不推薦','age')
   if(x.thin)add(node,'small',' · 估售僅一件掛單且歷史不足')
   if(making)add(node,'p','預計產出 '+x.n+' 件 · '+x.parts.length+' 種材料')
   if(kind==='craft'&&row){
     const limit=craftLimit(x,book,row.sales.perDay,Math.floor(+$('craftGold').value*10000))
     if(limit!=null){
       add(node,'div',limit?'依本金和兩天推估銷量，最多做 '+limit+' 次':'依現有本金、成本與需求，建議暫緩','demand')
       if(limit)add(node,'button','試算 '+limit+' 次','usage').onclick=()=>{
         $('batch').value=limit;updateAnalysis()
         const selected=[...$('results').querySelectorAll('details')].find(d=>d.dataset.key===detail.dataset.key)
         selected?.parentElement.scrollIntoView({block:'center'})
       }
     }else if(row.sales.perDay==null)add(node,'div','建議製作量待估 · 已觀測 '+Math.floor(row.sales.hours)+'/12 小時','caption')
   }
   if(kind==='risk'){
     pair(node,'首檔',cash(row.p)+' × '+row.n)
     pair(node,'次檔',cash(row.levels[1][0])+' × '+row.levels[1][1])
     pair(node,'總在售量',row.qty+' 件')
   }else{
     value(making?'材料成本':kind==='task'?'單項湊齊成本':'單件買價',x.cost)
     if(gear)value('直接賣店',x.vendor)
     if(kind==='task')value('歷史日低中位單價',row?.ref)
     if(kind==='salvage'){
       value('整批成品稅後售值',x.sale)
       value('整批直接賣店',x.store)
     }
     if(comparing){
       renderReturns(node,x,add,pair)
       if(x.profit!=null)pair(node,'產物跌價 10% 後損益',cash(Math.floor(x.value*9/10)-x.cost))
     }
     value(comparing?'保守稅後期望值':kind==='task'?'按中位轉售稅後':'成品稅後售值',x.value)
     const label=kind==='task'?'假設轉售淨利':gear||kind==='salvage'?'期望損益':'估計淨利'
     add(node,'strong',label+' '+cash(x.profit)+(x.profit!=null&&x.cost?' · '+(100*x.profit/x.cost).toFixed(1)+'%':''),x.good?'profit':'muted')
   }
   if(comparing)add(node,'button','記錄實際分解','usage').onclick=()=>openTrial(x.id)
   const detail=add(node,'details','')
   detail.dataset.key=[kind,x.key,x.id].join('-')
   detail.open=open.has(detail.dataset.key)
   add(detail,'summary',({craft:'材料與成本',salvage:'材料與分解產物',green:'分解產物與機率',rare:'分解產物與機率',task:'任務材料清單',risk:'查看掛單'})[kind])
   if(kind==='rare')add(detail,'p','以下為經典版產量，兩套平均產量列於下方。')
   if(kind==='risk')row.levels.slice(0,6).forEach(([p,n],i)=>pair(detail,'第 '+(i+1)+' 檔',cash(p)+' × '+n))
   else for(const part of x.parts){
     const name=part.label||titleOf(part.id)
     if(gear){
       if(part.chance)pair(detail,name+' × '+part.min+(part.max===part.min?'':'–'+part.max),(100*part.chance).toFixed(1)+'%')
       else pair(detail,name,'僅 Goldmaker')
       add(detail,'small','估售單價 '+cash(part.price))
     }else{
       pair(detail,name+' × '+part.n,part.cost==null?'缺價或不足':cash(part.cost))
       if(making&&(pfSnapshot||fl?.useStock)){
         const stock=currentStock().get(+part.id),qty=stock?.qty||0
         add(detail,'small','庫存 '+qty+' · 還需 '+Math.max(0,part.n-qty)+'　'+(stock?.locations.join('、')||''))
       }
     }
   }
   if(kind==='salvage'){
     add(detail,'p','每件分解機率 · 經典版參考，單次可能虧損')
     for(const part of x.outputs)pair(detail,titleOf(part.id)+' × '+part.min+'–'+part.max,(100*part.chance).toFixed(1)+'%')
   }
   const usage=analysis.uses[x.id]
   if(kind!=='task'&&usage?.task)add(detail,'button','任務需求 × '+usage.task,'usage').onclick=()=>goAnalysis('task',false,x.id)
   if(!making&&usage?.craft)add(detail,'button','製作用途 × '+usage.craft,'usage').onclick=()=>goAnalysis('craft',false,x.id)
   if(comparing){
     add(detail,'p','每件平均產量 · cMaNGOS ／ Goldmaker')
     for(const p of x.outputs||x.parts){
       pair(detail,titleOf(p.id),p.classic.toFixed(3)+' ／ '+(p.goldmaker==null?'—':p.goldmaker.toFixed(3)))
       if(p.convert)add(detail,'small','每件換算估價 '+cash(p.price)+' → '+cash(p.best))
     }
     add(detail,'p','機率為長期平均，單次可能虧損。')
   }
   if(kind==='task'){
     pair(detail,'整份材料總成本',cash(x.parts.some(p=>p.cost==null)?null:x.parts.reduce((sum,p)=>sum+p.cost,0)))
     for(const place of x.places)add(detail,'p','任務 #'+place.key+' · '+place.group)
     add(detail,'small','同名同材料合併顯示，每次交付只需一份。利潤只計本項材料。')
   }
   if(making)add(detail,'p','配方 #'+x.key+' · 成品最低 '+cash(row?.p)+' · 估售單價 '+cash(x.unit))
   if(row)add(detail,'p',row.source+' · '+tw(row.t))
   if(kind!=='risk'){
     const oldest=Math.min(row?.t??Infinity,...(x.outputs||[]).map(p=>book[p.id]?.t??Infinity),...x.parts.map(p=>book[p.id]?.t??Infinity))
     const age=Math.floor((Date.now()-oldest)/60000)
     if(age>=15)add(node,'div','報價已過 '+age+' 分鐘，回遊戲核價','age')
   }
   add(detail,'button','查行情 #'+x.id).onclick=()=>{$('house').value='A';$('filter').value=x.id;switchTab('compare');draw()}
   box.append(node)
 }
 if(!rows.length){
   box.textContent='沒有符合項目。'
   const reset=document.createElement('button')
   reset.textContent='清除篩選'
   reset.onclick=()=>goAnalysis(kind)
   box.append(reset)
 }
 $('nextResults').hidden=rows.length<=resultLimit
}
$('deFilter').onchange=()=>{
 if($('deFilter').value)$('positive').checked=false
 resultLimit=12;renderAnalysis()
}
$('cycles').onchange=()=>{
 $('cycles').value=Math.min(999,Math.max(1,Math.floor(+$('cycles').value||1)))
 renderAnalysis()
}
$('category').onchange=()=>goAnalysis($('category').value)
for(const id of ['query','quality','positive','profession','order','skill','routeType','craftGold'])$(id).oninput=()=>{if(id==='positive')$('deFilter').value='';resultLimit=12;renderAnalysis()}
$('batch').onchange=()=>{$('batch').value=Math.floor(Math.min(999,Math.max(1,+$('batch').value||1)));updateAnalysis()}
$('nextResults').onclick=()=>{resultLimit+=12;renderAnalysis()}
