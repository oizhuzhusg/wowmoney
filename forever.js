// Read only selected fields. SavedVariables strings are byte strings, including the JSON in last.
const flKey='wowmoney.forever.v1'
let fl=null,flStock=new Map(),flOutputs=new Map()
function flText(raw){
 return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw||'',c=>c.charCodeAt(0)))
}
function readForever(dbs){
 const accounts=dbs.filter(d=>d.ForeverLinkDB)
 ensure(accounts.length===1,'請選一份帳號 ForeverLink.lua，可一起選多份角色檔。')
 const db=accounts[0].ForeverLinkDB,last=db.last,owner=last?.player?.owner
 ensure(owner&&last.player.t,'帳號檔缺少角色紀錄，請登入後執行 /flk sync 和 /reload。')
 const read=k=>last[k]?.owner===owner?JSON.parse(flText(last[k].body)):{}
 const player=read('player')
 ensure(player.faction==='Alliance','此快照不是聯盟角色。')
 const chars=new Map()
 for(const data of dbs){
   if(data.ForeverLinkDB)continue
   const c=data.ForeverLinkCharDB,key=c?.lootLedger?.owner||c?.timeLedger?.owner
   ensure(key&&db.characters?.[key],'有無法配對的角色檔，請檢查是否來自同一帳號。')
   ensure(!chars.has(key),'同一角色只能選一份存檔。')
   chars.set(key,c)
 }
 const bags=read('bags'),bank=read('bank'),mail=read('mail'),items=[]
 function collect(rows,place,names,expires){
   for(const [id,n] of rows||[]){
     ensure(Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(n)&&n>0,'庫存格式不符。')
     items.push([id,n,place,names?.[id],expires])
   }
 }
 collect(bags.items,'背包',bags.itemNames)
 collect(bank.items,'銀行',bank.itemNames)
 for(const m of mail.mails||[])if(!m.cod)collect(m.items,'信箱',null,Number.isFinite(m.days)?last.mail.t*1000+m.days*86400000:null)
 const perks=(read('legacy').trees||[]).flatMap(tree=>(tree.nodes||[]).filter(n=>n.rank>0)
   .map(n=>({id:n.id,name:n.name,rank:n.rank,desc:n.desc})))
 // The character tooltip can differ from the rank curve. Do not invent a percentage.
 const rate=Number(perks.find(n=>n.id===110289)?.desc?.match(/(\d+(?:\.\d+)?)\s*[%％]/)?.[1])
 const recipes=[]
 for(const group of Object.values(chars.get(owner)?.recipes||{})){
   for(const r of Object.values(group.recipes||{})){
     if(r.item>0)recipes.push({id:r.item,spell:r.id,name:flText(r.name),group:flText(group.profession),min:r.min,
       mats:Object.values(r.mats||{}).map(m=>[m[1],m[2]])})
   }
 }
 // Account snapshots include the last profession window, even without a character file.
 const page=read('recipes')
 for(const r of page.recipes||[]){
   if(r.item>0&&r.id&&!recipes.some(x=>x.spell===r.id))
    recipes.push({id:r.item,spell:r.id,name:r.name,group:page.profession,min:r.min,mats:r.mats})
 }
 const records=Object.values(db.auctionResults||{}).filter(x=>x.owner===owner).map(({result:r})=>({
   id:r.item,name:flText(r.name),qty:r.quantity,status:r.status,at:r.deliveredAt||r.at,
   amount:r.status==='sold'&&Number.isFinite(r.gross)&&Number.isFinite(r.cut)?r.gross-r.cut:
     r.status==='expired'?r.depositLost:r.status==='bought'?r.pricePaid:null
 }))
 const gear=(read('equip').items||[]).map(([slot,id,v])=>({slot,id,name:v?.displayName||v?.name,level:v?.itemLevel,stats:v?.stats}))
 return {brief:readBrief(read,chars.get(owner),bags,mail),adventure:readAdventure(read,last),name:flText(owner),level:player.level,job:player.class,stamp:last.player.t,money:bags.money??player.money,
   pet:read('pet').lastSeen?.name,skills:read('skills').skills||[],gear,perks,recipes,items,records,
   listings:read('auctions').houses?.faction?.items||[],currencies:read('meta').currencies||[],
   chef:rate>0&&rate<=100?rate:0,matched:chars.has(owner),files:chars.size,
   times:['bags','bank','mail','auctions'].map(k=>last[k]?.owner===owner?last[k].t:null)}
}
function flKnown(id,guide){
 const spells=flOutputs.get(+id)
 return !!spells&&(!guide?.spell||spells.has(+guide.spell))
}
function currentStock(){return fl&&fl.useStock?flStock:pfTotals}
function displayForever(){
 flStock=new Map();flOutputs=new Map()
 const box=$('flProfile'),el=trackNode
 box.replaceChildren()
 $('advRows').replaceChildren()
 $('advInfo').textContent=''
 $('advSearch').value=''
 $('flTools').hidden=$('flClear').hidden=!fl
 $('flOnly').checked=false
 $('flSource').textContent=fl?.useStock?'採購正使用 ForeverLink 單一角色庫存，未合併下方分身庫存。':''
 if(!fl)return
 for(const r of fl.recipes){
   if(!flOutputs.has(r.id))flOutputs.set(r.id,new Set())
   flOutputs.get(r.id).add(r.spell)
 }
 for(const [id,n,place,name,expires] of fl.items){
   if(expires&&expires<=Date.now())continue
   const row=flStock.get(id)||{qty:0,places:{},name}
   row.qty+=n
   row.places[place]=(row.places[place]||0)+n
   flStock.set(id,row)
 }
 for(const row of flStock.values())row.locations=Object.entries(row.places).map(([k,n])=>k+' × '+n)
 $('flStock').checked=!!fl.useStock
 $('flStock').disabled=!fl.items.length
 $('flCraft').disabled=!fl.recipes.length
 el(box,'h2',fl.name+' · '+fl.level+' 級 '+(fl.job==='HUNTER'?'獵人':fl.job))
 el(box,'p',tw(fl.stamp*1000)+'（台北） · 已配對 '+fl.files+' 份角色檔 · 只顯示帳號最新角色')
 el(box,'strong','持有 '+cash(fl.money)+(fl.pet?' · 寵物 '+fl.pet:''),'profit')
 el(box,'p',fl.currencies.map(c=>c.name+' × '+c.quantity).join('　'))
 el(box,'p',fl.skills.map(s=>s.name+' '+s.rank+'/'+s.max).join('　'))
 for(const p of fl.perks)el(box,'div',p.name+' '+p.rank+' 點 · '+(p.desc||''))
 if(fl.chef)el(box,'p','烹飪試算採用角色說明的 '+fl.chef+'% 額外一份機率，僅套用至已學料理。')
 function block(title){
   const d=el(box,'details','')
   el(d,'summary',title)
   return d
 }
 const gear=block('穿戴裝備 · '+fl.gear.length+' 件')
 const labels={agility:'敏捷',strength:'力量',stamina:'耐力',intellect:'智力',armor:'護甲',spirit:'精神'}
 for(const g of fl.gear)el(gear,'p',(g.name||titleOf(g.id))+' · 物等 '+(g.level||'?')+'　'+Object.entries(g.stats||{}).map(([k,v])=>(labels[k]||k)+' '+v).join('、'))
 const known=block('已學紀錄 · '+fl.recipes.length+' 筆')
 if(!fl.recipes.length)el(box,'p',fl.matched?'角色檔尚無配方，請開啟專業視窗後再存檔。':'請同時選取對應角色檔來讀取配方。','age')
 const priced=new Set(Object.values(market.recipes).map(r=>r[1]))
 for(const r of fl.recipes)el(known,'div',r.group+' · '+r.name+(priced.has(r.id)?'':'（無公共成本表）'))
 const stock=block('背包、銀行、信箱 · '+flStock.size+' 種物品')
 el(stock,'small',['背包','銀行','信箱'].map((s,i)=>s+' '+(fl.times[i]?tw(fl.times[i]*1000):'未記錄')).join(' ／ ')+' · 不含貨到付款與估計已到期信件')
 for(const [id,r] of flStock)el(stock,'p',(r.name||market.names[id]?.[0]||'#'+id)+' × '+r.qty+'　'+r.locations.join('、'))
 const listings=block('陣營拍賣掛單 · '+fl.listings.length+' 筆')
 if(fl.times[3])el(listings,'small','最後查看 '+tw(fl.times[3]*1000))
 for(const r of fl.listings)el(listings,'div',(market.names[r.item]?.[0]||'#'+r.item)+' × '+r.quantity+' · 單價 '+cash(r.unitBuyout))
 const sales=fl.records.filter(x=>x.status==='sold')
 const history=block('拍賣紀錄 · 售出 '+sales.length+' 筆 ／ 共 '+fl.records.length+' 筆')
 el(history,'small','售出金額扣除手續費，不含退還押金。紀錄不完整時無法推算成交率。')
 for(const r of fl.records){
   const status=({sold:'售出',expired:'到期',bought:'買入',cancelled:'取消'})[r.status]||'其他'
   el(history,'p',status+' · '+(r.name||titleOf(r.id))+' × '+r.qty+(r.amount!=null?' · '+(r.status==='expired'?'損失 ':'')+cash(r.amount):''))
 }
}
function applyForever(next,message){
 fl=next
 displayForever()
 $('flStatus').textContent=message
 try{
   if(fl)localStorage.setItem(flKey,JSON.stringify(fl))
   else localStorage.removeItem(flKey)
 }catch{$('flStatus').textContent+=' 瀏覽器儲存失敗，本次變更只在本頁生效。'}
 updateAnalysis();renderSupplies();renderBrief()
}
async function importForever(files){
 if(!files.length||$('flFile').disabled)return
 $('flFile').disabled=$('flClear').disabled=true
 try{
   ensure(files.length<=101&&files.reduce((sum,f)=>sum+f.size,0)<=48*1024*1024,'請一次選最多 101 份、合計不超過 48 MB。')
   const dbs=[]
   for(const file of files){
     const b=new Uint8Array(await file.arrayBuffer())
     dbs.push(lua(b[0]===239&&b[1]===187&&b[2]===191?b.subarray(3):b))
   }
   const next=readForever(dbs)
   if(fl&&next.stamp<fl.stamp&&!confirm('角色快照較舊，仍要取代嗎？'))return
   next.useStock=false
   applyForever(next,'已載入 '+files.length+' 份存檔。請確認角色屬於台服 PvE 聯盟，再勾選庫存。')
 }catch(e){$('flStatus').textContent='匯入失敗，請核對存檔。'+e.message}
 finally{$('flFile').value='';$('flFile').disabled=$('flClear').disabled=false}
 return $('flStatus').textContent
}
$('flFile').onchange=()=>importForever([...$('flFile').files])
$('flGo').onclick=()=>switchTab('character')
$('flClear').onclick=()=>applyForever(null,'已清除 ForeverLink 快照。')
$('flStock').onchange=()=>{fl.useStock=$('flStock').checked;applyForever(fl,'已更新庫存來源。')}
$('flCraft').onclick=()=>{$('flOnly').checked=true;goAnalysis('craft')}
$('flOnly').onchange=()=>{resultLimit=12;renderAnalysis()}
try{fl=JSON.parse(localStorage.getItem(flKey));displayForever()}catch{fl=null;displayForever()}
