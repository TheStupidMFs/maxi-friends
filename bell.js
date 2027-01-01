import {guestWelcome as rooftopWelcome,setupRooftop} from './guest-floor.js?v=return1'
import {clock as floorClock} from './moments/living.js'
import {mission} from './moments/discovery.js'
import {offerShift, markClockedIn} from './opening-shift.js?v=clock1'
import {shiftReceipt,announceShift,streakMilestone} from './shift/receipt.js?v=1'
import {mountPulse} from './moments/floor.js?v=pulse1'
import {calendar} from './seasons/rules.js'
const launchKey='maxi.hide.founding-class'
let dismissed=false
try{dismissed=localStorage.getItem(launchKey)==='1'}catch{}
function launch(){
 if(dismissed)return ''
 const s=calendar(Date.now())
 if(s.n!==1)return ''
 return `<div class="class-launch"><a href="/seasons/"><img src="/seasons/cup.svg" alt="" width="74" height="51">
 <span><small>Season 01 · Day ${s.day} of 90</small>The Founding Class</span><b>View season</b></a>
 <button type="button" data-bell="dismiss" aria-label="Dismiss season announcement">×</button></div>`
}
const {api,esc:e,token,login}=window.MF
const pt=options=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',...options}).format(new Date())
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date())
const $=s=>document.querySelector(s)
const identity=token()
let snapshot
let version=0,focus=null,state,ideas=[],watched=[],quotes,loadedDay=day()
const roles={Builder:['Ideas','/boiler/'],Creator:['Brand tools','/studio/'],Professional:['Work','/work'],'Market watcher':['Watchlist','/markets/?watchlist=1']}
const fmt=(n)=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
const anchor=(url,name)=>'<a href="'+e(url)+'">'+e(name)+' <span><i class="mi mi-next" aria-hidden="true"></i></span></a>'
const marks={
 'Open work':'M3 7h18v13H3zM8 7V4h8v3M3 12h18m-9-1v3',
 'People to meet':'M15 20a6 6 0 0 0-12 0M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8m7 1a4 4 0 0 1 0 7m1 3q4 1 4 5',
 'Coming up':'M4 6h16v15H4zM8 3v5m8-5v5M4 11h16',
 'Boiler Room':'M12 2C11 8 19 9 13 15Q9 13 9 9C-5 26 27 25 19 10L17 7Q17 11 16 11Z',
 Boardroom:'M3 6h7l2 2h9v12H3zM8 12h8M8 16h5',
 Live:'M6 6a9 9 0 0 0 0 12M18 6a9 9 0 0 1 0 12M10 9l5 3-5 3z'
}
function group(name,body){
 const icon=marks[name]||'M3 17L10 10L14 14L21 6M15 6H21V12'
 const symbol='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg>'
 return body?'<div class="bell-group"><small>'+symbol+e(name)+'</small>'+body+'</div>':''
}
function watch(){
 if(!identity)return Promise.resolve([])
 return window.mfStarred||api('/market/watchlist').then(d=>d.items).catch(()=>[])
}
function market(){
 const tracked=watched.filter(x=>!x.chainId).map(x=>x.symbol)
 const rows=(quotes?.assets||[]).filter(a=>a.change24h!=null&&Number.isFinite(Number(a.change24h))&&a.priceUsd>0)
 const sorted=rows.filter(a=>tracked.includes(a.symbol)).sort((a,b)=>Math.abs(b.change24h)-Math.abs(a.change24h))
 const text=(sorted.length?sorted:rows.filter(a=>['BTC','ETH','SOL'].includes(a.symbol))).slice(0,3)
 const when=Date.parse(quotes?.updatedAt)
 const stamp=Number.isFinite(when)?' · '+new Date(when).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' PT':' · timing unavailable'
 return group((sorted.length?'Watchlist':'Markets')+' · 24h'+stamp,text.map(a=>anchor('/markets/?asset='+encodeURIComponent(a.id||a.symbol),a.symbol+'   $'+Number(a.priceUsd).toLocaleString('en-US',{maximumSignificantDigits:6})+'   '+(a.change24h>0?'+':'')+fmt(a.change24h)+'%')).join('')||anchor('/markets/','Check available market data'))
}
function showBrief(host,d){
 const pick=mission(d,focus?.role,watched.length>0)
 const jobs=group('Open work',d.jobs.filter(x=>pick.title!=='Open role · '+x.title).slice(0,2).map(x=>anchor('/work',x.title+(x.project?' · '+x.project:''))).join(''))
 const people=group('People to meet',d.people.filter(x=>pick.url!=='/people/'+x.id).slice(0,2).map(x=>anchor('/people/'+x.id,x.name+' · '+(x.specialty||x.headline||'View profile'))).join(''))
 const events=group('Coming up',d.events.slice(0,2).map(x=>anchor('/calendar',x.title+' · '+x.day+' '+(x.time||'')+' '+(x.zone||''))).join(''))
 const updates=group('Boiler Room',ideas.slice(0,2).map(x=>anchor('/boiler/?id='+x.id,x.title+' · '+x.author)).join('')||anchor('/boiler/','Pitch an idea'))+group('Boardroom',anchor('/boardroom/','Explore projects & people')+anchor('/district/#projects','Review introductions')+anchor('/community/#wrapped','Your week in MAXI Wrapped'))
 const live=group('Live',anchor($('.maxi-live-watch')?.getAttribute('href')||'/live/',$('.maxi-live-watch strong')?.textContent||'Browse broadcasts'))
 const order={Builder:[updates,people,jobs,market(),events,live],Professional:[jobs,people,events,market(),updates,live],Creator:[live,updates,jobs,market(),people,events]}
 const next='<div class="daily-next"><div><small>Daily missions · '+pick.done+' of 3 done</small><strong>'+e(pick.title)+'</strong></div>'+anchor(pick.url,pick.label)+'</div>'
 const highlight=Number(host.closest('.bell')?.querySelector('.bell-face')?.dataset.yesterday)
 const recap=highlight?group('Yesterday on the Floor',anchor('/?post='+highlight,'Open a standout post')):''
 host.innerHTML=next+'<div class="bell-grid">'+(order[focus?.role]||[market(),updates,jobs,people,events,live]).join('')+recap+'</div><div class="bell-end">'+anchor('/studio/?today=1','Today’s content ideas')+anchor('/shift/#progressHQ','Update missions in HQ')+'<button data-bell="close">Shift notes</button></div>'
}
function showClose(host,d,brief){
 const today=d.items.find(x=>x.day===d.day)
 const prev=d.items.filter(x=>x.day!==d.day)
 host.innerHTML=`<form class="bell-close"><small>SHIFT NOTES · PRIVATE</small><h3>${state.streak} day streak · ${state.total} shifts</h3>
 ${brief?.tasks?.length?'<p>Completed today · '+e(brief.tasks.join(', '))+'</p>':''}
 <p>${anchor('/boiler/?saved=1','Review saved ideas')}</p><label>What did you finish? What comes next?<textarea name="note" maxlength="400" rows="3" placeholder="Save a win or a reminder for tomorrow…">${e(today?.body||'')}</textarea></label>
 <button class="bell-button">Save note</button> <output role="status"></output></form>
 ${prev.length?'<details><summary>Previous notes</summary>'+prev.map(n=>'<p>'+e(n.day)+' · '+e(n.body)+'</p>').join('')+'</details>':''}`
 const form=host.querySelector('form')
 form.onsubmit=async ev=>{
  ev.preventDefault()
  const button=form.querySelector('button'),out=form.querySelector('output')
  button.disabled=true
  try{
   const body=form.elements.note.value.trim()
   await api('/ideas/close',{body,day:d.day})
   out.textContent=body?'Saved to your account.':'Note cleared.'
  }catch(err){out.textContent=err.message}
  finally{button.disabled=false}
 }
}
async function loadPanel(el,mode){
 const host=el.querySelector('.bell-panel'),v=++version
 const hide=mode===el.dataset.view
 el.dataset.view=hide?'':mode
 for(const btn of el.querySelectorAll('[data-bell][aria-expanded]'))btn.setAttribute('aria-expanded',String(!hide&&btn.dataset.bell===mode))
 host.hidden=hide
 if(hide){host.replaceChildren();return}
 const wrapper=host.closest('#roof-shift-panel')
 if(wrapper?.hidden){
  wrapper.hidden=false
  el.querySelector('.roof-expand')?.setAttribute('aria-expanded','true')
 }
 host.innerHTML='<p role="status">Opening your '+(mode==='close'?'notes':'briefing')+'…</p>'
 try{
  const [brief,data]=await Promise.all([api('/shift/brief'),mode==='close'?api('/ideas/close'):api('/market/assets').catch(()=>null)])
  if(v!==version||token()!==identity||!el.isConnected)return
  if(brief.day!==day()||state.today!==day()){init(el);return}
  if(mode==='close')showClose(host,data,brief)
  else{quotes=data;showBrief(host,brief)}
 }catch(err){
  if(v!==version)return
  el.dataset.view=''
  host.innerHTML='<p>'+e(err.message)+' <a href="/shift/">Check MAXI HQ</a></p>'
 }
}
// The recorder shows the current Pacific time, independently of attendance.
const pacificTime=()=>pt({hour:'numeric',minute:'2-digit',hour12:true})
function timeDisplay(){
 const time=pacificTime()
 const [digits,period]=time.split(/\s+/)
 return '<b>'+e(digits)+'</b><span>'+e(period)+'<br>PT</span>'
}
function updateTime(){
 if(document.hidden)return
 for(const clock of document.querySelectorAll('.opening-shift .punch-display'))clock.innerHTML=timeDisplay()
 const local=$('.bell .roof-pt')
 if(local)local.textContent=pacificTime()+' PT'
}
function scheduleTime(){
 setTimeout(()=>{updateTime();scheduleTime()},60000-Date.now()%60000)
}
scheduleTime()
document.addEventListener('visibilitychange',updateTime)
function recorder(active){
 return `<div class="punch-art" aria-hidden="true">
 <svg viewBox="0 0 280 216" fill="none" stroke="#101a37" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
 <defs>
 <linearGradient id="pc-case" x2="0" y2="1"><stop stop-color="#ffed85"/><stop offset=".16" stop-color="#ffdb32"/><stop offset="1" stop-color="#ffac0c"/></linearGradient>
 <linearGradient id="pc-glass" x2=".2" y2="1"><stop stop-color="#2c4666"/><stop offset=".5" stop-color="#101e35"/><stop offset="1" stop-color="#1e304d"/></linearGradient>
 <pattern id="pc-vents" width="7" height="13" patternUnits="userSpaceOnUse"><path d="M2 2v8" stroke-width="3"/></pattern>
 <g id="pc-pin"><circle r="4.6" fill="#fff7bc" stroke-width="2"/><path d="M-1.5 1.5l3-3" stroke-width="1.8"/></g>
 </defs>
 <path stroke="#ffdf40" stroke-width="5" d="M38 85l-18-7m28-8L35 54m19 3-1-14"/>
 <path fill="#fff4a9" stroke="none" d="M223 23q1 16 15 18-14 2-15 18-2-16-16-18 14-2 16-18M37 146q1 13 12 14-11 1-12 14-1-13-12-14 11-1 12-14M245 58q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9"/>
 <path d="M47 132q0-20 20-20h160q23 0 23 24v92H47Z" fill="#0c2167" opacity=".65" stroke="none"/>
 <path d="M44 116l9-30q3-11 17-11h135q13 0 19 11l16 26v114H44Z" fill="#d77c0c"/>
 <path d="M45 113l8-27q3-11 17-11h135q13 0 19 11l13 23z" fill="#fff4ac"/>
 <path d="M68 90h132" stroke-width="10"/>
 <g class="punch-paper">
 <path d="M78 90V11h23l6 5h52l6-5h24v79z" fill="#fff9e5"/>
 <path d="M88 45h91M88 55h91M88 65h91M88 75h91M112 45v42m44-42v42" stroke-width="1.3" stroke="#b1baca"/>
 <path d="M146 24v12m4-12v12m3-12v12m6-12v12m6-12v12m3-12v12m5-12v12m4-12v12" stroke-width="1.8"/>
 <image href="/assets/maxi-wordmark.svg" x="87" y="21" width="49" height="17"/>
 ${active?'<g class="punch-stamp" transform="rotate(-12 136 63)" stroke="#c62f20"><rect x="88" y="49" width="91" height="25" rx="3" fill="#fff8e5" stroke-width="2.5"/><text x="133.5" y="66" font-family="Arial,sans-serif" font-weight="900" font-size="12" text-anchor="middle" fill="#c62f20" stroke="none">CLOCKED IN</text></g>':''}
 </g>
 <path d="M69 92h130" stroke-width="6"/>
 <rect x="44" y="99" width="185" height="142" rx="17" fill="url(#pc-case)"/>
 <path d="M51 125v-7q0-12 13-12h144" stroke="#fff9bf" stroke-width="4"/>
 <rect x="64" y="118" width="145" height="65" rx="11" fill="#ee9812" stroke-width="2"/>
 <rect x="67" y="120" width="139" height="58" rx="9" fill="url(#pc-glass)"/>
 <path d="M72 132q0-7 8-7h65l-21 47H73Z" fill="#fff" opacity=".06" stroke="none"/>
 <rect x="109" y="194" width="53" height="11" fill="url(#pc-vents)" stroke="none"/>
 <use href="#pc-pin" x="59" y="198"/><use href="#pc-pin" x="214" y="198"/>
 <circle cx="186" cy="199" r="7.5" fill="${active?'#50ee9f':'#ff624c'}" stroke-width="3"/>
 <circle cx="184" cy="197" r="2" fill="white" stroke="none"/>
 </svg><div class="punch-display">${timeDisplay()}</div></div>`
}
let closeRooftop
function render(el){
 closeRooftop?.()
 const active=!!(state?.active&&state.today===day())
 const name=state?.person?.name?.trim().split(/\s+/)[0]
 const role=focus?.role==='Builder'?['My pitches','/boiler/?mine=1']:roles[focus?.role]
 const streak=Number(state?.streak||0),total=Number(state?.total||0),award=Number(state?.award||0)
 const date=pt({weekday:'short',month:'short',day:'numeric'})
 const milestone=active&&streakMilestone(streak)
 const title=active?streak+'-day streak':name&&name.length<=12?floorClock().greeting+', '+name:'Start your shift'
 const caption=active?total+(total===1?' shift':' shifts')+(award>0?' · +'+award+' MAXI Bucks today':''):streak?'Clock in to keep your '+streak+'-day streak.':'Clock in for your daily brief.'
 const cta=active?'Daily brief':'Clock in'
 const topic=focus?.topic&&focus.topic!=='All'?'?topic='+encodeURIComponent(focus.topic):''
 el.dataset.view=''
 el.classList.remove('bell-rung')
 // Keep the same scene and creator controls before and after sign-in.
 const compact=active&&state?.person?.id
 const bar=compact?`<div class="roof-daily">
 <button type="button" aria-expanded="false" aria-controls="roof-shift-panel" class="roof-expand">
 <span><i></i>Clocked in</span><b>${e(title)}</b></button>
 <a href="/bucks/" class="roof-bucks"><span>MAXI Bucks</span><b>${Number.isFinite(state.balance)?state.balance.toLocaleString():'Marketplace'}</b></a>
 <a href="/calendar" class="roof-calendar"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4M9 15h6m-3-3v6"/></svg>Calendar</a>
 </div>`:''
 const tools=identity?`${bar}<section id="roof-shift-panel" class="roof-member" aria-label="My shift" ${compact?'hidden':''}>
 <div class="bell-face roof-shift ${milestone?'lf-win ':''}${active?'on-shift':''}">
 <div class="punch-meta">${active?'<strong role="status"><i></i> '+(milestone?'Streak milestone':'Clocked in')+'</strong>':'<strong>MAXI time clock</strong>'}<time datetime="${day()}">${e(date)}</time><span class="roof-pt">${e(pacificTime())} PT</span></div>
 <h2>${e(title)}</h2><p>${e(caption)}</p>
 <div class="bell-actions"><button type="button" class="bell-button" data-bell="${active?'brief':'punch'}" ${active?'aria-expanded="false" aria-controls="daily-panel"':''}>${cta}</button>
 ${active?'<button type="button" data-bell="close" aria-controls="daily-panel" aria-expanded="false">Shift notes</button>':'<a href="/shift/#bank">My timecard</a>'}</div></div>
 <div class="bell-panel" id="daily-panel" hidden></div></section>`:''
 el.innerHTML=rooftopWelcome+tools+`
 <div class="floor-tools">
 <details class="floor-extras"><summary><b>Explore<span> the Floor</span></b><span class="floor-hint">Ideas &amp; activity</span></summary>
 ${launch()}
 <div class="bell-line"><a class="boiler-link" href="/boiler/${topic}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ec3826" d="M10 1c1 7-7 8-7 15a9 9 0 0 0 18 0c0-5-3-8-4-9 0 2-1 3-2 4 0-4-1-8-5-10Z"/><path fill="#ffda32" d="M12 11c0 3-4 4-4 8a4 4 0 0 0 8 0c0-3-2-5-4-8Z"/></svg>Boiler Room</a>
 <div class="bell-trail"><a href="/boiler/">Pitch an idea</a></div>
 ${role?'<a class="bell-short" href="'+role[1]+'">'+role[0]+'</a>':''}
 ${identity?'<button title="Personalize the Floor" aria-label="Personalize the Floor" data-bell="prefs"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg></button>':''}</div></details>
 <div class="floor-quick"></div></div>`
 const extras=el.querySelector('.floor-extras')
 const toggle=el.querySelector('.roof-expand')
 if(toggle)toggle.onclick=()=>{
  const panel=el.querySelector('#roof-shift-panel')
  panel.hidden=!panel.hidden
  toggle.setAttribute('aria-expanded',String(!panel.hidden))
 }
 const roof=setupRooftop(el,identity,state?.person?.id)
 let disposeDay,disposeLiving,disposePulse
 closeRooftop=()=>{disposeDay?.();disposeLiving?.();disposePulse?.();roof.dispose()}
 if(compact){
  const panel=el.querySelector('#roof-shift-panel'),today=loadedDay
  const valid=()=>panel?.isConnected&&el.isConnected&&location.pathname==='/'&&identity===token()&&day()===today
  const context={day:today,owner:state.person.id,focus,tracked:watched.length>0,valid}
  import('./moments/my-day.js?v=day1').then(({mountDay})=>{
   if(valid())disposeDay=mountDay(el,context)
  }).catch(()=>{}) // Keep the standard timecard if the enhancement is unavailable.
 }
 const creators=roof.update
 if(!identity&&about&&location.pathname==='/')extras.append(about)
 try{extras.open=sessionStorage.getItem('mf.floor.extras')==='open'}catch{}
 extras.ontoggle=()=>{try{sessionStorage.setItem('mf.floor.extras',extras.open?'open':'closed')}catch{}}
 disposePulse=mountPulse(extras)
 import('./moments/living-floor.js?v=pulse1').then(m=>{
  if(el.isConnected&&extras.isConnected&&token()===identity)disposeLiving=m.living(el,state,creators,{focus,watched})
 }).catch(()=>{})
 trail(el)
}
function trail(el){
 const box=el.querySelector('.bell-trail')
 if(!box||!ideas.length)return
 const x=ideas[0]
 if(box.dataset.stamp===x.id+'-'+x.changed)return
 box.dataset.stamp=x.id+'-'+x.changed
 box.innerHTML='<a href="/boiler/?id='+x.id+'">'+e(x.title)+'</a>'
}
async function refresh(el){
 const activeFocus=focus
 const filter=focus?.topic&&focus.topic!=='All'?'&topic='+encodeURIComponent(focus.topic):''
 try{
  const data=await api('/ideas/list?recent=1'+filter)
  if(!el.isConnected||token()!==identity||el!==$('.bell')||focus!==activeFocus)return
  ideas=data.items
  if(!ideas.length){const box=el.querySelector('.bell-trail');if(box?.dataset.stamp){delete box.dataset.stamp;box.innerHTML='<a href="/boiler/">Pitch an idea</a>'}}
  else trail(el)
 }catch{}
}
let pending
function punch(el){
 if(pending)return pending
 pending=recordPunch(el).finally(()=>{pending=null})
 return pending
}
async function recordPunch(el){
 const btn=el.querySelector('[data-bell=punch]')
 if(!identity||token()!==identity||!btn)throw Error('Refresh the Floor to check your shift.')
 btn.disabled=true;btn.textContent='Clocking in…'
 try{
  const recorded=await api('/clock-in',{})
  if(token()!==identity)throw Error('Sign in again to check your shift.')
  const claim=await api('/shift/claim',{})
  if(!claim.active||claim.today!==day()||identity!==token())throw Error('Check your shift.')
  markClockedIn(claim)
  state=claim;loadedDay=day()
  if(!el.isConnected)return claim
  render(el)
  const receipt=shiftReceipt(recorded,claim,loadedDay)
  if(receipt&&receipt.type!=='saved')el.classList.add('bell-rung')
  announceShift(receipt)
  const chip=$('.sidebar .profile-chip small')
  if(chip)chip.textContent='ON SHIFT'
  return {...claim,receipt}
 }catch(err){
  btn.textContent='Retry clock-in';btn.disabled=false
  const host=el.querySelector('.bell-panel')
  if(host){host.hidden=false;host.innerHTML='<p>'+e(err.message)+' <a href="/shift/">Open HQ</a></p>'}
  throw err
 }
}
async function init(el){
 const v=++version
 ideas=[]
 el.onclick=async ev=>{
  const btn=ev.target.closest('button[data-bell]')
  if(!btn)return
  const action=btn.dataset.bell
  if(action==='dismiss'){
   dismissed=true
   try{localStorage.setItem(launchKey,'1')}catch{}
   el.querySelector('.class-launch')?.remove()
   el.querySelector('.boiler-link')?.focus({preventScroll:true})
   return
  }
  if(token()!==identity)return location.reload()
  if(!identity)return login()
  if(action==='prefs')return document.dispatchEvent(new Event('maxi:preferences'))
  if(action!=='punch')return loadPanel(el,action)
  try{await punch(el);if(el.isConnected)await loadPanel(el,'brief')}catch{}
 }
 if(identity){
  const [shift,pref,list]=await Promise.all([api('/shift/state').catch(()=>null),api('/ideas/focus').catch(()=>null),watch()])
  if(v!==version||token()!==identity||!el.isConnected)return
  if(shift?.person?.id)import('/floor-blocks.js?v=clarity1').then(m=>m.install(el,identity,shift.person.id)).catch(()=>{})
  if(shift?.person?.id)el.dataset.memberKey=String(shift.person.id)+'/'+String(shift.total||0);state=shift;focus=pref?.focus;watched=list||[]
  if(shift?.person?.id===25&&!['open','paused'].includes(shift.emailFloor))import('/member-test/floor.js?v=2').then(m=>m.attach(identity)).catch(()=>{})
  else if(['open','paused'].includes(shift?.emailFloor))import('/email-floor.js?v=member5').then(m=>m.attach(identity,shift.emailFloor)).catch(()=>{})
  document.dispatchEvent(new CustomEvent('maxi:rank',{detail:{focus,watched}}))
 }
 loadedDay=day()
 render(el)
 if(identity&&state&&!pending){
  const today=loadedDay
  offerShift({el,shift:state,today,date:pt({weekday:'short',month:'short',day:'numeric'}),recorder,
   valid:()=>token()===identity&&day()===today&&el.isConnected&&location.pathname==='/',
   punch:()=>punch(el),brief:()=>{if(el.isConnected&&identity===token())loadPanel(el,'brief')}
  })
 }
 await refresh(el)
}
const about=document.getElementById('maxi-intro')
function mount(){
 if(closeRooftop&&!$('.floor-main .roof-home')){closeRooftop();closeRooftop=null}
 const floor=$('.floor-main')
 if(floor&&snapshot)move()
 if(!floor||location.pathname!=='/')$('.opening-shift[open]')?.close()
 if(!floor||floor.querySelector('.bell'))return
 const el=document.createElement('section')
 el.className='bell'
 el.setAttribute('aria-label','Your daily Floor')
 floor.prepend(el)
 init(el)
}
let queued=false
new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;mount()})}}).observe(document.body,{childList:true,subtree:true})
document.addEventListener('maxi:focus',()=>{if($('.bell'))init($('.bell'))})
function tick(event){
 const el=$('.bell')
 if(!el||document.hidden)return
 if(token()!==identity){el.remove();location.reload();return}
 if(day()!==loadedDay){$('.opening-shift[open]')?.close();state=null;el.replaceChildren();init(el)}
 else if(event?.type==='visibilitychange'&&identity&&!state?.active&&!pending&&!$('dialog[open]')&&!el.dataset.view)init(el)
 else refresh(el)
}
window.addEventListener('storage',event=>{
 if(event.key==='maxi.employee.session.v1'&&token()!==identity){$('.opening-shift[open]')?.close();tick()}
 if(event.key==='maxi.opening.'+state?.person?.id&&event.newValue&&!state?.active&&!pending){
  $('.opening-shift[open]')?.close()
  const el=$('.bell')
  if(el&&!document.hidden)init(el)
 }
})
setInterval(tick,120000)
document.addEventListener('visibilitychange',tick)
mount()

