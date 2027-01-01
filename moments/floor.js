import {sinceVisit} from './discovery.js'
import {pacific} from '../community/rules.js'
import {clockGoal,crossing} from './community-goals.js?v=pulse1'
import {modal} from './dialog.js'
const {api,esc:e,token}=window.MF
let checkedLive=false,lastVisit=0,host,live=[],feed,previous,paused=false,i=0,timer,last=0,loading=false,session
let beacon,daily,peak,received=0,revision=0,celebration
// Public market headlines are separate from signed project announcements.
// Prioritize this device's favorites without sending its watchlist to the server.
function marketItems(){
 let stars=[]
 try{
  const raw=JSON.parse(localStorage.getItem('maxi.watch.stars.v1'))
  if(Array.isArray(raw))stars=raw
 }catch{}
 const picked=new Set(),list=[]
 const events=[...(feed.watch||[])].sort((a,b)=>Number(stars.includes(b.mint))-Number(stars.includes(a.mint)))
 for(const x of events){
  if(picked.has(x.mint)||!x.at||Date.now()-x.at>3600000||!Number.isFinite(x.usd))continue
  const money='$'+Math.round(x.usd).toLocaleString('en-US')
  const action={buy:money+' buy',sell:money+' sell',liquidity:'Pool liquidity '+(x.change>0?'+':'')+Number(x.change).toFixed(1)+'%',volume:'5m volume '+Number(x.change).toFixed(1)+'×'}[x.kind]
  if(!action)continue
  const symbol='$'+x.symbol+' · '+x.mint.slice(0,4)+'…'+x.mint.slice(-4)
  picked.add(x.mint)
  list.push([(stars.includes(x.mint)?'Starred · ':'')+symbol+' · '+action,'/markets/?watch='+encodeURIComponent(x.mint)+'#community-watch','watch'+x.id,x.at])
  if(list.length===2)break
 }
 return list
}
const items=()=>{
 const rows=live.map(c=>[c.displayName+' is live','/live/?channel='+encodeURIComponent(c.uid),'live'+c.uid])
 if(!feed)return rows
 rows.push(...marketItems())
 for(const x of feed.events){
  const [copy,url]={
   launch:['launched '+x.label,'/boiler/?id='+x.item],
   pitch:['pitched '+x.label,'/boiler/?id='+x.item],
   call:['made a '+x.label+' call','/community/#calls?call='+x.item],
   award:['won the bounty for '+x.label,'/seasons/#tasks'],
   friend:['connected with you','/people/'+x.id]
  }[x.kind]||[]
  if(url)rows.push([x.name+' '+copy,url,x.kind+x.item+'-'+x.stamp,x.stamp])
 }
 rows.push([feed.shifts+' clock-in'+(feed.shifts===1?'':'s')+' today','/shift/','shifts'],[feed.connections+' new handshake'+(feed.connections===1?'':'s')+' in 24h','/district/','shakes'])
 return rows
}
const avatar=x=>`<a href="/people/${x.id}" title="${e(x.name)}" aria-label="${e(x.name)} online">${x.avatar?`<img alt="" src="https://maxi-friends-beta.foolyonsol.workers.dev/profile/avatar/public?employeeId=${x.id}">`:e(Array.from(x.name||'M')[0])}</a>`
function rotate(){
 if(!host?.isConnected||document.hidden||host.querySelector('.mx-headline').hasAttribute('href')&&host.matches(':focus-within,:hover')||token()!==session)return
 const rows=items()
 if(!rows.length)return
 const [label,url]=rows[i++%rows.length]
 const link=host.querySelector('.mx-headline')
 link.textContent=label;link.href=url;link.title=label
 link.classList.toggle('mx-slide',!link.classList.contains('mx-slide'))
}

