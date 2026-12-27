// Only parseScan results may enter the cloud upload queue.
$('downloadCollector').onclick=()=>{
 const url=URL.createObjectURL(new Blob([collectorSource.replace(/\r?\n/g,'\r\n')],{type:'application/octet-stream'}))
 const a=document.createElement('a')
 a.download='Collect-WowMoney.cmd';a.href=url;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function readScans(files){
 const run=++seq,notes=[],obj={},characters=[],inventories=[],scans=[]
 pending={};$('verify').hidden=true;$('confirm').checked=false;ready()
 $('batchStatus').replaceChildren()
 const line=msg=>trackNode($('batchStatus'),'div',msg)
 try{
   ensure(files.length&&files.length<=104&&files.reduce((sum,f)=>sum+f.size,0)<=192*1024*1024,'每批最多 104 份，共 192 MB')
   $('files').disabled=$('erase').disabled=true;watchControls()
   $('status').textContent='正在解析…'
   $('files').value=''
   for(const f of files){
     if(!/\.lua$/i.test(f.name)){line(f.name+' · 略過，勿選資料夾或 .bak 備份。');continue}
     if(/^GearInsight/i.test(f.name)){line(f.name+' · 尚未支援，已略過。');continue}
     if(/^ForeverLink/i.test(f.name))characters.push(f)
     else if(/^ProfessionsForever(?: \(\d+\))?\.lua$/i.test(f.name))inventories.push(f)
     else scans.push(f)
   }
   if(characters.length){
     const outcome=await importForever(characters)
     line('ForeverLink · '+(outcome||'本次未取代'))
   }
   if(inventories.length===1){
     const outcome=await importInventory(inventories[0])
     line('ProfessionsForever · '+(outcome||'本次未取代'))
   }else if(inventories.length)line('庫存未套用，請只選一份 ProfessionsForever.lua。')
   if(!scans.length){
     $('status').textContent=$('batchStatus').textContent.includes('勿選')?'請勿選備份檔。':'本批無行情待上傳。'
     return
   }
   ensure(scans.length<=4&&scans.every(f=>f.size<=48*1024*1024),'最多四份行情檔，每份上限 48 MB')
   for(const f of scans){
     try{
       const bytes=new Uint8Array(await f.arrayBuffer())
       const [name,data,note]=await parseScan(lua(bytes[0]===239&&bytes[1]===187&&bytes[2]===191?bytes.subarray(3):bytes),market)
       if(run!==seq)return
       ensure(!obj[name],'同一市場的同一插件請只選一份檔案')
       notes.push(note+' · '+amount(data)+' 種')
       obj[name]=data
     }catch(e){throw Error(f.name+' · '+e.message+' 本批行情未加入上傳。')}
   }
   pending=obj;$('verify').hidden=false
   $('status').textContent=notes.join(' ｜ ')
 }catch(e){if(run===seq)$('status').textContent=e.message}
 finally{
   if(run===seq){
     $('files').disabled=$('erase').disabled=false
     watchControls();ready()
   }
 }
}
