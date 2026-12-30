import {vault} from './vault.js'
import {briefing,sources,select,classify,aiOrder,dailyRecords} from './research.js?v=guide1'
import {guide} from './guide.js?v=2'
import {channelPlan,showTime} from '../live/guide.js?v=2'
const {api,esc:e}=window.MF
const $=id=>document.getElementById(id)
const a=(href,text)=>'<a class="btn light" href="'+e(href)+'">'+e(text)+'</a>'
const button=(id,text)=>'<button class="btn light" id="'+id+'">'+e(text)+'</button>'
const section=(id,tag,title,html)=>'<section class="pane" id="'+id+'"><small>'+e(tag)+'</small><h2>'+e(title)+'</h2>'+html+'</section>'
const target=(url,name,info)=>'<a class="row" href="'+e(url)+'" '+(/^https:/.test(url)?'target="_blank" rel="noopener noreferrer"':'')+'><div><strong>'+e(name)+'</strong><small>'+e(info)+'</small></div><em><i class="mi mi-external" aria-hidden="true"></i></em></a>'
const links=(arr,n=4,empty='No matching data available.')=>arr.slice(0,n).map(r=>target(r.url,r.title,r.meta)).join('')||'<p>'+e(empty)+'</p>'
let off,dispose,rotator,refresh,counter=0
export function clearHQ(){
 off?.();++counter;clearInterval(rotator);clearInterval(refresh)
 dispose?.();dispose=null
}
addEventListener('pagehide',clearHQ)
document.addEventListener('visibilitychange',()=>{if(document.hidden)dispose?.()})
const summary=(d,s)=>'<div class="badges"><b>'+e(d.rank)+'</b><b>'+s.total+' shift'+(s.total===1?'':'s')+'</b><b>'+d.references+' reference'+(d.references===1?'':'s')+'</b><b>'+d.owned.length+' unlock'+(d.owned.length===1?'':'s')+'</b></div>'
export function idCard(d,s){
 return '<section class="pass '+e(s.desk.theme)+'"><div class="rail"><b>MAXI ID</b><small>PRIVATE / '+e(s.person.number||'—')+'</small></div><h2>'+e(s.person.name)+'</h2>'+summary(d,s)+'<p>'+ (d.holderDay?'Verified holder shift':'MAXI Friends')+' · '+s.streak+' day streak</p></section>'
}
const type={head:'Headwear',feet:'Footwear',neck:'Clothing',decor:'Furniture',seat:'Seating',sign:'Signage'}
function art(item){
 const shape={
  head:'<path d="M23 65 16 29 38 45 50 20 62 45 84 29 77 65Z" fill="#ffdc3c"/><path d="M23 72H77"/>',
  feet:'<path d="M19 57 25 33 46 41 51 30 65 47 84 54 88 69H16Z" fill="'+(item.key==='lime'?'#85f462':item.key==='cherry'?'#ff5d44':'#fee868')+'"/><path d="M17 62H86 M58 43 51 49 M64 48 57 54"/>',
  neck:'<path fill="#e44437" d="M24 25H75V49H70V79H50V49H24Z"/><path d="M25 33H73M52 67H69" stroke="white"/>',
  seat:'<rect x="20" y="22" width="60" height="48" rx="12" fill="#ee8559"/><path fill="'+(item.key==='club'?'#ffdd42':'#ef8d80')+'" d="M11 46H26V55H74V46H89V71H11Z"/><path d="M19 71V79M81 71V79"/>',
  sign:'<path d="M24 62V79 M76 62V79"/><rect x="8" y="22" width="84" height="43" rx="6" fill="#20326d"/><text x="50" y="50" text-anchor="middle" fill="#ffd541" font-size="20" font-weight="900" stroke="none">MAXI</text>',
  decor:'<path d="M50 46V75 M31 76H69"/><path d="M23 48 35 23H65L77 48Z" fill="#ffdf77"/>'
 }
 const alt={snow:'<circle cx="50" cy="43" r="30" fill="#a7e4fa"/><path fill="white" d="M24 55 46 30 59 48 65 41 77 57"/><path d="M25 77H75"/>',discs:'<rect x="6" y="27" width="88" height="48" rx="6" fill="#eee"/><circle cx="29" cy="51" r="15"/><circle cx="71" cy="51" r="15"/>',halo:'<ellipse cx="50" cy="46" rx="33" ry="12" stroke-width="8" stroke="#f9ac0d" fill="none"/>',comet:'<path d="M14 25 60 33 74 42 80 60 65 73 48 68Z" fill="#ff8648"/><circle cx="60" cy="54" r="13" fill="#ffda47"/>'}
 return '<svg aria-hidden="true" viewBox="0 0 100 100" stroke="#151b33" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="#162043">'+(alt[item.key]||shape[item.slot])+'</svg>'
}
export function store(d,s){
 const items=d.catalogue.filter(i=>!i.until||i.until>=s.today||d.owned.includes(i.key))
 return '<div class="shopHead"><div><small>Virtual rewards · No cash value</small><h2>MAXI Store</h2><p>Your collection is saved. You can still claim earned rewards.</p></div><div class="inline">'+a('/bucks/','Send & spend Bucks')+a('/seasons/#store','Profile store')+a('#bank','MAXI ID')+'</div></div>'+
 ['Wardrobe','Office & storefront','Mission rewards'].map((t,j)=>'<h3>'+t+'</h3><div class="rack">'+items.filter(i=>!i.cost?j===2:['head','feet','neck'].includes(i.slot)?j===0:j===1).map(i=>{
  const on=d.equipped[i.slot]===i.key,owned=d.owned.includes(i.key),can=owned||s.active&&(i.cost?i.cost<=d.balance:d.rewards.includes(i.key))
  return '<article class="pane">'+art(i)+'<small>'+type[i.slot]+'</small><h3>'+e(i.name)+'</h3><p>'+e(i.info)+(i.until?' · Through '+i.until+' PT':'')+'</p><button class="btn" data-item="'+i.key+'" data-cost="'+i.cost+'" data-action="'+(on?'remove':owned?'equip':'buy')+'" '+(can?'':'disabled')+'>'+ (on?'Remove':owned?'Equip':!s.active?'Clock in first':i.cost?(can?'Buy · ':'')+i.cost+' MB':can?'Claim':'Locked')+'</button></article>'
 }).join('')+'</div>').join('')
}
export function botPanel(active){
 const prompts=active?['Who’s live?','Overnight moves','My watchlist','Top gainers','Find work','Next releases']:['Who’s live?','Meet people','How do I clock in?','Find work']
 return '<section id="bot"><div class="bot-id"><svg viewBox="0 0 86 80" aria-hidden="true"><g stroke="#141d39" stroke-width="3.5" stroke-linejoin="round"><path d="M43 24V10"/><circle cx="43" cy="9" r="6" fill="#ff5f48"/><rect x="3" y="34" width="80" height="22" rx="7" fill="#ff853b"/><rect x="10" y="19" width="66" height="53" rx="15" fill="#ffdb39"/><rect x="17" y="27" width="52" height="31" rx="12" fill="#122254"/><path d="M31 37v8m24-8v8m-17 1q5 7 10 0" stroke="white" stroke-linecap="round" fill="none"/></g></svg><div><h2>MAXI Bot</h2><p>What do you want to do?</p></div></div>'+
 '<div class="bot-tools"><form id="ask"><input id="question" aria-label="Ask MAXI Bot" maxlength="140" required autocomplete="off" placeholder="'+(active?'Try “BTC price” or “Find work”':'Ask MAXI Bot…')+'"><button class="btn">Ask</button></form><div id="examples">'+prompts.map(t=>'<button type="button">'+t+'</button>').join('')+'</div></div><div id="answer" role="status"></div></section>'
}
export function setupBot(active,getSources=()=>null){
 const input=$('question'),answer=$('answer')
 let turn=0
 const show=(message,html='')=>{answer.innerHTML='<p>'+e(message)+'</p>'+html}
 async function ask(){
  const q=input.value.trim(),rev=++turn
  if(!q)return input.focus()
  if(/overnight|since (yesterday|close)|morning brief/i.test(q)){
   if(!active)return show('Clock in for your personal market briefing.',a('/shift/','Go to time clock'))
   show('Comparing prices with the last close…')
   const [view,result]=await Promise.all([import('/seasons/views.js'),api('/seasons/brief')]).catch(()=>[])
   if(rev!==turn||!answer.isConnected)return
   if(!result||result.locked)return show('Briefing unavailable. Check your shift and try again.',a('/shift/','Open HQ'))
   return show('Your market briefing',view.report(result)+a('/seasons/#markets','Market intelligence'))
  }
  const route=guide(q,active)
  if(route?.live){
   show('Checking the channel guide…')
   const result=await api('/stream/channels').catch(()=>null)
   if(rev!==turn||!answer.isConnected)return
   if(!Array.isArray(result?.channels))return show('I couldn’t check the streams just now.',a('/live/','Try Live'))
   const {live,upcoming}=channelPlan(result.channels)
   const picks=live.length?live:upcoming
   show(live.length?live.length+(live.length===1?' creator is live.':' creators are live.'):upcoming.length?'Nobody is live yet. Here’s what’s next.':'Nobody is on air. You can request a creator in the channel guide.',
    picks.slice(0,3).map(c=>target('/live/?channel='+encodeURIComponent(c.uid),c.displayName,live.length?c.title||'Watch live':showTime(c.nextShow))).join('')+a('/live/','Channel guide'))
   return
  }
  if(route){
   const {message,label,url}=route
   show(message,url==='hands'?'<button class="btn" data-gs="handshakes">Open handshakes</button>':url==='clock'?button('findClock',label):a(url,label))
   if(url==='clock')$('findClock').onclick=()=>{
    const punch=$('punch')
    punch?.focus({preventScroll:true})
    punch?.scrollIntoView({block:'center'})
   }
   return
  }
  if(!active)return show('Try “Meet people” or “Who’s live?”. Clock in for watchlist, price and calendar questions.',a('/markets/','Browse Markets'))
  let list=getSources()
  if(!list){
   show('Checking your market sources…')
   list=await getSources(true)
   if(rev!==turn||!answer.isConnected)return
  }
  const kind=classify(q,list),items=select(q,list,kind)
  if(!items.length)return show(kind==='watch'?'No priced watchlist entries yet. Star a coin in Markets to follow it.':'I couldn’t match that to a source. Try “BTC price”, “Latest news” or “Next releases”.',a('/markets/','Open Markets'))
  const lead={watch:'Here’s your watchlist over the last 24 hours.',gainers:'These tracked coins gained the most in 24 hours.',losers:'These tracked coins fell the most in 24 hours.',calendar:'Upcoming releases on the economic calendar',news:'Recent headlines from the market feed',trends:'Trending in the community',sentiment:'Latest market sentiment',quotes:'Prices and changes over the last 24 hours'}
  show(lead[kind],links(items,5))
 }
 input.oninput=()=>{turn++;answer.replaceChildren()}
 $('ask').onsubmit=ev=>{ev.preventDefault();ev.stopPropagation();ask()}
 $('examples').onclick=ev=>{if(ev.target.matches('button')){input.value=ev.target.textContent;ask()}}
 if(location.hash==='#bot')input.focus()
}
export async function fill(data,s,request){
 const current=counter
 const inside=()=>current===counter&&!!$('hq')
 const fetchData=async path=>{try{return await api(path)}catch{return null}}
 const paths={quotes:'/market/assets',news:'/market/headlines',watch:'/market/watchlist',overview:'/market/overview',trends:'/market/trends',calendar:'/shift/hq-calendar'}
 const bundle={},currentQuotes={}
 let list=sources(),index=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
 if(paused)$('pauseWire').textContent='Play'
 const ticker=()=>{
  if(!inside()||document.hidden)return
  const el=$('wire')
  if(el.matches(':hover,:focus-within'))return
  const story=list.news[index%list.news.length]
  el.innerHTML=story?'<a href="'+e(story.url)+'" target="_blank" rel="noopener noreferrer">'+e(story.title)+'</a>':'Headlines unavailable'
 }
 let ready
 const firstLoad=new Promise(resolve=>{ready=resolve})
 setupBot(true,wait=>wait?firstLoad:bundle.ready?list:null)
 $('pauseWire').onclick=()=>{paused=!paused;$('pauseWire').textContent=paused?'Play':'Pause'}
 async function updateMarket(){
  if(!inside()||document.hidden)return
  await Promise.all(Object.entries(paths).map(async([k,p])=>{const fresh=await fetchData(p)||{};bundle[k]=fresh}))
  if(!inside())return
  Object.assign(currentQuotes,{assets:[],updatedAt:null},bundle.quotes)
  list=sources(bundle);bundle.ready=true;ready(list)
  ticker()
  const focus=(list.watch.length?list.watch:list.quotes).map(x=>x.symbol)
  Promise.all([fetchData('/market/radar'),fetchData('/gather/outlook')]).then(([sample,mood])=>{
   if(!inside()||!$('myRadar'))return
   const r=focus.map(sym=>sample?.items?.find(m=>m.coin===sym)).find(Boolean)
   if(!r){$('myRadar').innerHTML=target('/markets/?tool=radar','Explore Market Radar','Position sample unavailable for this list');return}
   const v=mood?.items?.find(m=>m.asset===r.coin)
   const when=new Date(sample.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
   $('myRadar').innerHTML=target('/markets/?tool=radar&coin='+encodeURIComponent(r.coin),(list.watch.length?'Watchlist':'Market')+' · '+r.coin+' · '+Math.round(100*r.long/(r.long+r.short))+'% long by value',
    (sample.stale?'Delayed · ':'')+sample.accounts+' sampled accounts · '+when+(v?' · '+v.rising+'/'+v.total+' Floor votes bullish in 24h':'')+' · View methodology')
  })
  const prices=[...new Set([...list.watch,...list.quotes.filter(r=>['BTC','ETH','SOL'].includes(r.symbol)),...list.quotes])]
  $('pulse').textContent=(bundle.quotes.stale?'Delayed quotes · ':'')+briefing(list)
  $('prices').innerHTML=links(prices,5,'Quotes unavailable.')+target('/markets/?watchlist=1','Open watchlist',bundle.watch.symbols?'Saved majors first':'Sign in or refresh to check saved coins')
  $('mood').innerHTML=links(list.sentiment,1,'Sentiment unavailable.')+links(list.trends,3,'No recent community trends.')
  $('calendar').innerHTML=(bundle.calendar.delayed?'<p>BLS updates delayed.</p>':'')+links(list.calendar,5)+target('https://www.bls.gov/schedule/news_release/current_year.asp','BLS schedule','U.S. Eastern time')+target('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm','Federal Reserve calendar','Meeting dates can change')
  $('stories').innerHTML=links(list.news)
  if(!dispose){
   try{dispose=vault($('vault'),'hq-'+s.person.id,e,currentQuotes)}catch{$('vault').textContent='Local encrypted storage unavailable.'}
  }
  $('digest').innerHTML=links(dailyRecords(list),3,'Check back for updates.')
  const selected=await aiOrder([...list.watch,...list.news.slice(0,8),...list.calendar.slice(0,3)],'Prioritize news relevant to these watchlist symbols and the next economic release. '+list.watch.map(a=>a.symbol).join(' ')).catch(()=>null)
  if(inside()&&selected?.length)$('digest').innerHTML='<small>On-device AI selection</small>'+links(selected,3)
 }
 function activity(){
  if(!inside()||document.hidden)return
  for(const [id,path,render] of [
   ['projects','/district/me',v=>v.projects.filter(p=>p.stage==='active'||p.stage==='pending').slice(0,4).map(p=>target(p.chat?'/inbox/'+p.chat:'/district/#projects',p.title,p.stage+' · '+(p.sender===v.id?p.partner:p.creator))).join('')||'<p>No open projects.</p>'],

   ['mail','/messages',v=>v.items.slice(0,3).map(p=>target('/inbox/'+p.id,p.otherName,p.contextTitle)).join('')||'<p>No recent threads.</p>'],


  ])fetchData(path).then(v=>{if(!inside())return;try{$(id).innerHTML=render(v)}catch{$(id).textContent='Temporarily unavailable.'}})
 }
 const visible=()=>{if(inside()&&!document.hidden&&!dispose){activity();updateMarket()}}
 document.addEventListener('visibilitychange',visible)
 off=()=>document.removeEventListener('visibilitychange',visible)
 activity();updateMarket()
 rotator=setInterval(()=>{if(!paused&&!document.hidden){index++;ticker()}},9000)
 refresh=setInterval(()=>{activity();updateMarket()},180000)
}
export function dashboard(d,s,focus,jobs,people,events){
 const busy='<p>Checking…</p>',slot=id=>'<div id="'+id+'">'+busy+'</div>'
 return '<div id="hq"><section class="hero"><div><small>Clocked in · '+e(s.today)+' · PT</small><h2>Welcome, '+e(s.person.name)+'.</h2><p id="pulse">Building your briefing…</p><div class="inline"><button class="btn" data-gs="handshakes">Handshakes</button>'+a('/live/','Live')+a('/district/','Network')+'</div></div><aside><b>'+s.balance+' <small>MAXI Bucks</small></b><span>+'+s.award+' today · '+s.streak+' day streak</span>'+summary(d,s)+'</aside></section>'+
 '<div class="newsline"><b>WIRE</b><div id="wire">Checking news…</div>'+button('pauseWire','Pause')+'</div>'+
 botPanel(true)+'<nav class="jump">'+[['deskMoney','Money'],['career','Career'],['networkHQ','Network'],['macro','Calendar'],['progressHQ','Progress']].map(([id,k])=>'<button data-jump="'+id+'">'+k+'</button>').join('')+'</nav>'+
 '<div class="grid"><div class="stack">'+
 section('deskMoney','Morning Shift','Daily briefing',slot('digest')+slot('myRadar')+'<p class="fine">Check source timestamps for delayed market data.</p>')+
 section('market','Your money · 24 hours','Market board',slot('prices')+slot('mood')+a('/markets/','All markets'))+
 section('money','Private · This device','Portfolio & goals',slot('vault'))+
 section('macro','Official schedules','Economic calendar',slot('calendar'))+
 section('press','Market wire','Latest headlines',slot('stories'))+'</div><div class="stack">'+
 section('progressHQ','Progress · Self-reported','Personal checklist','<div id="mission-track"><progress value="0" max="3"></progress><b></b></div>'+focus+'<p id="weekly">'+d.week+'/3 complete days this week · Resets Monday PT</p><p class="fine">Check all three for striped shoes. Finish three days for Comet. Claim in the store before the daily or weekly reset.</p>'+a('#store','View rewards')+a('#bank','Timecard'))+
 section('career','Career','Active projects',slot('projects')+a('/district/#projects','Project desk')+'<h3>Skill matches</h3>'+jobs+a('/work','Explore Work')+a('#resume','Edit résumé'))+
 section('networkHQ','Network','People to meet',people+'<h3>Recent conversations</h3>'+slot('mail')+a('/inbox','Open Inbox'))+
 section('upcoming','Community','Upcoming events',events+a('/calendar','Full calendar'))+'</div></div></div>'
}
