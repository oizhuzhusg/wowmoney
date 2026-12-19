function findDeals(market,saved,budget,rank){
 const stamp=Math.max(...market.stamps.map(Date.parse))
 const seed=market.seed||{}
 const df=saved.DF||seed.DF||{},au=saved.AU||seed.AU||{}
 const result=[]
 for(const id of new Set([...Object.keys(df),...Object.keys(market.depth)])){
   const item=market.names[id]
   if(!item?.[0]||[2,4].includes(item[1])||/DNT|OMIT|PH\]/i.test(item[0]))continue
   const scan=df[id]
   const newer=scan?.[2]?.length&&scan[0]*1000>stamp
   const levels=newer?scan[2]:market.depth[id]
   if(!levels||levels.length<3)continue
   const [[p,n],[q,r],[z,s]]=levels
   const cost=Math.ceil(p*n)
   if((budget&&cost>budget)||q<1.15*p||z>1.15*q||r+s<n)continue
   const t=newer?scan[0]*1000:stamp
   const day=Math.floor((t/1000-1577808000)/86400)
   const quote=au[id],daily=quote?.[3]||{}
   const lows=[]
   for(let i=day-14;i<day;i++)if(daily[i]>0)lows.push(daily[i])
   lows.sort((a,b)=>a-b)
   const samples=lows.length
   const ref=samples>=3?(lows[Math.floor((samples-1)/2)]+lows[Math.floor(samples/2)])/2:null
   const matched=quote?.[1]===p&&(typeof quote[0]==='number'?Math.floor((quote[0]-1577808000)/86400)===day:quote[0]===new Date(t+28800000).toISOString().slice(0,10))
   const target=Math.floor(Math.min(q-1,ref??Infinity))
   const profit=Math.floor(target*n*95/100)-cost
   if(profit<100||profit>cost*1.2)continue
   const source=newer?(saved.DF?'副本手冊':'副本手冊 · 區域碼 2 待核對'):'暴雪官方'
   result.push({id,p,n,q,levels,cost,profit,roi:profit/cost*100,t,source,samples,ref,target,confirmed:!!(matched&&ref),matched})
 }
 return result.sort((a,b)=>rank==='cost'?a.cost-b.cost:b[rank]-a[rank])
}
function coins(v){
 const n=Math.round(v)
 return [Math.floor(n/10000),Math.floor(n/100)%100,n%100].map((x,i)=>x?x+['金','銀','銅'][i]:'').join('')||'0銅'
}
function titleOf(id){
 const item=market.names[id]
 return item?.[0]?item[0]+(item[2]==='forever'?'':' †'):'尚無繁中名稱'
}
let visible=6
function showDeals(){
 const all=findDeals(market,saved,+$('budget').value,$('rank').value)
 const verified=all.filter(x=>x.confirmed)
 const strict=$('mode').value==='strict'||($('mode').value==='auto'&&verified.length>0)
 const list=strict?verified:all
 $('score').textContent=list.length+' 筆'+(strict?' · 同日比價一致，有歷史參考':' · 含僅依掛單估算')
 const target=$('ideas')
 const expanded=new Set(Array.from(target.querySelectorAll('details[open]'),e=>e.dataset.id))
 target.replaceChildren()
 for(const x of list.slice(0,visible)){
   const card=document.createElement('section')
   const add=(el,tag,txt,cls='')=>{
     const v=document.createElement(tag);v.textContent=txt;v.className=cls;el.append(v);return v
   }
   add(card,'small',x.source+' · '+tw(x.t))
   add(card,'h2',titleOf(x.id))
   const age=Math.floor((Date.now()-x.t)/60000)
   add(card,'div',age>=15?'報價已過 '+age+' 分鐘，先確認掛單':'請先確認首檔仍在','age')
   add(card,'div','預估淨利 · 扣費後','caption')
   add(card,'strong','+'+coins(x.profit)+'  ·  '+x.roi.toFixed(1)+'%','profit')
   const pair=(el,a,b)=>{
     const row=add(el,'div','','pair')
     add(row,'span',a);add(row,'strong',b)
   }
   pair(card,'買入單價 × 數量',coins(x.p)+' × '+x.n)
   pair(card,'所需本金',coins(x.cost))
   pair(card,'轉售參考單價',coins(x.target))
   const more=add(card,'details','')
   more.dataset.id=x.id;more.open=expanded.has(x.id)
   add(more,'summary','查看掛單及歷史價')
   x.levels.slice(0,4).forEach(([p,n],i)=>pair(more,'第 '+(i+1)+' 檔',coins(p)+' × '+n))
   pair(more,'日低中位價',x.ref?coins(x.ref)+' · '+x.samples+' 天':'不足 3 天')
   add(more,'p',x.matched?'Auctionator 同日最低報價一致。':'缺同日相符的 Auctionator 報價。')
   add(more,'button','查看行情  #'+x.id).onclick=()=>{
     $('filter').value=x.id;limit=30;switchTab('compare');draw()
   }
   target.append(card)
 }
 if(!list.length)target.textContent='暫無符合條件的機會。可提高預算或選擇全部價差。'
 $('expand').hidden=list.length<=visible
}
function switchTab(id){
 for(const tab of ['home','compare','upload']){
   $(tab).hidden=tab!==id
   $('go-'+tab).setAttribute('aria-pressed',String(tab===id))
 }
 window.scrollTo(0,0)
}
for(const id of ['home','compare','upload'])$('go-'+id).onclick=()=>switchTab(id)
for(const id of ['rank','budget','mode'])$(id).onchange=()=>{visible=6;showDeals()}
$('expand').onclick=()=>{visible+=6;showDeals()}
