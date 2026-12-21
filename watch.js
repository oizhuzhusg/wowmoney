// Keep the selected handles in this tab only. Reopen each named file
// because the WoW client can replace SavedVariables during /reload.
const addonFiles=['Auctionator.lua','DungeonsForeverProf.lua']
let watcher=null
function watchStatus(message){
 $('watchStatus').textContent=message
}
function watchControls(){
 const active=!!watcher
 $('watchFiles').disabled=$('watchPick').disabled=active||!key||$('files').disabled&&!active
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
async function pickWatch(byFile){
 if(watcher||!key)return
 const job=watcher={}
 ++seq
 pending={}
 $('files').value=''
 $('verify').hidden=true
 watchControls()
 watchStatus(byFile?'請選 Auctionator.lua 或 DungeonsForeverProf.lua，可同時選兩個。':'請選帳號層級的 SavedVariables 或 WoWDataCopy 資料夾。')
 try{
   let names=addonFiles
   if(byFile){
     const handles=await window.showOpenFilePicker({multiple:true,types:[{description:'插件存檔',accept:{'text/plain':['.lua']}}]})
     if(job!==watcher)return
     const selected=new Map(handles.map(h=>[h.name,h]))
     names=[...selected.keys()]
     ensure(names.length&&names.length===handles.length&&names.every(n=>addonFiles.includes(n)),'只可選取 Auctionator.lua 和 DungeonsForeverProf.lua，各一份。')
     job.dir={getFileHandle:name=>selected.get(name)}
   }else{
     job.dir=await window.showDirectoryPicker({mode:'read'})
     if(job!==watcher)return
     ensure(['savedvariables','wowdatacopy'].includes(job.dir.name.toLowerCase()),'請選帳號下的 SavedVariables 或 WoWDataCopy 資料夾。')
   }
   job.files=[]
   const skipped=[]
   for(const name of names){
     try{job.files.push(await readAddon(job.dir,name))}
     catch(e){skipped.push(name+' 無法使用 · '+e.message)}
     if(job!==watcher)return
   }
   ensure(job.files.length,skipped.join(' ｜ '))
   job.preview=true
   watchStatus([...job.files.map(f=>f.note+' · '+amount(f.rows)+' 種'),...skipped,'只同步以上比對成功的檔案。請確認市場後啟動。'].join(' ｜ '))
   watchControls()
 }catch(e){
   if(job===watcher)stopWatcher(['AbortError','NotAllowedError','SecurityError'].includes(e.name)
     ?'已取消或瀏覽器禁止存取。'+(byFile?'可將存檔複製到「文件」後手動匯入。':'請改用「選擇檔案同步」或手動匯入。'):e.message)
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
   if(job===watcher)stopWatcher('同步已停止 · '+(e.name==='NotFoundError'?'找不到原存檔，請重新選取。':e.message))
 }finally{
   job.busy=false
   if(job===watcher)watchControls()
 }
}
$('watchPick').onclick=()=>pickWatch(false)
$('watchFiles').onclick=()=>pickWatch(true)
$('watchStart').onclick=()=>{
 if(!watcher?.preview)return
 watcher.preview=false
 watcher.running=true
 watcher.timer=setInterval(pollWatch,15000)
 pollWatch()
}
$('watchNow').onclick=pollWatch
$('watchStop').onclick=()=>stopWatcher('已停止讀取。若有已送出的上傳，仍可能完成。')
$('watchPick').hidden=typeof window.showDirectoryPicker!=='function'
$('watchFiles').hidden=typeof window.showOpenFilePicker!=='function'
$('watchActions').hidden=offline||($('watchPick').hidden&&$('watchFiles').hidden)
if($('watchActions').hidden)watchStatus('此頁面不支援自動同步，請使用手動匯入。')