function finishMoment(){
 clearTimeout(celebration)
 beacon?.classList.remove('goal-hit')
 daily?.classList.remove('goal-hit')
}
function summary(count=0){
 if(!beacon||!feed)return
 const {count:n,next}=feed.goal
 beacon.hidden=false
 beacon.querySelector('.goal-copy').textContent=n+' / '+next+' clock-ins'
 beacon.style.setProperty('--filled',(100*n/next)+'%')
 beacon.classList.toggle('goal-news',count>0)
 beacon.classList.toggle('goal-wide',next>=1000)
 const label='MAXI Pulse, '+n+' of '+next+' clock-ins today'+(count?', '+count+' new in Pulse':'')
 beacon.setAttribute('aria-label',label)
 beacon.title=label
}
function markGoal(current,continuous){
 const hit=continuous?crossing(peak,current):0
 if(!peak||peak.day!==current.day||current.count<peak.reached)finishMoment()
 if(!peak||peak.day!==current.day||current.count>peak.count)peak=current
 if(!hit||document.hidden||paused||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 try{if(localStorage.getItem('mf.roof.paused')==='1')return}catch{}
 finishMoment()
 beacon.querySelector('.goal-note').textContent=hit+' reached!'
 beacon.classList.add('goal-hit')
 daily?.classList.add('goal-hit')
 celebration=setTimeout(finishMoment,3200)
}
export function presence(){
 return session===token()&&feed&&host?.isConnected&&!host.hidden?{friends:feed.friends,shifts:feed.shifts}:{friends:[]}
}
function draw(firstLive=false){
 if(!host?.isConnected||!feed||session!==token())return
 host.hidden=false
 summary(sinceVisit(items(),feed.viewer,lastVisit,feed.now).length)
 if(daily?.open)renderDaily(daily)
 document.dispatchEvent(new CustomEvent('maxi:floor-presence',{detail:{friends:feed.friends,shifts:feed.shifts}}))
 const faces=host.querySelector('.mx-faces')
 const visible=feed.friends.slice(0,3).map(avatar).join('')
 if(faces.lastCopy!==visible)faces.innerHTML=faces.lastCopy=visible
 const ids=items().map(x=>x[2])
 const breaking=!firstLive&&previous&&items().find(x=>!previous.has(x[2])&&/^(launch|live|award)/.test(x[2]))
 previous=new Set(ids)
 if(breaking){
  i=ids.indexOf(breaking[2])
  document.dispatchEvent(new CustomEvent('maxi:moment',{detail:{kind:'Breaking',text:breaking[0]}}))
 }
 const current=host.querySelector('.mx-headline')
 const match=items().find(row=>row[1]===current.getAttribute('href'))
 if(!match)current.removeAttribute('href')
 else current.textContent=current.title=match[0]
 if(!match||(!paused&&breaking))rotate()
}

// Keep the open dialog in sync without rebuilding stable controls on a poll.
function renderDaily(d){
 const {count,next,reached,day}=feed.goal
 const goal=d.querySelector('.pulse-goal')
 goal.querySelector('time').textContent=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})+' · PT'
 goal.querySelector('strong').textContent=count+' clock-in'+(count===1?'':'s')
 goal.querySelector('.goal-step').textContent=count===reached&&reached
  ? 'Goal reached! Next up, '+next
  : (next-count)+' more to reach '+next
 goal.style.setProperty('--filled',(100*count/next)+'%')
 d.querySelector('.pulse-links strong').textContent=feed.connections+' handshake'+(feed.connections===1?'':'s')
 const update=(slot,html)=>{
  const target=d.querySelector(slot)
  if(target.lastCopy===html)return
  const focused=target.contains(document.activeElement)?document.activeElement:null
  const expanded=target.querySelector('details')?.open
  target.innerHTML=target.lastCopy=html
  target.hidden=!html
  if(expanded&&target.querySelector('details'))target.querySelector('details').open=true
  if(focused){
   const same=[...target.querySelectorAll('a,summary')].find(x=>x.tagName===focused.tagName&&x.href===focused.href)
   const replacement=same||d.querySelector('header button')
   replacement.focus({preventScroll:true})
  }
 }
 const group=(entries,render,label)=>{
  const rest=entries.slice(4)
  return entries.slice(0,4).map(render).join('')+(rest.length?'<details><summary>'+rest.length+' more '+(rest.length===1?label:label+'s')+'</summary>'+rest.map(render).join('')+'</details>':'')
 }
 const friends=group(feed.friends,x=>`<div class="mx-faces">${avatar(x)}<b>${e(x.name)}</b></div>`,'friend')
 const rows=items()
 const missed=sinceVisit(rows,feed.viewer,lastVisit,feed.now)
 const catchup=feed.viewer&&lastVisit&&missed.length?'<b>'+missed.length+' new '+(missed.length===1?'headline':'headlines')+' since your last visit</b>':''
 const line=([label,url,key,time])=>`<a class="mx-line" href="${e(url)}"><span>${e(label)}</span><small>${time?new Date(time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Open'}</small></a>`
 const headlines=rows.filter(row=>row[3]!=null).sort((a,b)=>b[3]-a[3])

 update('.pulse-live',live.length?'<b class="mx-onair">Live now</b>'+rows.slice(0,live.length).map(line).join(''):'')
 update('.pulse-news',headlines.length?(catchup||'<b>In the last 24 hours</b>')+group(headlines,line,'update'):'')
 update('.mx-online',feed.viewer?`<div><b>Friends online</b><a href="/seasons/#social">Privacy</a></div>${friends||'<small>No friends are sharing their status right now.</small>'}`:'')
 d.querySelector('.pulse-source').hidden=!feed.watch?.length
}
function open(){
 if(!feed||session!==token()||daily?.open)return
 if(Date.now()-received>120000){clearPulse();refresh();return}
 const d=daily=modal('MAXI Pulse')
 d.addEventListener('close',()=>{if(daily===d)daily=null},{once:true})
 d.classList.add('mx-daily')
 d.querySelector('section').innerHTML=`
 <div class="pulse-goal">
  <div><b>Floor goal</b><time></time></div>
  <strong></strong>
  <span class="goal-step"></span>
  <div class="goal-fill" aria-hidden="true"></div>
 </div>
 <div class="pulse-links"><a href="/shift/">${feed.viewer?'My timecard':'Clock in'}<small>Daily check-in</small></a><a href="/district/"><strong></strong><small>Last 24 hours</small></a></div>
 <div class="pulse-live"></div>
 <div class="pulse-news"></div>
 <div class="mx-online"></div>
 <div><a class="mx-line" href="/markets/#community-watch"><span>Community Watch</span><small>Solana alerts</small></a>
 <small class="pulse-source">Sampled pool activity · DEX Screener · <a href="https://www.coingecko.com/en/api" rel="noopener noreferrer" target="_blank">Powered by CoinGecko</a></small></div>
 <div class="mx-actions">${feed.viewer?'<a href="/community/#wrapped">MAXI Wrapped</a><a href="/shift/">Daily brief</a>':'<a href="/seasons/">View Seasons</a><a href="/live/">Browse Live</a>'}</div>
 <div class="mx-options"><button data-sound></button><button data-pause></button></div>`
 renderDaily(d)
 const sound=d.querySelector('[data-sound]'),stop=d.querySelector('[data-pause]')
 function sync(){
  let on=false
  try{on=localStorage.getItem('mf.clockSound')==='yes'}catch{sound.hidden=true}
  sound.textContent=on?'Sound on':'Sound off'
  sound.setAttribute('aria-pressed',on)
  stop.textContent=paused?'Resume ticker':'Pause ticker'
 }
 sound.onclick=()=>{try{localStorage.setItem('mf.clockSound',localStorage.getItem('mf.clockSound')==='yes'?'no':'yes');sync()}catch{sound.hidden=true}}
 if(feed.viewer){lastVisit=feed.now;summary()}
 stop.onclick=()=>{toggle();sync()}
 sync()
}
function toggle(){
 paused=!paused
 if(paused)finishMoment()
 try{sessionStorage.setItem('mx.pause',paused?'1':'0')}catch{}

 host.querySelector('[data-tick]').setAttribute('aria-label',paused?'Resume ticker':'Pause ticker')
}

