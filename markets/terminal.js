import {marketMenu,readMarket,marketURL} from './navigation.js?v=paths2'
import {solanaDesk,pulseHeading} from './solana.js?v=token1'
import {positioning} from './positioning.js?v=sol1'
import {radar} from './radar.js?v=paths2'
import {markets,returns,checkLevels} from './metrics.js?v=t1'

async function info(type,params={}){
 const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({type,...params}),signal:AbortSignal.timeout(14000)})
 if(!r.ok)throw Error('Unavailable')
 return r.json()
}
const key='mf.perpLevels.1'
function read(){
 try{
  return JSON.parse(localStorage.getItem(key)||'[]').filter(l=>l&&(!l.hit||Number.isSafeInteger(l.hit)&&Number.isFinite(l.observed))&&typeof l.name==='string'&&/^[a-zA-Z0-9_-]{1,24}$/.test(l.name)&&Number.isFinite(l.target)&&l.target>0&&typeof l.above==='boolean'&&Number.isSafeInteger(l.created)).slice(0,20)
 }catch{return []}
}
const time=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})
const stamp=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const price=n=>'$'+Number(n.toPrecision(8)).toLocaleString('en-US',{maximumFractionDigits:14})
const tone=v=>v>0?'gain':v<0?'loss':''
const funding=v=>(v>0?'+':'')+v.toFixed(5)+'%'
export function terminal({swapButton=()=>"",money,percent,escapeHtml:e,state,assetHref,priceHistory,setFilters,signIn,token}){
 const $=s=>document.querySelector(s),root=$('#research'),body=$('#tool-body')
 let syncRadar,stopWatch
 const nav=$('#tool-nav'),menu=marketMenu(nav)
 const dashboard=positioning(body)
 const desk=solanaDesk({body,state,money,percent,escapeHtml:e,assetHref,priceHistory,swapButton})
 let tab,coin,peer,range
 let rows=[],last=0,loading=false,failed=false,sort='volume',query='',limit=8,version=0,levels=read(),blocked=false
 const get=n=>rows.find(r=>r.name===n)
 const status=()=>failed?'Update failed · '+(last?'last check '+time(last):'retry shortly'):last?'Checked '+time(last):'Connecting…'
 const opts=selected=>rows.map(r=>'<option '+(selected===r.name?'selected':'')+'>'+r.name+'</option>').join('')
 const note=$('#level-notice')
 function badge(){
  $('#level-count').textContent=levels.length||''
  const hits=levels.filter(l=>l.hit).length
  note.innerHTML=hits&&tab!=='alerts'?'<button data-tool="alerts">'+hits+' price alert'+(hits===1?'':'s')+' reached · Review</button>':''
 }
 function save(data){
  try{localStorage.setItem(key,JSON.stringify(data))}catch{note.textContent='Enable local storage to save alerts.';return false}
  levels=data;badge();return true
 }
 // Tool clicks create history entries. Typing edits a single search entry.
 function activate(url){
  const view=readMarket(url)
  if(view.tool==='watchlist'&&!token())return signIn('/markets/?watchlist=1')
  const changed=tab!==view.tool
  tab=view.tool
  blocked=tab==='search'||tab==='watchlist'
  coin=view.coin;peer=view.peer;range=view.range
  menu.close()
  setFilters(view.query,tab==='watchlist')
  if(changed||!blocked)render()
  if(!blocked&&(failed||!last||Date.now()-last>60000))refresh()
 }
 function switchTo(next,name){
  if(next==='watchlist'&&!token())return signIn('/markets/?watchlist=1')
  const symbol=name||(['solana','discover'].includes(tab)?desk.selected():new URL(location.href).searchParams.get('coin')||coin)
  const url=marketURL(location.href,next,symbol)
  const fromMenu=$('#other-tools').contains(document.activeElement)
  menu.close()
  if(fromMenu)$('#more-tools').focus({preventScroll:true})
  if(tab!==next||name&&name!==coin||state.query){
   history.pushState(null,'',url)
   activate(url)
  }
  if(nav.getBoundingClientRect().top<58)window.scrollTo(0,0)
 }
 function search(value){
  const q=value.trim()
  if(!q){
   if(tab==='search'){
    if(history.state?.marketSearch){history.back();return}
    const url=marketURL(location.href,'solana',desk.selected())
    history.replaceState(history.state,'',url)
    activate(url)
   }else setFilters('',tab==='watchlist')
   return
  }
  const url=marketURL(location.href,'search',null,q)
  if(tab==='search')history.replaceState(history.state,'',url)
  else history.pushState({marketSearch:true},'',url)
  activate(url)
 }
 function render(){
  version++
  menu.select(tab)
  body.hidden=blocked
  if(blocked)body.replaceChildren()
  const activeItem=nav.querySelector('[data-tool="'+tab+'"]')
  document.title=(activeItem?.textContent.trim()||'Search')+' · Markets · MAXI Friends'
  root.dataset.view=tab
  const home=$('#markets-home')
  home.classList.toggle('tool-open',!blocked&&!['spot','overview'].includes(tab))
  home.classList.toggle('is-overview',!blocked&&tab==='overview')
  $('#customize').hidden=blocked||tab!=='overview'
  badge()
  if((tab!=='community-watch'||blocked)&&stopWatch){stopWatch();stopWatch=null}
  if(blocked)return
  if(tab==='community-watch'){
   if(!stopWatch){
    const section=document.createElement('section')
    section.id='community-watch'
    section.textContent='Getting Solana activity…'
    body.replaceChildren(section)
    let destroy
    stopWatch=()=>{destroy?.();section.remove()}
    import('./community-watch.js?v=paths2').then(m=>{
     if(section.isConnected)destroy=m.mount(section,{money,escapeHtml:e})
    }).catch(()=>{section.innerHTML='Community Watch unavailable. <a href="">Reload</a>'})
   }
   return
  }
  if(tab==='solana'||tab==='discover'){desk.show(rows,failed,last,tab,coin);return}
  if(tab==='tks'){
   if(!body.querySelector('.tk-directory')){
    body.innerHTML='<section class="tk-directory">Checking TKS markets…</section>'
    const panel=body.firstChild
    import('./tks.js?v=desk8').then(m=>m.directory(panel)).catch(()=>panel.textContent='TKS is unavailable. Try Spot.')
   }
   return
  }
  if(tab==='overview'){body.replaceChildren();return}
  if(tab==='pulse'){dashboard.show(rows,failed);return}
  if(tab==='spot'){
   body.innerHTML='<div id="pulse"></div>'
   pulse()
   return
  }
  body.innerHTML='<section class="terminal"><header>'+pulseHeading+'<button id="reload">'+status()+' · Refresh</button></header><div id="screen"></div></section>'
  const s=$('#screen')
  if(!rows.length){
   s.innerHTML=failed?'<p>Perpetual prices unavailable. Tap retry or return to Spot.</p>':'<p>Checking contracts…</p>'
   if(tab==='alerts')s.innerHTML+='<div id="levels"></div>'
   list();return
  }
  if(!get(coin)){
   if(['compare','alerts'].includes(tab))note.textContent='Requested contract unavailable. Showing '+rows[0].name+'.'
   coin=rows[0].name
  }
  if(!get(peer)||peer===coin){
   peer=rows.find(r=>r.name!==coin)?.name
   if(tab==='compare'&&peer)note.textContent='Benchmark changed to '+peer+'.'
  }
  syncRadar=null
  if(tab==='radar'){syncRadar=radar(s,rows,coin,info)}else if(tab==='perps'){
   s.innerHTML='<h2>Perpetual futures</h2><div id="pressure"></div><div class="scanner"><input aria-label="Filter perpetual contracts" placeholder="Find a ticker" type="search" id="ticker" value="'+e(query)+'"><select id="sortperp" aria-label="Rank contracts">'+[['volume','Most traded'],['oi','Open interest'],['up','Top gainers'],['down','Top losers'],['positive','Highest funding'],['negative','Lowest funding']].map(([id,t])=>'<option value="'+id+'" '+(sort===id?'selected':'')+'>'+t+'</option>').join('')+'</select></div><div id="ranking"></div><details><summary>How to read these numbers</summary><p>Mark is the exchange’s reference price. Open interest estimates the dollar value of outstanding contracts at that mark. Volume counts trading over 24 hours.</p><p>Positive hourly funding means longs pay shorts. Negative means shorts pay longs. Funding does not tell you how many traders are on either side. Changes use the previous day’s reference price. Tap a contract to compare.</p></details>'
   $('#ticker').oninput=ev=>{query=ev.target.value;limit=8;rank()}
   $('#sortperp').onchange=ev=>{sort=ev.target.value;limit=8;rank()}
   rank()
  }else if(tab==='compare'){
   s.innerHTML='<h2>Compare returns</h2><div class="pair"><label>Contract<select id="base">'+opts(coin)+'</select></label><label>Benchmark<select id="peer">'+opts(peer)+'</select></label><div class="period">'+['24H','7D','30D'].map(t=>'<button data-period="'+t+'" aria-pressed="'+(t===range)+'">'+t+'</button>').join('')+'</div></div><div id="graph"></div><div id="metrics"></div><div class="pair-actions"></div>'
   for(const id of ['base','peer'])$('#'+id).onchange=()=>{
    const a=$('#base').value,b=$('#peer').value
    if(a===b){if(id==='base')$('#peer').value=coin;else $('#base').value=peer}
    coin=$('#base').value;peer=$('#peer').value
    graph();metrics()
   }
   graph();metrics()
  }else{
   s.innerHTML='<h2>Price alerts</h2><p>Checks Hyperliquid mark prices about once a minute while this Markets tab is visible. Alerts stay in this browser. No background or push notifications. Moves between checks can be missed.</p><form id="create-level"><label>Contract<select id="contract">'+opts(coin)+'</select></label><label>Mark price (USD)<input id="target" type="number" inputmode="decimal" required step="any" min="0" placeholder="Target price"></label><button>Set alert</button></form><p id="current"></p><output id="level-error" role="status"></output><div id="levels"></div>'
   $('#contract').onchange=ev=>{coin=ev.target.value;history.replaceState(history.state,'',marketURL(location.href,tab,coin));$('#target').value='';current()}
   $('#create-level').onsubmit=ev=>{
    ev.preventDefault()
    const target=$('#target').valueAsNumber,row=get(coin),error=$('#level-error')
    if(!row||failed||Date.now()-last>90000)return error.textContent='Refresh prices first.'
    if(!(target>0)||!Number.isFinite(target)||target===row.price)return error.textContent='Choose a positive target above or below the mark.'
    if(levels.length>=20)return error.textContent='Remove an alert first. Up to 20 per browser.'
    if(levels.some(l=>l.name===coin&&l.target===target&&!l.hit))return error.textContent='Already watching this level.'
    if(save([{name:coin,above:target>row.price,target,created:Date.now()},...levels])){
     error.textContent='';$('#target').value='';list()
    }
   }
   current();list()
  }
 }
 function pulse(){
  if(!$('#pulse'))return
  const r=rows[0]
  $('#pulse').innerHTML=r?'<button data-tool="radar"><b>Radar</b> '+rows.length+' markets · '+(failed?'Delayed':r.name+' leads by volume')+' <strong>Explore</strong></button>':'<button data-tool="perps">Explore perpetual futures <strong>Scan</strong></button>'
 }
 function rank(){
  if(!$('#ranking'))return
  const active=rows.filter(r=>r.funding!==0),positive=active.filter(r=>r.funding>0).length
  $('#pressure').innerHTML='<div><b>'+positive+' positive</b><span>Hourly funding</span><b>'+(active.length-positive)+' negative</b></div><i style="--share:'+(active.length?100*positive/active.length:0)+'%"></i><small>'+rows.length+' markets · '+(rows.length-active.length)+' flat · equal weight</small>'
  const filtered=rows.filter(r=>r.name.toUpperCase().includes(query.trim().toUpperCase().replace(/^\$/,''))&&(!['up','down'].includes(sort)||r.change!==null))
  filtered.sort((a,b)=>({volume:b.volume-a.volume,oi:b.oi-a.oi,up:b.change-a.change,down:a.change-b.change,negative:a.funding-b.funding,positive:b.funding-a.funding})[sort])
  const compact=v=>money(v,true)
  $('#ranking').innerHTML='<div class="perprow labels"><span>Contract<small class="small-vol">Vol · 24h</small></span><span>Mark · 24h</span><span>Volume 24h</span><span>Open interest</span><span>Funding / h</span></div>'+filtered.slice(0,limit).map(r=>'<button class="perprow" data-tool="compare" data-coin="'+r.name+'"><b>'+r.name+'<small class="small-vol">'+compact(r.volume)+'</small></b><span>'+price(r.price)+'<small class="'+tone(r.change)+'">'+percent(r.change)+'</small></span><span>'+compact(r.volume)+'</span><span>'+compact(r.oi)+'</span><span class="'+tone(r.funding)+'">'+funding(r.funding)+'</span></button>').join('')+(filtered.length>limit?'<button id="more-perps">Show more · '+(filtered.length-limit)+' left</button>':!filtered.length?'<p>No matching contracts.</p>':'')
 }
 function list(){
  if(!$('#levels'))return
  $('#levels').innerHTML=levels.map((l,i)=>'<div><span><b>'+e(l.name)+'</b> '+(l.above?'≥':'≤')+' '+price(l.target)+'<small>'+(l.hit?'Reached · '+stamp(l.hit)+' at '+price(l.observed):!get(l.name)||failed?'Paused':'Watching')+'</small></span><button data-remove="'+i+'">Remove</button></div>').join('')||'<p>No saved alerts yet.</p>'
 }
 function current(){
  if($('#current'))$('#current').textContent=coin+' mark · '+(get(coin)?price(get(coin).price):'Unavailable')+' · Targets can be above or below.'
 }
 function metrics(){
  if(!$('#metrics'))return
  $('#metrics').innerHTML=[coin,peer].map(get).filter(Boolean).map(r=>'<div><b>'+r.name+' · '+price(r.price)+'</b><small>'+money(r.oi,true)+' open interest</small><small>'+funding(r.funding)+' funding / h</small></div>').join('')
  const spot=state.assets.find(a=>a.symbol===coin)
  $('.pair-actions').innerHTML='<button data-tool="alerts" data-coin="'+coin+'">Set '+coin+' alert</button>'+(spot?'<a href="'+assetHref(spot)+'">'+coin+' spot & discussion</a>'+swapButton(spot,true):'')
 }
 async function graph(){
  lastChart=Date.now()
  const url=new URL(location.href)
  if(peer){
   url.searchParams.set('coin',coin);url.searchParams.set('vs',peer);url.searchParams.set('range',range)
   history.replaceState(history.state,'',url)
  }
  const id=++version,box=$('#graph'),coins=[coin,peer],end=Date.now()
  const [interval,days]={'24H':['15m',1],'7D':['1h',7],'30D':['4h',30]}[range]
  const period=days*86400000
  box.innerHTML='<p>Aligning closing prices…</p>'
  try{
   if(!peer)throw Error()
   const series=await Promise.all(coins.map(coin=>info('candleSnapshot',{req:{coin,interval,startTime:end-period,endTime:end}})))
   if(id!==version)return
   const points=returns(series,coins,interval,end,period)
   const vals=points.flatMap(p=>p.values),high=Math.max(...vals),low=Math.min(...vals)
   const x=i=>i*600/(points.length-1),y=v=>high===low?100:183-(v-low)*166/(high-low)
   const paths=coins.map((c,j)=>'<polyline stroke="'+(j?'#a44505':'#1745c8')+'" points="'+points.map((p,i)=>x(i)+','+y(p.values[j])).join(' ')+'"/>').join('')
   const delta=points.at(-1).values[0]-points.at(-1).values[1]
   box.innerHTML='<div id="readout"></div><svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label="'+coin+' and '+peer+' percentage returns from the first shared close"><path d="M0 '+y(0)+'H600" stroke="#998f80" stroke-dasharray="4 5"/>'+paths+'<path id="cursor" stroke="#28241e"/></svg><input id="scrub" type="range" aria-label="Inspect comparison at a closing time" min="0" max="'+(points.length-1)+'" value="'+(points.length-1)+'"><p><b>'+coin+' − '+peer+' · '+(delta>0?'+':'')+delta.toFixed(2)+' percentage points</b><br>'+stamp(points[0].t+1)+' – '+stamp(points.at(-1).t+1)+' · '+interval+' closes. Both start at 0%. Drag to inspect.</p><button class="share-chart">Copy comparison link</button>'
   box.querySelector('.share-chart').onclick=async ev=>{
    const b=ev.currentTarget
    try{await navigator.clipboard.writeText(url.href);b.textContent='Link copied'}catch{b.textContent=url.href;b.style.overflowWrap='anywhere'}
   }
   const scrub=$('#scrub')
   function show(i){
    const p=points[i]
    $('#cursor').setAttribute('d','M'+x(i)+' 0V200')
    $('#readout').innerHTML=coins.map((c,j)=>'<b>'+c+' '+percent(p.values[j])+'</b>').join('')+'<small>'+stamp(p.t+1)+'</small>'
    scrub.setAttribute('aria-valuetext',$('#readout').innerText)
   }
   scrub.oninput=()=>show(+scrub.value)
   box.querySelector('svg').onpointermove=ev=>{
    const b=ev.currentTarget.getBoundingClientRect()
    scrub.value=Math.round((ev.clientX-b.left)/b.width*(points.length-1));show(+scrub.value)
   }
   show(points.length-1)
  }catch{
   if(id===version)box.innerHTML='<p>Matching history unavailable for this window. Try another period or contract.</p><button id="retry-chart">Retry chart</button>'
  }
 }
 async function refresh(force=false){
  if(loading||document.hidden||(blocked||tab==='discover'||tab==='overview'||tab==='tks'||tab==='community-watch')&&!levels.length)return
  loading=true
  const at=Date.now()
  try{
   const data=markets(await info('metaAndAssetCtxs')),initial=!rows.length
   rows=data;failed=false;last=at
   const next=checkLevels(levels,rows,last)
   if(next.some((l,i)=>l!==levels[i]))save(next)
   if(initial&&!blocked&&!['discover','solana'].includes(tab))render()
   else if(tab==='solana')desk.show(rows,failed,last,tab,desk.selected())
   else if(tab==='pulse'&&!blocked)dashboard.show(rows,failed)
   else{
    if(tab==='compare'&&$('#graph')&&!blocked&&Date.now()-lastChart>300000&&!$('#graph').contains(document.activeElement))graph()
    if(tab==='radar'&&!blocked)syncRadar?.(rows,force)
    rank();pulse();metrics();current();list()
   }
  }catch{
   failed=true
   if(tab==='solana')desk.show(rows,failed,last,tab,desk.selected())
   else if(!blocked&&(!rows.length||tab==='pulse'))render()
   else{pulse();list()}
  }
  finally{
   loading=false
   if($('#reload'))$('#reload').textContent=status()+' · Refresh'
  }
 }
 root.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  if(b.dataset.tool)switchTo(b.dataset.tool,b.dataset.coin)
  if(b.dataset.period){range=b.dataset.period;render()}
  if(b.id==='retry-chart')graph()
  if(b.id==='reload')refresh(true)
  if(b.id==='more-perps'){limit+=12;rank()}
  if(b.hasAttribute('data-remove')){save(levels.filter((_,i)=>i!==+b.dataset.remove));list()}
 }
 window.addEventListener('storage',ev=>{if(!ev.key||ev.key===key){levels=read();list();badge()}})
 window.addEventListener('popstate',()=>activate(new URL(location.href)))
 window.addEventListener('hashchange',()=>{
  if((location.hash==='#community-watch')!==(tab==='community-watch'))activate(new URL(location.href))
 })
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-last>55000)refresh()})
 let lastChart=0
 activate(new URL(location.href))
 setInterval(refresh,60000)
 return {search,switchTo,update(){
  if(tab==='solana'||tab==='discover')desk.renderTokens()
  else if(tab==='compare')metrics()
 }}
}
