// ForeverLink legacy-challenges.json criterion IDs (normal dungeon challenges).
const advInstances={
 19213:'怒焰裂谷或領主大廳',116049:'羅德隆廢墟',18524:'哀嚎洞穴',3262:'死亡礦坑',3263:'影牙城堡',116054:'挖掘場：濕地',
 116050:'達拉然城',18526:'黑澗深淵',18529:'諾姆瑞根',116053:'沉沒之城',116058:'血色修道院・墓地',116059:'血色修道院・圖書館',116060:'血色修道院・軍械庫',3264:'血色修道院・大教堂',18528:'剃刀沼澤',116052:'克羅多克要塞',
 18530:'剃刀高地',18531:'奧達曼',3265:'祖爾法拉克',18532:'瑪拉頓',116057:'奧卡茲監獄',18533:'阿塔哈卡神廟',3266:'黑石深淵',116055:'黑喉要塞',18534:'黑石塔下層',3268:'黑石塔上層',19263:'通靈學院',119884:'斯坦索姆・血色區',18471:'斯坦索姆・亡靈區',545:'厄運之槌・東',18535:'厄運之槌・北',546:'厄運之槌・西',116056:'塑造者之臺'
}
// Quest log headings can refer to the quest giver or to several different wings.
const advDest={7488:545,5526:545,7482:546,5518:18535,4729:18534,4742:18534,4866:18534,5529:19263,5343:19263,4771:19263,4024:3266,97327:116055}
const advHunter=[ // DungeonsForever zhTW Data_DungeonLoot
 [18534,16676,'指揮官沃恩','手套'],[18534,16680,'軍需官茲格雷斯','腰帶'],[18534,16679,'維姆薩拉克','肩甲'],
 [19263,16677,'黑暗院長加丁','軟帽'],[18471,16675,'奈魯布恩坎','長靴'],[18471,16678,'瑞文戴爾男爵','護腿'],
 [3268,16674,'達基薩斯將軍','外套']
]
function readAdventure(read,last){
 const list=x=>Array.isArray(x)?x.filter(v=>v&&typeof v==='object'):[]
 const quests=read('quests')?.quests,locks=read('lockouts')?.lockouts
 return {
  stamp:last.quests?.t,known:Array.isArray(quests),
  quests:list(quests).map(({id,title,zone,level,objectiveSummary,objectives,complete,failed})=>({
   id,title,zone,level,objectiveSummary,complete,failed,objectives:list(objectives)
  })),
  dawn:list(read('rep')?.factions).find(f=>f.id===529),
  locks:Array.isArray(locks)?list(locks):null,lockStamp:last.lockouts?.t,
  challenges:list(read('legacyChallenges')?.items).filter(c=>[62031,62032,62033].includes(c.id))
   .map(c=>({completed:c.completed,criteria:list(c.criteria)}))
 }
}
function advMaterials(q){
 const result=[]
 for(const o of q.objectives){
  if(o.type!=='item'||o.done||!(o.need>o.have))continue
  const name=String(o.objectiveText).replace(/^\d+\s*\/\s*\d+\s*/,'').trim()
  const id=new Map([['符文布卷',14048],['硬甲皮',8170],['符文線',14341],['附魔瑟銀錠',12655],['恢復水晶',11562]]).get(name)
  if(!id)continue
  const stock=flStock.get(id),take=Math.max(o.have,stock?.places.背包||0)
  const left=Math.max(0,o.need-take),fetch=Math.min(left,(stock?.qty||0)-(stock?.places.背包||0))
  const buy=left-fetch,cost=buy?fillOrder(book[id],buy):0
  result.push({name,buy,cost,text:name+' · '+(fetch?'銀行或信箱取 '+fetch+' 件 · ':'')+
    (buy?'缺 '+buy+' 件 · '+(cost==null?'拍賣深度不足':'聯盟估價 '+cash(cost)):'庫存足夠')})
 }
 return result
}
function adventurePlan(a,goal,query){
 const groups=new Map(),instances=new Set([...Object.values(advInstances),'黑石塔','斯坦索姆','厄運之槌','熔火之心','奧妮克希亞的巢穴','祖爾格拉布'])
 function group(name){
  if(!groups.has(name))groups.set(name,{name,dungeon:instances.has(name),quests:[],gear:[],legacy:false})
  return groups.get(name)
 }
 for(const q of a.quests){
  const name=advInstances[advDest[q.id]]||q.zone||'未分類'
  if(query&&![name,q.zone,q.title,q.objectiveSummary,...q.objectives.map(o=>o.objectiveText)].some(v=>String(v||'').includes(query)))continue
  group(name).quests.push(q)
 }
 for(const c of a.challenges)if(!c.completed)for(const r of c.criteria){
  if(r.done===false&&advInstances[r.id])group(advInstances[r.id]).legacy=true
 }
 if(fl.job==='HUNTER'&&fl.level>=60)for(const [dest,id,boss,label] of advHunter){
  if(!fl.gear.some(v=>v.id===id)&&!flStock.has(id))group(advInstances[dest]).gear.push((market.names[id]?.[0]||'馭獸者'+label)+' · '+boss)
 }
 const rows=[]
 for(const g of groups.values()){
  const {name,quests,legacy,gear,dungeon}=g
  if(query&&!quests.length&&!name.includes(query))continue
  const active=quests.filter(q=>!q.complete&&!q.failed),ready=quests.filter(q=>q.complete&&!q.failed).length
  const mats=active.flatMap(advMaterials)
  const partial=active.filter(q=>q.objectives.some(o=>o.done||o.have>0)).length
  const lock=(a.locks||[]).find(l=>l.name&&(name===l.name||name.startsWith(l.name+'・')))
  const reset=lock&&Number.isFinite(lock.resetIn)?(a.lockStamp+lock.resetIn)*1000:null
  const busy=!!lock&&(!reset||reset>Date.now())
  const n=active.length
  if(goal==='instance'&&!dungeon||goal==='legacy'&&!legacy||goal==='gear'&&!gear.length||goal==='quest'&&!quests.length||
     goal==='solo'&&dungeon||goal==='short'&&(!n&&!ready||dungeon&&!ready)||goal==='gold'&&(!mats.length&&!ready))continue
  const score=({mix:legacy*6+n*2+partial+gear.length+ready,instance:n*2+partial+legacy*3+gear.length,legacy:n*2+partial,gear:gear.length*5+n,quest:ready*5+n+partial,
    solo:n+ready+partial,short:ready*10+partial*3+n,gold:ready*5+mats.length})[goal]
  rows.push({...g,overlap:goal==='mix'&&legacy&&n>0,active,ready,mats,partial,busy,reset,score})
 }
 return rows.sort((a,b)=>a.busy-b.busy||b.overlap-a.overlap||b.score-a.score)
}
function renderAdventure(){
 const info=$('advInfo'),box=$('advRows'),el=trackNode,a=fl?.adventure
 const expanded=new Set([...box.querySelectorAll('details[open]')].map(d=>d.dataset.quest))
 info.replaceChildren();box.replaceChildren()
 if(!a){
  info.textContent=(fl?'舊快照沒有任務欄位，請重新匯入。':'')+'請到「我的角色」選擇帳號版 ForeverLink.lua。可一併選取角色檔，資料只留在這個瀏覽器。'
  return
 }
 const goal=$('advGoal').value,rows=adventurePlan(a,goal,$('advSearch').value.trim())
 const missing=a.challenges.flatMap(c=>c.completed?[]:c.criteria.filter(r=>r.done===false))
 const ready=a.quests.filter(q=>q.complete&&!q.failed).length
 el(info,'b',fl.name+' · '+(a.known?tw(a.stamp*1000)+' 任務快照 · '+a.quests.length+' 個任務 · '+ready+' 個待回報':'未取得同角色任務，請 /flk sync 後 /reload 再匯入'))
 el(info,'div',(a.challenges.length?'一般副本傳承 · 已確認缺 '+missing.length+' 項 '+missing.map(r=>advInstances[r.id]||'未辨識').join('、'):'傳承進度未知')+
  '　｜　'+(a.locks?'快照有 '+a.locks.length+' 筆副本鎖定':'鎖定未知')+' · 入場前請在遊戲確認')
 const notes={
  mix:'優先列出傳承與任務重疊的路線，再考慮任務進度和獵人套裝。點任務看目標與回報提示。',
  instance:'同一趟能推進的任務越多越優先，兼顧傳承和套裝。未辨識的副本可能歸在原任務區域。',
  legacy:'只列一般副本挑戰尚缺的條件。同一組需全部完成，單趟不一定取得傳承點。',
  gear:'比對 60 級獵人身上與存檔庫存，列出部分馭獸者套裝掉落來源。未列入背包的物品可能已有，掉落與提升均不保證。',
  quest:'先回報已完成任務，再清同區目標。按任務日誌分區，回報地以任務說明為準。',
  solo:'排除已辨識的副本，優先同區多任務。野外精英、隊伍需求請再確認。',
  short:'優先回報和已開始的野外任務。未計交通和組隊時間，不保證一小時內完成。',
  gold:'先看可回報與可估價材料。缺乏任務獎金、掉率和耗時，無法推算任務淨收益。刷怪收益請看每小時打金估算。'
 }
 el(info,'p',notes[goal])
 if(rows.some(g=>g.mats.length))el(info,'p','備料逐任務獨立估算，使用此角色庫存。僅估已核對的材料，未列價不代表免費。'+feedStatus(market,offline,Date.now()))
 const coin=fl.currencies.find(c=>c.id===3469)
 if(coin&&fl.job==='HUNTER'&&fl.level>=60&&!fl.gear.some(v=>v.id===272397)&&!flStock.has(272397))
  el(info,'div',coin.name+' × '+coin.quantity+' · 遊俠腰帶（參考價 100 枚）'+(coin.quantity>=100?'可付足':'還差 '+(100-coin.quantity)+' 枚')+'，請向商人確認。未預估單趟真幣。')
 if(fl.gear.some(v=>v.id===11122))el(info,'p','出發提醒 · 已裝備棍子上的胡蘿蔔，下馬後記得換戰鬥飾品。','age')
 if(!rows.length)el(box,'p','沒有符合的紀錄，請切換目標或清除搜尋。')
 for(const [i,g] of rows.entries()){
  const card=el(box,'section','')
  el(card,'small',(i===0&&!g.busy?'優先考慮 · ':'')+(g.dungeon?'副本 · 建議組隊':'任務區域')+(g.legacy?' · 傳承未完成':''))
  el(card,'h2',g.name)
  if(g.busy)el(card,'b','有鎖定紀錄'+(g.reset?' · 預計重置 '+tw(g.reset):''))
  if(g.quests.length)el(card,'p',g.active.length+' 個進行中'+(g.partial?'（已有進度 '+g.partial+'）':'')+' · '+g.ready+' 個待回報')
  if(g.legacy&&!g.quests.length)el(card,'p','補副本通關條件，未匹配到已接任務。')
  const f=a.dawn
  if(f&&/斯坦索姆|通靈學院/.test(g.name))el(card,'p','銀色黎明 · '+f.label+(f.max>f.value&&f.standing<8?' · 距下一級 '+(f.max-f.value):''))
  if(g.name.startsWith('斯坦索姆')&&a.quests.some(q=>q.id===5281&&q.complete&&!q.failed))el(card,'p','進本前先找伊根回報「永不安息的靈魂」，確認後續任務。','age')
  for(const item of g.gear)el(card,'p','套裝候選 · '+item)
  for(const m of g.mats)el(card,'p',m.text,'age')
  for(const q of g.quests){
   const d=el(card,'details','')
   d.dataset.quest=String(q.id);d.open=expanded.has(String(q.id))
   el(d,'summary',(q.failed?'失敗':q.complete?'待回報':'進行中')+' · '+q.title)
   if(q.objectiveSummary)el(d,'p',q.objectiveSummary)
   for(const o of q.objectives)el(d,'div',(o.done?'✓ ':'◦ ')+o.objectiveText)
   if(q.id===5518&&!q.complete)el(d,'p','巨魔鞣酸可在北區內取得。')
  }
 }
}
$('advImport').onclick=()=>switchTab('character')
$('advFarm').onclick=()=>switchTab('farm')
$('flAdv').onclick=()=>switchTab('adventure')
$('advGoal').onchange=$('advSearch').oninput=renderAdventure