function clearPulse(){
 finishMoment()
 daily?.close()
 feed=previous=peak=null
 lastVisit=received=0
 if(beacon)beacon.hidden=true
 if(host){
  host.hidden=true
  const faces=host.querySelector('.mx-faces')
  faces.replaceChildren()
  faces.lastCopy=''
  const link=host.querySelector('.mx-headline')
  link.removeAttribute('href')
  link.textContent=link.title=''
 }
 document.dispatchEvent(new CustomEvent('maxi:floor-presence',{detail:{friends:[]}}))
}
function reset(){
 revision++
 loading=false
 session=token()
 last=0
 clearPulse()
}
async function refresh(){
 if(!host?.isConnected)return
 if(session!==token())reset()
 if(document.hidden){finishMoment();return}
 if(feed&&Date.now()-received>120000)clearPulse()
 if(loading||Date.now()-last<45000)return
 const request=revision,valid=()=>request===revision&&session===token()&&host?.isConnected
 loading=true;last=Date.now()
 try{
  const data=await api('/seasons/pulse')
  if(!valid()){if(request===revision)last=0;return}
  const goal=clockGoal(data.shifts)
  if(!goal||!Number.isSafeInteger(data.now)||pacific(data.now)!==data.s?.today||
     !Number.isSafeInteger(data.viewer)||data.viewer<0||(!session&&data.viewer)||
     !Number.isSafeInteger(data.connections)||data.connections<0||
     !Array.isArray(data.events)||!Array.isArray(data.friends)){
   clearPulse()
   return
  }
  if(feed&&data.now<feed.now)return
  if(feed&&feed.viewer!==data.viewer)clearPulse()
  if(data.viewer)try{
   const key='mx.visit.'+data.viewer
   if(!feed)lastVisit=Number(localStorage.getItem(key)||0)
   localStorage.setItem(key,String(data.now))
  }catch{}
  data.goal={...goal,day:data.s.today}
  const continuous=!!feed&&Date.now()-received<=120000
  received=Date.now()
  feed=data;draw()
  markGoal(data.goal,continuous)
  api('/watch/feed?brief=1').then(d=>{
   if(!valid()||feed!==data||!Array.isArray(d.events))return
   data.watch=d.events
   if(d.events.length)draw()
  }).catch(()=>{})
 }catch{if(valid())clearPulse()}
 finally{if(request===revision)loading=false}
}
export function mountPulse(el){
 if(session!==token())reset()
 host=document.createElement('div')
 host.className='mx-pulse';host.hidden=true
 host.innerHTML='<button data-daily aria-label="Open MAXI Pulse and daily headlines"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 10h4l3-8 4 16 3-8h4"/></svg>Pulse <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg></button><a class="mx-headline"></a><div class="mx-faces"></div><button data-tick aria-label="Pause ticker"></button>'
 el.insertBefore(host,el.querySelector(':scope > summary')?.nextSibling||null)

 beacon=document.createElement('button')
 beacon.type='button';beacon.className='goal-open';beacon.hidden=true
 beacon.setAttribute('aria-haspopup','dialog')
 beacon.innerHTML='<i aria-hidden="true"></i><b>Pulse</b><span><span class="goal-copy"></span><span class="goal-note"></span><span class="goal-fill"></span></span>'
 el.parentElement.querySelector('.floor-quick')?.append(beacon)
 beacon.onclick=open
 let preference
 try{preference=sessionStorage.getItem('mx.pause')}catch{}
 paused=preference==='1'||(!preference&&matchMedia('(prefers-reduced-motion: reduce)').matches)
 host.querySelector('[data-tick]').setAttribute('aria-label',paused?'Resume ticker':'Pause ticker')
 host.querySelector('[data-tick]').onclick=toggle
 host.querySelector('[data-daily]').onclick=open
 refresh();draw(true)
 if(!timer){
  window.addEventListener('storage',ev=>{if(!ev.key||ev.key==='maxi.employee.session.v1'){reset();refresh()}})
  timer=setInterval(()=>{if(!document.hidden&&host?.isConnected){refresh();if(!paused)rotate()}},7000)
  document.addEventListener('visibilitychange',refresh)
 }
 const mounted=host
 return ()=>{
  if(mounted!==host)return
  daily?.close()
  finishMoment()
  if(loading){revision++;loading=false;last=0}
  host=beacon=null
 }
}
document.addEventListener('maxi:live',ev=>{
 const changed=live.map(x=>x.uid).join()!==ev.detail.map(x=>x.uid).join()
 live=ev.detail
 if(changed)draw(!checkedLive)
 checkedLive=true
})

// The live player clears its roster when its last good sample expires.
document.addEventListener('maxi:live-hosts',ev=>{
 if(live.length&&ev.detail?.length===0){live=[];draw(true)}
})
