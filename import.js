// Data-only subset of SavedVariables. Keep CBOR byte strings intact.
function ensure(ok,msg='無法解析存檔，請確認已完成掃描並執行 /reload'){
 if(!ok)throw Error(msg)
}
function lua(bytes){
 let src='',i=0,count=0
 for(let j=0;j<bytes.length;j+=16384)src+=String.fromCharCode(...bytes.subarray(j,j+16384))
 const re=/\s+|--[^\n]*|[A-Za-z_]\w*|-?\d+(?:\.\d*)?(?:[Ee][+-]?\d+)?|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|[{}[\]=,;]/y
 function next(){
   while(i<src.length){
     re.lastIndex=i
     const s=re.exec(src)?.[0]
     ensure(s&&++count<6000000)
     i=re.lastIndex
     if(!/^\s|^--/.test(s))return s
   }
 }
 function val(s,d=0){
   ensure(s&&d<48)
   if(s==='{'){
     const out=Object.create(null)
     let n=1
     for(let x=next();x!=='}';x=next()){
       let k
       if(x==='['){
         k=val(next(),d+1)
         ensure(['number','string'].includes(typeof k)&&next()===']'&&next()==='=')
         x=next()
       }else if(/^[a-z_]/i.test(x)&&!['true','false','nil'].includes(x)){
         k=x;ensure(next()==='=');x=next()
       }else k=n++
       out[k]=val(x,d+1)
       const sep=next()
       if(sep==='}')break
       ensure(sep===','||sep===';')
     }
     return out
   }
   if(/^["']/.test(s))return s.slice(1,-1).replace(/\\(\d{1,3}|[\s\S])/g,(_,v)=>/^\d/.test(v)?String.fromCharCode(+v):({n:'\n',r:'\r',t:'\t',b:'\b',a:'\x07',f:'\f',v:'\v'}[v]??v))
   if(s==='nil')return null
   if(s==='true'||s==='false')return s==='true'
   ensure(Number.isFinite(+s))
   return +s
 }
 const db=Object.create(null)
 for(let k=next();k;k=next()){
   if(k===';')continue
   ensure(next()==='=')
   const value=val(next())
   if(k==='AUCTIONATOR_CHARACTER_CONFIG')db.characterConfig=true
   if(['ForeverLinkDB','ForeverLinkCharDB','ProfessionsForeverDB','ProfessionsForeverCharDB','DungeonsForeverProfDB','AUCTIONATOR_PRICE_DATABASE'].includes(k))db[k]=value
 }
 return db
}
function cbor(raw){
 let i=0
 function read(d=0){
   ensure(d<48&&i<raw.length)
   const b=raw.charCodeAt(i++),type=b>>5,a=b&31
   ensure(a<=27)
   let n=a
   if(a>=24){
     n=0
     for(let j=0;j<2**(a-24);j++)n=n*256+raw.charCodeAt(i++)
     ensure(Number.isSafeInteger(n))
   }
   if(type===0)return n
   if(type===1)return -1-n
   if(type===7&&a<=22)return a===22?null:a===21
   ensure(n<=raw.length-i)
   if(type===2||type===3)return raw.slice(i,i+=n)
   ensure(type===4||type===5)
   const o=Object.create(null)
   for(let j=1;j<=n;j++){
     const k=type===4?j:read(d+1)
     ensure(['string','number'].includes(typeof k))
     o[k]=read(d+1)
   }
   return o
 }
 const value=read()
 ensure(i===raw.length)
 return value
}
function unpack(x){
 const obj=typeof x==='string'?cbor(x):x
 ensure(obj&&typeof obj==='object')
 if(obj.serialized!==true)return obj
 const out=Object.create(null)
 for(const k of Object.keys(obj))if(/^\d+$/.test(k))Object.assign(out,unpack(obj[k]))
 return out
}
async function parseScan(db,official={}){
 const valid=p=>Number.isFinite(p)&&p>0&&p<1e13
 const time=t=>Number.isSafeInteger(t)&&t>0&&t<=Date.now()/1000+30
 const id=k=>/^[1-9]\d{0,8}$/.test(k)
 const rows={}
 if(db.DungeonsForeverProfDB){
   const twKey='rules:1:forever:4:000:Alliance'
   const altKey='rules:1:forever:2:000:Alliance'
   const prof=db.DungeonsForeverProfDB.prof
   const key=prof?.auctionFullScans?.[twKey]?twKey:prof?.auctionFullScans?.[altKey]?altKey:twKey
   const scan=prof?.auctionFullScans?.[key]??prof?.auctionFullScan
   ensure(scan?.mk===key,'找不到台服永恆 PvE 聯盟資料')
   ensure([3,4].includes(scan.v)&&scan.c===true&&!scan.failure&&scan.expected===scan.received&&time(scan.t),'掃描不完整或時間異常')
   for(const src of [scan.ref,scan.items])for(const [k,item] of Object.entries(src||{})){
     if(!id(k)||!item)continue
     const levels=Object.values(item.d||{}).map(o=>[o?.[1],o?.[2]]).sort((a,b)=>a[0]-b[0])
     if(!levels.every(([p,q],i)=>valid(p)&&Number.isSafeInteger(q)&&q>0&&q<=1e8&&(!i||p>levels[i-1][0])))continue
     const p=levels[0]?.[0]??item.p
     if(valid(p))rows[k]=[scan.t,p,levels]
   }
   ensure(Object.keys(rows).length,'沒有有效掃描報價')
   return identifyMarket('DF',rows,official)
 }
 const a=db.AUCTIONATOR_PRICE_DATABASE
 ensure(a||!db.characterConfig,'這是角色設定檔，沒有拍賣行價格。請選 WTF → Account → 帳號 → SavedVariables → Auctionator.lua，不要進入伺服器或角色資料夾。')
 ensure(a?.__dbversion===8,'請選 Auctionator 第 8 版資料庫或 DungeonsForeverProf.lua')
 const keys=Object.keys(a).filter(k=>/^(PvE|普通)( (Alliance|聯盟|联盟))?$/i.test(new TextDecoder().decode(Uint8Array.from(k,c=>c.charCodeAt(0)))))
 ensure(keys.length===1,'未找到唯一的 PvE 市場，已停止匯入')
 for(const [k,v] of Object.entries(unpack(a[keys[0]]))){
   if(!id(k))continue
   let item
   try{item=unpack(v)}catch{continue}
   if(!valid(item.m))continue
   if(time(item.s))rows[k]=[item.s,item.m,[]]
   else if(item.s==null){
     // Auctionator day zero is local 2020-01-01. Preserve calendar precision.
     const days=Object.keys(item.h||{}).filter(day=>/^\d{1,5}$/.test(day)&&valid(item.h[day]))
     if(!days.length)continue
     const day=days.reduce((max,v)=>Math.max(max,+v),0)
     if(day<=Math.floor((Date.now()/1000-1577808000)/86400))
       rows[k]=[new Date(Date.UTC(2020,0,1+day)).toISOString().slice(0,10),item.m,[]]
   }
   if(rows[k]){
     const daily={}
     const today=Math.floor((Date.now()/1000-1577808000)/86400)
     for(let d=today-30;d<=today;d++){
       const low=item.l?.[d]??item.h?.[d]
       if(valid(low))daily[d]=low
     }
     rows[k].push(daily)
   }
 }
 ensure(Object.keys(rows).length,'找不到帶日期的 Auctionator 最低價')
 return identifyMarket('AU',rows,official)
}

// The faction in the save key belongs to the character, even at Blackwater.
async function identifyMarket(plugin,rows,official){
 const latest=newestScan(rows)
 const day=taipeiDay(latest)
 let old=null
 if(!offline&&Date.now()-latest>86400000){
   ensure(Date.now()-latest<31*86400000,'掃描已超過 30 天，請重新掃描')
   const res=await fetch('./history/'+day,{signal:AbortSignal.timeout(15000)})
   ensure(res.ok,'無法取得當日官方行情，請換近期存檔')
   old=await res.json()
   ensure(old.every(list=>list.length),'這天缺少雙邊官方行情，請改用近期掃描')
 }

 const entries=Object.entries(rows).filter(([,r])=>plugin==='AU'||r[2].length)
 function score(house,index){
   const snapshots=old?.[index]??[Object.fromEntries(Object.entries(house.prices).map(([id,r])=>[id,r[0]])),...house.history.map(h=>h[1])]
   let best={rate:0}
   for(const prices of snapshots){
     let same=0,total=0
     for(const [id,r] of entries){
       if(!prices[id])continue
       total++
       if(Math.abs(r[1]/prices[id]-1)<=.02)same++
     }
     if(total>=50&&same/total>best.rate)best={rate:same/total,same,total}
   }
   return best
 }
 ensure(Object.keys(official.prices).length&&Object.keys(official.neutral.prices).length,'尚未取得雙邊官方行情，暫停匯入')
 const a=score(official,0),n=score(official.neutral,1)
 const neutral=n.rate>a.rate,winner=neutral?n:a
 ensure(winner.rate>=.55&&Math.abs(a.rate-n.rate)>=.2,'市場比對樣本不足或結果不明，已暫停匯入。請使用近期完整掃描。')
 const label=(plugin==='DF'?'副本手冊':'Auctionator')+' → '+(neutral?'黑水':'聯盟')
 return [(neutral?'N':'')+plugin,rows,label+' · '+day+' · '+winner.same+'/'+winner.total+' 筆價格吻合']
}

function newestScan(rows){
 let latest=0
 for(const [time] of Object.values(rows||{})){
   const stamp=typeof time==='string'?Date.parse(time+'T00:00:00+08:00'):time*1000
   latest=Math.max(latest,stamp)
 }
 return latest
}
