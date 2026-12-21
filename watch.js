// Keep the selected directory handle in this tab only. Reopen each named file
// because the WoW client can replace SavedVariables during /reload.
const addonFiles=['Auctionator.lua','DungeonsForeverProf.lua']
let watcher=null
function watchStatus(message){
 $('watchStatus').textContent=message
}
function watchControls(){
 const active=!!watcher
 $('watchPick').disabled=active||!key||$('files').disabled&&!active
 $('watchStop').hidden=!active
 $('watchStart').hidden=!watcher?.preview
 $('watchNow').hidden=!watcher?.running
 $('watchNow').disabled=!!watcher?.busy
 if(active){
   $('files').disabled=$('erase').disabled=$('send').disabled=$('confirm').disabled=true
 }
}
function stopWatcher(message){
 if(!watcher)return
 clearInterval(watcher.timer)
 watcher=null
 $('files').disabled=$('erase').disabled=$('confirm').disabled=false
 ready()
 watchControls()
 watchStatus(message)
}
async function readAddon(dir,name){
 const handle=await dir.getFileHandle(name)
 const file=await handle.getFile()
 ensure(file.size>0&&file.size<=48*1024*1024,name+' 大小異常')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const [source,rows,note]=await parseScan(lua(bytes),market)
 ensure(source.endsWith(name===addonFiles[0]?'AU':'DF'),'插件內容與檔名不符')
 return {name,source,rows,note,version:file.lastModified+'-'+file.size}
}
async function pickWatch(){
 if(watcher||!key)return
 const job=watcher={}
 ++seq
 pending={}
 $('files').value=''
 $('verify').hidden=true
 watchControls()
 watchStatus('請選帳號層級的 SavedVariables 資料夾。')
 try{
   job.dir=await window.showDirectoryPicker({mode:'read'})
   if(job!==watcher)return
   ensure(job.dir.name.toLowerCase()==='savedvariables','請選帳號下的 SavedVariables 資料夾。')
   job.files=[]
   const skipped=[]
   for(const name of addonFiles){
     try{job.files.push(await readAddon(job.dir,name))}
     catch(e){skipped.push(name+' 無法使用 · '+e.message)}
     if(job!==watcher)return
   }
   ensure(job.files.length,skipped.join(' ｜ '))
   job.preview=true
   watchStatus([...job.files.map(f=>f.note+' · '+amount(f.rows)+' 種'),...skipped,'只同步以上比對成功的檔案。請確認市場後啟動。'].join(' ｜ '))
   watchControls()
 }catch(e){
   if(job===watcher)stopWatcher(e.name==='AbortError'?'已取消選取':e.message)
 }
}
async function pollWatch(){
 const job=watcher
 if(!job?.running||job.busy)return
 job.busy=true
 watchControls()
 const changes={},updates=[]
 try{
   for(const f of job.files){
     const file=await (await job.dir.getFileHandle(f.name)).getFile()
     if(job!==watcher)return
     const version=file.lastModified+'-'+file.size
     if(version===f.done)continue
     if(version!==f.version){
       // Require unchanged metadata across consecutive checks before parsing.
       f.version=version
       f.rows=null
       continue
     }
     const fresh=f.rows?f:await readAddon(job.dir,f.name)
     if(job!==watcher)return
     if(fresh.version!==version)continue
     ensure(fresh.source===f.source,'市場已變更，請重新選取並確認。')
     ensure(newestScan(fresh.rows)>=newestScan(saved[f.source]),'偵測到較舊的掃描，不覆寫備份。')
     if(JSON.stringify(fresh.rows)!==JSON.stringify(saved[f.source]))changes[f.source]=fresh.rows
     updates.push(f)
   }
   if(job!==watcher)return
   if(amount(changes)){
     let response
     try{response=await api('POST',changes)}
     catch{
       if(job===watcher)watchStatus('傳送失敗，下次檢查會重試。')
       return
     }
     if(job!==watcher)return
     saved=response
     job.last=tw(Date.now())
     draw()
     $('status').textContent='自動同步已更新 · '+Object.keys(changes).map(k=>marketLabel(k.startsWith('N')?'N':'A')+' '+k.slice(-2)).join('、')
   }
   for(const f of updates){f.done=f.version;f.rows=null}
   watchStatus('同步中 · '+job.files.map(f=>f.name).join('、')+' · '+(job.files.some(f=>f.done!==f.version)?'等待寫入完成':'已檢查 '+tw(Date.now()))+(job.last?' · 最近同步 '+job.last:''))
 }catch(e){
   if(job===watcher)stopWatcher('同步已停止 · '+e.message)
 }finally{
   job.busy=false
   if(job===watcher)watchControls()
 }
}
$('watchPick').onclick=pickWatch
$('watchStart').onclick=()=>{
 if(!watcher?.preview)return
 watcher.preview=false
 watcher.running=true
 watcher.timer=setInterval(pollWatch,15000)
 pollWatch()
}
$('watchNow').onclick=pollWatch
$('watchStop').onclick=()=>stopWatcher('已停止讀取。若有已送出的上傳，仍可能完成。')
$('watchActions').hidden=offline||typeof window.showDirectoryPicker!=='function'
if($('watchActions').hidden)watchStatus('此頁面不支援資料夾同步，請使用手動匯入。')