// Use the same timestamped snapshot as the ticker. Never promote stale moves.
document.addEventListener('maxi:snapshot',ev=>{snapshot=ev.detail;move()})
function move(){
 const feed=$('.floor-main .feed')
 if(!feed)return
 const old=feed.querySelector('.bell-move')
 const age=Date.now()-Date.parse(snapshot?.updatedAt)
 if(!snapshot||snapshot.stale||!Number.isFinite(age)||age< -60000||age>20*60000){old?.remove();return}
 const major=snapshot.assets.filter(x=>['BTC','ETH','SOL'].includes(x.symbol)&&Number.isFinite(+x.change24h)&&Math.abs(x.change24h)>=3)
 const score=x=>1000*Number(watched.some(a=>!a.chainId&&a.symbol===x.symbol))+Math.abs(x.change24h)
 const asset=major.sort((a,b)=>score(b)-score(a))[0]
 if(!asset){old?.remove();return}
 const {symbol,change24h}=asset
 const key=symbol+snapshot.updatedAt
 if(old?.dataset.key===key)return
 const row=old||document.createElement('div')
 row.className='bell-move'
 row.dataset.key=key
 const stamp=new Date(snapshot.updatedAt).toLocaleTimeString('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'})
 row.innerHTML='<div><small>MARKET MOVE · '+e(stamp)+' PT</small><strong>$'+symbol+' is '+(change24h>0?'up ':'down ')+fmt(Math.abs(change24h))+'% in 24h</strong></div><a href="/markets/?asset='+symbol+'">Chart & discussion</a>'
 if(!old)feed.querySelector('.floor-post')?.after(row)
}
setInterval(move,60000)
