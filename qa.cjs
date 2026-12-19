const {chromium}=require('playwright'),assert=require('node:assert/strict')
async function test(b,width,offline){
 const p=await b.newPage({viewport:{width,height:900},hasTouch:width<500})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(4000)
 if(offline){
   await p.route('**/export',r=>r.fulfill({body:require('fs').readFileSync('index.html'),contentType:'text/html; charset=utf-8'}))
   await p.context().setOffline(true)
 }
 await p.goto('http://127.0.0.1:3000/'+(offline?'export':''))
 const wait=t=>p.waitForSelector('#status:has-text("'+t+'")')
 await wait('請選擇')
 const file=(name,data)=>({name:name+'.lua',mimeType:'text/plain',buffer:Buffer.from(data)})
 await p.setInputFiles('#files',file('Auctionator','\r\nAUCTIONATOR_CHARACTER_CONFIG = nil\r\n'))
 await wait('角色設定檔')
 assert(await p.isDisabled('#send'))
 assert.match(await p.innerText('#status'),/帳號 → SavedVariables/)
 const t=Math.floor(Date.now()/1000)
 const key='rules:1:forever:4:000:Alliance'
 const df='DungeonsForeverProfDB={prof={auctionFullScans={["'+key+'"]={mk="'+key+'",v=4,c=true,t='+t+',items={[2770]={p=83,d={{75,2},{80,12}}}}}}}}'
 const day=Math.floor((t-1577808000)/86400)
 const au='AUCTIONATOR_PRICE_DATABASE={__dbversion=8,PvE={serialized=true,{["2770"]={m=70,h={['+day+']=70}}}}}'
 await p.setInputFiles('#files',file('DungeonsForeverProf',df.replaceAll('Alliance','Horde')))
 await wait('找不到')
 assert(await p.isDisabled('#send'))
 await p.setInputFiles('#files',[file('Auctionator',au),file('DungeonsForeverProf',df)])
 await wait('Auctionator')
 assert(await p.isDisabled('#send'))
 await p.check('#confirm')
 await p.click('#send')
 await wait(offline?'已套用':'已上傳')
 if(!offline){await p.reload();await wait('已載入')}
 assert.equal(await p.locator('#rows tr').count(),2)
 assert.match(await p.innerText('#rows'),/僅日期/)
 assert.match(await p.innerText('#rows'),/首檔 × 2/)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 p.once('dialog',d=>d.accept())
 await p.click('#erase')
 await wait('已清除')
 await p.reload();await wait('請選擇')
 assert.deepEqual(errors,[])
 console.log('PASS',width,offline)
 await p.close()
}
;(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium'})
try{await Promise.all([test(b,1440,false),test(b,390,false),test(b,390,true)])}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
