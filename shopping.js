// User's six-profession checklist, in screenshot order. Quantities are units.
const supplyLists={
 '煉金':{765:116,785:84,2447:7,2449:109,2450:168,3371:207},
 '工程':{818:84,2318:252,2319:6,2589:94,2592:6,2836:17,2840:46,2841:30,2880:20,4357:78,4364:48,4377:12,4404:6},
 '製皮':{783:11,2318:960,2319:48,2320:30,2321:134,4289:11,4231:97,4234:90,3383:6,4461:60,4294:1,13287:1},
 '鍛造':{2835:222,2841:400,2880:248,2319:124,3575:30,2605:5},
 '附魔':{10940:190,11083:20,247786:31,10938:4,1210:1,6217:1,6338:1,6347:1},
 '裁縫':{2320:329,2321:90,2604:76,2996:545,4234:32,4305:68,4306:160,4338:25,6260:20,5771:1,6271:1}
}
// Forever TW purchase_price per merchant pack, before discounts. No limited patterns.
const supplyShops={3371:[20,5],2880:[100,1],2320:[10,1],2321:[100,1],4289:[50,1],
 2604:[50,1],2605:[100,1],6260:[50,1],6217:[124,1]}
const supplyCraft={4364:2425,4377:2441,2996:2359,4305:2376,4231:2195,4357:2413}
const supplySelection=new Set(Object.keys(supplyLists))

function supplyPlan(groups,quotes,craft,history={},inventory=new Map()){
 const needs=new Map()
 function request(id,n,from){
   const row=needs.get(id)||{id,qty:0,from:[]}
   row.qty+=n
   row.from.push([from,n])
   needs.set(id,row)
 }
 for(const group of groups)
   for(const [id,n] of Object.entries(supplyLists[group]))request(+id,n,group)
 // Expand only the missing output. Merge inputs before consuming their price levels.
 if(craft)for(const [key,recipe] of Object.entries(supplyCraft)){
   const row=needs.get(+key),r=market.recipes[recipe]
   if(!row||r?.[1]!==row.id||r[3]!==1)continue
   const stock=(inventory.get(row.id)?.qty||0)+(quotes[key]?.levels||[]).reduce((s,[,n])=>s+n,0)
   if(stock>=row.qty)continue
   row.make=row.qty-stock
   row.inputs=r[4].map(([id,n])=>[id,n*row.make])
   for(const [id,n] of row.inputs)request(id,n,row.id)
 }
 let cost=0,reserve=0,missing=0,unknown=0
 const rows=[...needs.values()]
 for(const row of rows){
   const q=quotes[row.id],shop=supplyShops[row.id]
   row.owned=Math.min(row.qty,inventory.get(row.id)?.qty||0)
   row.left=row.qty-row.owned-(row.make||0)
   row.lines=[]
   row.cost=0
   function take(source,p,n){
     row.lines.push({source,p,n})
     row.cost+=p*n
     row.left=Math.max(0,row.left-n)
   }
   for(const [p,n] of q?.levels||[]){
     if(!row.left||shop&&p>=shop[0]/shop[1])break
     take(q.source,p,Math.min(n,row.left))
   }
   if(shop&&row.left)take('商人',shop[0]/shop[1],Math.ceil(row.left/shop[1])*shop[1])
   cost+=row.cost
   if(row.left){
     missing++
     const last=row.lines.at(-1)?.p
     const recent=Object.values(history[row.id]||{}).at(-1)
     row.basis=last?'末檔':'近期低價'
     row.ref=last||recent
     if(row.ref)reserve+=row.ref*row.left
     else unknown++
   }
 }
 return {rows,cost,reserve,missing,unknown}
}

function renderSupplies(){
 const make=$('supplyMake').checked,buttons=$('supplyGroups'),list=$('supplyRows')
 const plan=groups=>supplyPlan(groups,book,make,market.daily,currentStock())
 const total=plan(supplySelection)
 $('supplyStamp').textContent='台服 PvE 聯盟 · '+feedStatus(market,offline,Date.now())
 buttons.replaceChildren()
 for(const name of Object.keys(supplyLists)){
   const one=plan([name])
   const b=trackNode(buttons,'button',name)
   b.setAttribute('aria-pressed',String(supplySelection.has(name)))
   trackNode(b,'strong',coins(one.cost))
   trackNode(b,'small',one.missing?'缺 '+one.missing+' 項':'可備齊')
   b.onclick=()=>{
     if(supplySelection.has(name))supplySelection.delete(name)
     else supplySelection.add(name)
     renderSupplies()
     buttons.children[Object.keys(supplyLists).indexOf(name)].focus({preventScroll:true})
   }
 }
 $('supplyAll').onclick=()=>{
   const selectAll=supplySelection.size!==6
   supplySelection.clear()
   if(selectAll)
     Object.keys(supplyLists).forEach(n=>supplySelection.add(n))
   renderSupplies()
 }
 $('supplyAll').textContent=supplySelection.size===6?'清空':'全選'
 $('supplySum').textContent=supplySelection.size?'可購小計　'+coins(total.cost):'選擇要練的專業'
 $('supplyGap').textContent=!supplySelection.size?'':total.missing?
   '缺 '+total.missing+' 項 · 缺口預估另備 '+coins(total.reserve)+' · 合計約 '+coins(total.cost+total.reserve)+(total.unknown?'（另有 '+total.unknown+' 項無價未計）':''):
   '清單可備齊'
 list.replaceChildren()
 for(const row of total.rows.sort((a,b)=>Number(b.left>0)-Number(a.left>0)||b.cost-a.cost)){
   if($('supplyOnly').checked&&!row.left)continue
   const d=trackNode(list,'details',''),s=trackNode(d,'summary','')
   trackNode(s,'strong',titleOf(row.id)+' × '+row.qty)
   const sources=row.lines.map(l=>l.source==='商人'?'商人':'拍賣').filter((v,i,a)=>a.indexOf(v)===i)
   if(row.owned)sources.unshift('庫存抵扣 '+row.owned+' · 還需 '+(row.qty-row.owned))
   if(row.make)sources.push('自製 '+row.make)
   if(row.left)sources.push('缺 '+row.left)
   trackNode(s,'span',sources.join(' · '),row.left?'age':'')
   trackNode(s,'b',row.lines.length||row.owned===row.qty?coins(row.cost):'—')
   trackNode(d,'p',row.from.map(([k,n])=>(typeof k==='number'?titleOf(k):k)+' × '+n).join(' · '))
   if(row.owned)for(const line of currentStock().get(row.id).locations)trackNode(d,'div',line)
   for(const l of row.lines)trackNode(d,'div',l.source+'　'+coins(l.p)+' × '+l.n+' ＝ '+coins(l.p*l.n))
   if(row.make)trackNode(d,'p','自製 '+row.make+' 份，原料已併入清單 · '+row.inputs.map(([id,n])=>titleOf(id)+' × '+n).join('、'))
   if(row.left)trackNode(d,'p',row.ref?'缺口按'+row.basis+'估算 · '+coins(row.ref)+' × '+row.left+' ＝ '+coins(row.ref*row.left):'無掛單或歷史報價，未計入預算','age')
 }
 if(!list.children.length&&supplySelection.size)trackNode(list,'p','目前沒有缺貨項目')
}
$('supplyMake').onchange=$('supplyOnly').onchange=renderSupplies
