// ForeverLink containerUse.rows: [bag,size,occupied,item,family]. Only family 0 is unrestricted.
// Merchant full.cells: item,stack,price,stock,flags,...extended costs. Never assume a token is free.
function readBrief(read,char,bags,mail){
 const stats=read('stats'),pet=read('pet').lastSeen,legacy=read('legacy')
 const shops=new Map()
 for(const v of Object.values(char?.vendors?.rows||{})){
  if(!v.full?.cells||!v.full.at)continue
  for(const cell of flText(v.full.cells).split(';')){
   const [id,stack,price,stock,flags,...extra]=cell.split(',').map(Number)
   if(!(id>0&&price>0)||flags||extra.length||cell.split(',')[3]==='0')continue
   const unit=price/(stack||1),old=shops.get(id)
   if(!old||old.unit>unit||old.unit===unit&&old.at<v.full.at)
    shops.set(id,{id,unit,at:v.full.at,name:flText(v.name),zone:flText(v.zone),limited:stock>0})
  }
 }
 const milestones=[]
 const challenges=read('legacyChallenges').items||[]
 // Normal profession milestones in ForeverLink data/legacy-challenges.json.
 for(const [name,base] of Object.entries({'鍊金術':62012,'鍛造':62015,'附魔':62018,'工程學':62021,'製皮':62024,'裁縫':62028})){
  const c=challenges.filter(x=>x.id>=base&&x.id<=base+2&&x.completed===false&&x.criteria?.[0]?.need>x.criteria?.[0]?.have).sort((a,b)=>a.id-b.id)[0]
  if(c){
   const {need,have}=c.criteria[0]
   milestones.push({name,need,have})
  }
 }
 const slots=bags.slots?.filter(row=>row[4]===0)
 return {
  milestones,shops:[...shops.values()],free:slots?.length?slots.reduce((n,row)=>n+row[1]-row[2],0):null,
  mail:mail.mails?.filter(m=>Number.isFinite(m.days)).map(({days,items,money,cod})=>({days,items,money,cod})),
  ammo:bags.ammo?.usesAmmo?bags.ammo.count:null,repair:read('repair').copper,
  points:legacy.available,spent:legacy.spent,talents:read('talents').unspent,
  pet:pet&&{level:pet.level,seen:pet.seenAt,points:pet.trainingPoints,damage:pet.damagePercent,
   growl:pet.actionBar?.some(s=>s.spell===14920&&s.autocastEnabled),
   attacks:pet.abilities?.filter(s=>!s.passive).map(s=>s.name+(s.rank?' '+s.rank+'級':''))},
  ilvl:stats.itemLevel?.equipped,crit:stats.rangedCrit,ap:stats.rangedAP?.base!=null?
   stats.rangedAP.base+(stats.rangedAP.pos||0)+(stats.rangedAP.neg||0):null,
  loot:Object.keys(char?.lootLedger?.rows||{}).length,fights:Object.keys(char?.mobfights?.rows||{}).length
 }
}
function renderBrief(){
 const box=$('flBrief'),b=fl?.brief,el=trackNode
 box.replaceChildren();box.hidden=!b
 if(!b)return
 const say=(s,cls='')=>el(box,'p',s,cls)
 el(box,'h2',fl.name+' · 角色提醒')
 if(!fl.stamp)say((fl.matched?'已讀取分身角色檔。':'帳號有此人物，未配對角色檔。')+'只顯示有紀錄的欄位。要補齊任務和庫存，請登入此人物，開啟銀行、信箱與專業後 /reload，再收集並匯入。','age')
 say((fl.stamp?(fl.latest===false?'先前快照 ':'角色快照 ')+tw(fl.stamp*1000)+' · ':'')+feedStatus(market,offline,Date.now()),'caption')
 const now=Date.now(),due=(b.mail||[]).map(m=>({...m,until:fl.times[2]*1000+m.days*86400000}))
   .filter(m=>fl.times[2]&&m.until<=now+3*86400000).sort((a,b)=>a.until-b.until)
 if(due.length)el(box,'b','信箱優先 · 3 天內到期或已過期 '+due.length+' 封（估計）')
 for(const m of due){
   const contents=(m.items||[]).map(([id,n])=>(flStock.get(id)?.name||titleOf(id))+' × '+n)
   if(m.money)contents.push(cash(m.money))
   if(m.cod)contents.push('貨到付款，先核對金額')
   say((m.until<=now?'可能已退回或消失，重開信箱確認':m.cod?'請核對付款要求':'請先領取')+' · '+tw(m.until)+' · '+contents.join('、'))
 }
 const prep=[]
 if(b.free!=null)prep.push('一般背包剩 '+b.free+' 格')
 if(b.ammo!=null)prep.push('彈藥 '+b.ammo)
 if(b.repair!=null)prep.push('修裝 '+cash(b.repair))
 if(b.points!=null)prep.push('傳承可用 '+b.points+' 點')
 if(b.talents)prep.push('天賦剩 '+b.talents+' 點')
 if(prep.length)say(prep.join(' ／ '))
 if(b.milestones?.length){
  const sorted=[...b.milestones].sort((a,b)=>(a.need-a.have)-(b.need-b.have))
  say('帳號專業傳承 · 下一門檻（依挑戰紀錄）　'+sorted.map(x=>x.name+' '+x.have+'/'+x.need+' 差 '+(x.need-x.have)).join(' ／ '))
 }
 if(b.ilvl)say('穿戴物等 '+b.ilvl+(fl.job==='HUNTER'&&b.ap!=null&&Number.isFinite(b.crit)?' · 遠程攻強 '+b.ap+' · 遠程致命 '+b.crit.toFixed(2)+'%':''))
 if(b.pet){
  const p=b.pet
  say('最近記錄的寵物 '+fl.pet+' · '+[p.level&&p.level+' 級',p.damage&&'傷害 '+p.damage+'%',p.points!=null&&'可用訓練點 '+p.points,...p.attacks||[]].filter(Boolean).join(' · '))
  if(p.growl)say('低吼自動施放已開啟。若副本由隊友坦怪，進本前記得關閉。','age')
 }
 const total=status=>fl.records.filter(r=>r.status===status&&Number.isFinite(r.amount)).reduce((s,r)=>s+r.amount,0)
 if(fl.records.length){
  el(box,'b','拍賣收支 · 有金額的紀錄')
  say('售出實收 '+cash(total('sold'))+' ／ 買入 '+cash(total('bought'))+' ／ 流標押金損失 '+cash(total('expired'))+'。未計持有庫存與製作成本。')
 }
 for(const r of fl.listings){
  const q=book[r.item]
  if(!q?.levels?.length||!(r.unitBuyout>0))continue
  const delta=r.unitBuyout-q.levels[0][0]
  say(titleOf(r.item)+' × '+r.quantity+' · 我的掛單每件 '+cash(r.unitBuyout)+' · '+(delta>0?'市場有更低掛價，低 '+cash(delta):delta<0?'低於市場快照 '+cash(-delta):'與最低價相同')+'。請先確認是否仍在售。')
 }
 const mats=new Set()
 for(const recipe of fl.recipes)for(const [id] of recipe.mats||[])mats.add(id)
 for(const recipe of analysis.craft)if(flKnown(recipe.id,recipe.guide))for(const part of recipe.parts)mats.add(+part.id)
 const savings=b.shops.filter(s=>mats.has(s.id)&&book[s.id]?.levels?.[0]?.[0]>s.unit)
  .sort((a,b)=>(book[b.id].levels[0][0]-b.unit)-(book[a.id].levels[0][0]-a.unit))
 if(savings.length){
   el(box,'b','已學配方用料 · 曾遇到更便宜的商人')
   for(const s of savings.slice(0,6))say(titleOf(s.id)+' · '+s.zone+' '+s.name+' 每件約 '+cash(s.unit)+'，比聯盟最低掛價省 '+cash(book[s.id].levels[0][0]-s.unit)+(s.limited?'（限量）':'')+' · '+tw(s.at*1000))
   say('商人價為當時折扣，未計整組購買、交通與補貨，請到店確認。','caption')
 }
 showFlMake(box)
 if(fl.matched)say('角色檔含拾取紀錄 '+b.loot+' 筆、怪物戰鬥紀錄 '+b.fights+' 筆。未據此推算實測時薪。','caption')
}

