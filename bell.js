const {api,esc:e,token,login}=window.MF
const pt=options=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',...options}).format(new Date())
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date())
const $=s=>document.querySelector(s)
const identity=token()
let version=0,focus=null,state,ideas=[],watched=[],quotes,loadedDay=day()
const roles={Builder:['Ideas','/boiler/'],Creator:['Studio','/creator-studio/'],Professional:['Work','/work'],'Market watcher':['Watchlist','/markets/?watchlist=1']}
const fmt=(n)=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
const anchor=(url,name)=>'<a href="'+e(url)+'">'+e(name)+' <span>→</span></a>'
function group(name,body){
 return body?'<div class="bell-group"><small>'+e(name)+'</small>'+body+'</div>':''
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
 const jobs=group('Open work',d.jobs.slice(0,2).map(x=>anchor('/work',x.title+(x.project?' · '+x.project:''))).join(''))
 const people=group('People to meet',d.people.slice(0,2).map(x=>anchor('/people/'+x.id,x.name+' · '+(x.specialty||x.headline||'View profile'))).join(''))
 const events=group('Coming up',d.events.slice(0,2).map(x=>anchor('/calendar',x.title+' · '+x.day+' '+(x.time||'')+' '+(x.zone||''))).join(''))
 const updates=group('Boiler Room',ideas.slice(0,2).map(x=>anchor('/boiler/?id='+x.id,x.title+' · '+x.author)).join('')||anchor('/boiler/','Pitch an idea'))+group('Boardroom',anchor('/boardroom/','Explore projects & people')+anchor('/district/#projects','Review introductions'))
 const live=group('Live',anchor($('.maxi-live-watch')?.getAttribute('href')||'/live/',$('.maxi-live-watch strong')?.textContent||'Browse broadcasts'))
 const order={Builder:[updates,people,jobs,market(),events,live],Professional:[jobs,people,events,market(),updates,live],Creator:[live,updates,jobs,market(),people,events]}
 host.innerHTML='<div class="bell-grid">'+(order[focus?.role]||[market(),updates,jobs,people,events,live]).join('')+'</div><div class="bell-end">'+anchor('/shift/','Full briefing in MAXI HQ')+'<button data-bell="close">Evening Close →</button></div>'
}
function showClose(host,d,brief){
 const today=d.items.find(x=>x.day===d.day)
 const prev=d.items.filter(x=>x.day!==d.day)
 host.innerHTML=`<form class="bell-close"><small>EVENING CLOSE · PRIVATE</small><h3>${state.streak} day streak · ${state.total} shifts</h3>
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
 for(const btn of el.querySelectorAll('[aria-expanded]'))btn.setAttribute('aria-expanded',String(!hide&&btn.dataset.bell===mode))
 host.hidden=hide
 if(hide){host.replaceChildren();return}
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
  host.innerHTML='<p>'+e(err.message)+' <a href="/shift/">Check MAXI HQ →</a></p>'
 }
}
function render(el){
 const active=state?.active&&state.today===day()
 const hour=+pt({hour:'2-digit',hourCycle:'h23'})
 const late=hour>=17
 const name=state?.person?.name?.split(' ')[0]
 const greeting=hour<12?'GM':late?'Good evening':'Good afternoon'
 const role=focus?.role==='Builder'?['My pitches','/boiler/?mine=1']:roles[focus?.role]
 const title=name?greeting+', '+name:identity?'Your daily brief':'Welcome to the Floor'
 const cta=active?'My briefing':identity?'Clock in':'Get started'
 const topic=focus?.topic&&focus.topic!=='All'?'?topic='+encodeURIComponent(focus.topic):''
 el.dataset.view=''
 el.innerHTML=`<div class="bell-face ${late?'after':''}">
 <small>${active?state.streak+' DAY STREAK':late?'EVENING SHIFT':hour<12?'MORNING BELL':'AFTERNOON SHIFT'} &nbsp; / &nbsp; ${e(pt({weekday:'short',month:'short',day:'numeric'}))} PT</small>
 <h2>${e(title)}</h2>
 <div><button class="bell-button" data-bell="${active?'brief':'punch'}" ${active?'aria-expanded="false"':''}>${cta} <span>${active?'↓':'→'}</span></button>
 ${active?'<button data-bell="close" aria-expanded="false">Evening Close</button>':identity?'<a href="/shift/">MAXI HQ →</a>':'<a href="/markets/">Explore Markets →</a>'}</div></div>
 <div class="bell-panel" hidden></div>
 <div class="bell-line"><a class="boiler-link" href="/boiler/${topic}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ec3826" d="M10 1c1 7-7 8-7 15a9 9 0 0 0 18 0c0-5-3-8-4-9 0 2-1 3-2 4 0-4-1-8-5-10Z"/><path fill="#ffda32" d="M12 11c0 3-4 4-4 8a4 4 0 0 0 8 0c0-3-2-5-4-8Z"/></svg>Boiler Room</a>
 <div class="bell-trail"><a href="/boiler/">Pitch an idea →</a></div>
 ${role?'<a class="bell-short" href="'+role[1]+'">'+role[0]+' →</a>':''}
 ${identity?'<button title="Personalize the Floor" aria-label="Personalize the Floor" data-bell="prefs"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg></button>':''}</div>`
 trail(el)
}
function trail(el){
 const box=el.querySelector('.bell-trail')
 if(!box||!ideas.length)return
 const x=ideas[0]
 if(box.dataset.stamp===x.id+'-'+x.changed)return
 box.dataset.stamp=x.id+'-'+x.changed
 box.innerHTML='<a href="/boiler/?id='+x.id+'">'+e(x.title)+' →</a>'
}
async function refresh(el){
 const activeFocus=focus
 const filter=focus?.topic&&focus.topic!=='All'?'&topic='+encodeURIComponent(focus.topic):''
 try{
  const data=await api('/ideas/list?recent=1'+filter)
  if(!el.isConnected||token()!==identity||el!==$('.bell')||focus!==activeFocus)return
  ideas=data.items
  if(!ideas.length){const box=el.querySelector('.bell-trail');if(box?.dataset.stamp){delete box.dataset.stamp;box.innerHTML='<a href="/boiler/">Pitch an idea →</a>'}}
  else trail(el)
 }catch{}
}
async function init(el){
 const v=++version
 ideas=[]
 el.onclick=async ev=>{
  const btn=ev.target.closest('button[data-bell]')
  if(!btn)return
  const action=btn.dataset.bell
  if(token()!==identity)return location.reload()
  if(!identity)return login()
  if(action==='prefs')return document.dispatchEvent(new Event('maxi:preferences'))
  if(action!=='punch')return loadPanel(el,action)
  btn.disabled=true;btn.textContent='Clocking in…'
  try{
   await api('/clock-in',{})
   const claim=await api('/shift/claim',{})
   if(!claim.active||identity!==token())throw Error('Check your shift.')
   state=claim;loadedDay=day()
   render(el)

   el.classList.add('bell-rung')
   await loadPanel(el,'brief')
  }catch(err){
   btn.textContent='Retry clock-in';btn.disabled=false
   const host=el.querySelector('.bell-panel')
   host.hidden=false;host.innerHTML='<p>'+e(err.message)+' <a href="/shift/">Open HQ →</a></p>'
  }
 }
 if(identity){
  const [shift,pref,list]=await Promise.all([api('/shift/state').catch(()=>null),api('/ideas/focus').catch(()=>null),watch()])
  if(v!==version||token()!==identity||!el.isConnected)return
  state=shift;focus=pref?.focus;watched=list||[]
  document.dispatchEvent(new CustomEvent('maxi:rank',{detail:{focus,watched}}))
 }
 loadedDay=day()
 render(el)
 await refresh(el)
}
function mount(){
 const floor=$('.floor-main')
 if(floor&&snapshot)move()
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
function tick(){
 const el=$('.bell')
 if(!el||document.hidden)return
 if(token()!==identity){el.remove();location.reload();return}
 if(day()!==loadedDay){state=null;el.replaceChildren();init(el)}
 else refresh(el)
}
setInterval(tick,120000)
document.addEventListener('visibilitychange',tick)
mount()

// Use the same timestamped snapshot as the ticker. Never promote stale moves.
let snapshot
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
 row.innerHTML='<div><small>MARKET MOVE · '+e(stamp)+' PT</small><strong>$'+symbol+' is '+(change24h>0?'up ':'down ')+fmt(Math.abs(change24h))+'% in 24h</strong></div><a href="/markets/?asset='+symbol+'">Chart & discussion →</a>'
 if(!old)feed.querySelector('.floor-post')?.after(row)
}
setInterval(move,60000)
