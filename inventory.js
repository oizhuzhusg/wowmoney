// ProfessionsForever v0.13: only retain the account-wide item counts, never the Lua file.
const pfKey='wowmoney.pf.v1'
const pfPlaces={bags:'背包',bank:'銀行',mail:'信箱'}
let pfSnapshot=null,pfTotals=new Map()
function parseInventory(db,stamp){
 const chars=db.ProfessionsForeverDB?.characters
 ensure(chars&&typeof chars==='object',db.ProfessionsForeverCharDB?'這是角色存檔，請改選帳號下的 SavedVariables。':'找不到 ProfessionsForever 帳號庫存。')
 const decoder=new TextDecoder('utf-8',{fatal:true})
 const decode=s=>decoder.decode(Uint8Array.from(s,c=>c.charCodeAt(0)))
 const people=[]
 for(const [key,c] of Object.entries(chars)){
   if(c?.faction!=='Alliance'||(c.realm||key.split('-').pop())!=='PvE')continue
   const person={name:decode(c.name||key),enabled:c.enabled!==false,items:[]}
   for(const place of Object.keys(pfPlaces)){
     const counts=c[place]??{}
     ensure(typeof counts==='object','庫存格式不符')
     for(const [id,n] of Object.entries(counts)){
       ensure(/^[1-9]\d{0,8}$/.test(id)&&Number.isSafeInteger(n)&&n>=0&&n<=1e9,'物品數量格式不符')
       if(n)person.items.push([+id,n,place])
     }
   }
   people.push(person)
 }
 ensure(people.length,'找不到 PvE 聯盟角色。請先登入角色、開銀行和信箱，再 /reload。')
 ensure(people.some(p=>p.items.length),'沒有讀到庫存。若使用 Syndicator，請確認插件是否有獨立記錄背包及銀行。')
 return {people,stamp}
}
function showInventory(){
 const box=$('pfPeople')
 box.replaceChildren()
 pfTotals=new Map()
 $('pfTools').hidden=!pfSnapshot
 if(!pfSnapshot)return
 const {people,stamp}=pfSnapshot
 $('pfStamp').textContent='檔案時間 '+tw(stamp)+' · '+people.length+' 個 PvE 聯盟角色 · 只計勾選角色'
 for(const person of people){
   const label=trackNode(box,'label','')
   const toggle=trackNode(label,'input','')
   toggle.type='checkbox';toggle.checked=person.enabled
   toggle.onchange=()=>{person.enabled=toggle.checked;saveInventory()}
   const sums={bags:0,bank:0,mail:0}
   for(const [id,n,place] of person.items){
     sums[place]+=n
     if(!person.enabled)continue
     const row=pfTotals.get(id)||{qty:0,locations:[]}
     row.qty+=n
     row.locations.push(person.name+' · '+pfPlaces[place]+' × '+n)
     pfTotals.set(id,row)
   }
   label.append(' '+person.name+'　'+Object.keys(sums).map(k=>pfPlaces[k]+' '+sums[k]).join(' / '))
 }
 searchInventory()
}
function searchInventory(){
 const list=$('pfResults'),query=$('pfSearch').value.trim().toLowerCase()
 list.replaceChildren()
 let count=0
 for(const [id,row] of pfTotals){
   const name=titleOf(id)
   if(query&&!name.toLowerCase().includes(query)&&!String(id).includes(query))continue
   if(++count>40)continue
   const d=trackNode(list,'details','')
   trackNode(d,'summary',name+' #'+id+' × '+row.qty)
   for(const line of row.locations)trackNode(d,'div',line)
 }
 $('pfMatches').textContent=count+' 種物品'+(count>40?' · 顯示前 40 種，請輸入名稱縮小範圍':'')
}
function saveInventory(){
 try{
   if(pfSnapshot)localStorage.setItem(pfKey,JSON.stringify(pfSnapshot))
   else localStorage.removeItem(pfKey)
 }catch{$('pfStatus').textContent='瀏覽器無法更新儲存空間，變更只在本頁生效。'}
 showInventory()
 renderSupplies()
 if(!$('research').hidden)renderAnalysis()
}
async function importInventory(file){
 if(!file)return
 const status=$('pfStatus')
 $('pfFile').disabled=$('pfClear').disabled=true
 try{
   ensure(file.size<=48*1024*1024,'檔案超過 48 MB')
   const bytes=new Uint8Array(await file.arrayBuffer())
   const db=lua(bytes[0]===239&&bytes[1]===187&&bytes[2]===191?bytes.subarray(3):bytes)
   const snapshot=parseInventory(db,file.lastModified||Date.now())
   if(pfSnapshot&&snapshot.stamp<pfSnapshot.stamp&&!confirm('這份檔案較舊，仍要取代現有庫存嗎？'))return
   pfSnapshot=snapshot
   $('pfSearch').value=''
   status.textContent='已套用帳號庫存，採購數量已重算。'
   saveInventory()
 }catch(e){status.textContent='匯入失敗，請確認是帳號的 ProfessionsForever.lua。'+e.message}
 finally{$('pfFile').value='';$('pfFile').disabled=$('pfClear').disabled=false}
 return status.textContent
}
$('pfFile').onchange=()=>importInventory($('pfFile').files[0])
$('pfSearch').oninput=()=>{$('pfBrowse').open=true;searchInventory()}
$('pfClear').onclick=()=>{
 pfSnapshot=null
 $('pfStatus').textContent='已清除本機庫存。'
 $('pfResults').replaceChildren()
 saveInventory()
}
$('pfGo').onclick=()=>switchTab('supplies')
try{
 pfSnapshot=JSON.parse(localStorage.getItem(pfKey))
 showInventory()
}catch{pfSnapshot=null;showInventory();$('pfStatus').textContent='未載入本機庫存，請重新匯入。'}