// Compare one craft with selling the ingredients. Do not treat materials on hand as free.
function flMakeOptions(recipes,stock,quotes){
 const rows=[]
 for(const r of recipes){
  if(!r.mats?.length||!Number.isSafeInteger(r.min)||r.min<1)continue
  const needs=new Map()
  for(const [id,n] of r.mats)needs.set(id,(needs.get(id)||0)+n)
  if(!r.mats.every(([id,n])=>Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(n)&&n>0))continue
  const times=Math.min(...[...needs].map(([id,n])=>Math.floor((stock.get(id)?.qty||0)/n)))
  if(times<1)continue
  const estimate=(id,n)=>{
   const q=quotes[id]
   if(!q||q.risk||q.qty<=1&&!q.ref)return null
   return Math.floor(Math.min(q.p,q.ref??Infinity,q.sales?.average??Infinity)*n*.95)
  }
  const output=estimate(r.id,r.min),parts=[...needs].map(([id,n])=>({id,n,value:estimate(id,n)}))
  const raw=parts.some(p=>p.value==null)?null:parts.reduce((sum,p)=>sum+p.value,0)
  rows.push({r,times,parts,output,raw,gain:output==null||raw==null?null:output-raw})
 }
 return rows.sort((a,b)=>(b.gain??-Infinity)-(a.gain??-Infinity))
}
function showFlMake(box){
 const rows=flMakeOptions(fl.recipes,flStock,book)
 if(!rows.length)return
 const el=trackNode,good=rows.filter(x=>x.gain>0)
 el(box,'h2','手上材料可做 '+rows.length+' 種 · '+good.length+' 種估計比賣原料划算')
 el(box,'p','按角色存檔逐項試算，包含銀行、信箱。每次以最低產量、雙方扣 5% 手續費比較，未計額外產出、押金或銷量。材料共用，次數不可相加。','caption')
 for(const [i,x] of rows.entries()){
  const d=el(box,'details','')
  d.open=i===0&&x.gain>0
  el(d,'summary',x.r.name+' · 最多 '+x.times+' 次 · '+(x.gain==null?'報價不足或風險高':x.gain>0?'每次多 '+cash(x.gain):'製作差額 '+cash(x.gain)))
  el(d,'p',x.r.group+' · 成品 × '+x.r.min+' 估收 '+cash(x.output)+' ／ 原料估收 '+cash(x.raw))
  for(const {id,n} of x.parts){
   const s=flStock.get(id)
   el(d,'div',(s.name||titleOf(id))+' × '+n+'　'+s.locations.join('、'))
  }
 }
}
