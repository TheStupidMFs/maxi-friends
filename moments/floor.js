import {sinceVisit} from './discovery.js'
import {modal} from './dialog.js'
const {api,esc:e,token}=window.MF
let checkedLive=false,lastVisit=0,host,live=[],feed,previous,paused=false,i=0,timer,last=0,loading=false,session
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
 rows.push([feed.shifts+(feed.shifts===1?' person':' people')+' clocked in today','/shift/','shifts'],[feed.connections+' new handshake'+(feed.connections===1?'':'s')+' in 24h','/district/','shakes'])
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
function summary(count=0){
 const label=host?.parentElement?.querySelector(':scope > summary span')
 if(!label)return
 const copy=count?count+' new in Pulse':'Boiler Room · Pulse'
 if(label.textContent!==copy)label.textContent=copy
 label.classList.toggle('pulse-new',!!count)
}
export function presence(){
 return session===token()&&feed&&host?.isConnected&&!host.hidden?{friends:feed.friends,shifts:feed.shifts}:{friends:[]}
}
function draw(firstLive=false){
 if(!host?.isConnected||!feed||session!==token())return
 host.hidden=false
 summary(sinceVisit(items(),feed.viewer,lastVisit,feed.now).length)
 document.dispatchEvent(new CustomEvent('maxi:floor-presence',{detail:{friends:feed.friends,shifts:feed.shifts}}))
 const faces=host.querySelector('.mx-faces')
 if(!faces.matches(':focus-within'))faces.innerHTML=feed.friends.slice(0,3).map(avatar).join('')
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
function open(){
 if(!feed||session!==token())return
 const d=modal('MAXI Pulse')
 const group=(entries,render,label)=>{
  const rest=entries.slice(4)
  return entries.slice(0,4).map(render).join('')+(rest.length?'<details><summary>'+rest.length+' more '+(rest.length===1?label:label+'s')+'</summary>'+rest.map(render).join('')+'</details>':'')
 }
 const friends=group(feed.friends,x=>`<div class="mx-faces">${avatar(x)}<b>${e(x.name)}</b></div>`,'friend')
 const rows=items()
 const missed=sinceVisit(rows,feed.viewer,lastVisit,feed.now)
 const catchup=feed.viewer&&lastVisit&&missed.length?'<b>'+missed.length+' new '+(missed.length===1?'headline':'headlines')+' since your last visit</b>':''
 const date=new Date(feed.s.today+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
 const line=([label,url,key,time])=>`<a class="mx-line" href="${e(url)}"><span>${e(label)}</span><small>${time?new Date(time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Open'}</small></a>`
 const headlines=rows.filter(row=>row[3]!=null).sort((a,b)=>b[3]-a[3])
 d.classList.add('mx-daily')
 d.querySelector('section').innerHTML=`<div class="mx-today">
  <b>${date} · Pacific</b>
  <div><a href="/shift/"><strong>${feed.shifts}</strong>Clock-ins today</a><a href="/district/"><strong>${feed.connections}</strong>Handshakes · 24h</a></div>
 </div>
 ${live.length?'<div><b class="mx-onair">Live now</b>'+rows.slice(0,live.length).map(line).join('')+'</div>':''}
 ${headlines.length?'<div>'+(catchup||'<b>In the last 24 hours</b>')+group(headlines,line,'update')+'</div>':''}
 ${feed.viewer?`<div class="mx-online"><div><b>Friends online</b><a href="/seasons/#social">Privacy</a></div>${friends||'<small>No friends are sharing their status right now.</small>'}</div>`:''}
 <div><a class="mx-line" href="/markets/#community-watch"><span>Community Watch</span><small>Solana alerts</small></a>
 ${feed.watch?.length?'<small>Sampled pool activity · DEX Screener · <a href="https://www.coingecko.com/en/api" rel="noopener noreferrer" target="_blank">Powered by CoinGecko</a></small>':''}</div>
 <div class="mx-actions">${feed.viewer?'<a href="/community/#wrapped">MAXI Wrapped</a><a href="/shift/">Daily brief</a>':'<a href="/seasons/">View Seasons</a><a href="/live/">Browse Live</a>'}</div>
 <div class="mx-options"><button data-sound></button><button data-pause></button></div>`
 const sound=d.querySelector('[data-sound]'),stop=d.querySelector('[data-pause]')
 function sync(){
  const on=localStorage.getItem('mf.clockSound')==='yes'
  sound.textContent=on?'Sound on':'Sound off'
  sound.setAttribute('aria-pressed',on)
  stop.textContent=paused?'Resume ticker':'Pause ticker'
 }
 sound.onclick=()=>{localStorage.setItem('mf.clockSound',localStorage.getItem('mf.clockSound')==='yes'?'no':'yes');sync()}
 if(feed.viewer){lastVisit=feed.now;summary()}
 stop.onclick=()=>{toggle();sync()}
 sync()
}
function toggle(){
 paused=!paused
 sessionStorage.setItem('mx.pause',paused?'1':'0')

 host.querySelector('[data-tick]').setAttribute('aria-label',paused?'Resume ticker':'Pause ticker')
}
async function refresh(){
 if(loading||document.hidden||!host?.isConnected||Date.now()-last<45000)return
 const guard=token()
 if(session!==guard){session=guard;feed=previous=null;host.hidden=true;summary();document.dispatchEvent(new CustomEvent('maxi:floor-presence',{detail:{friends:[]}}))}
 loading=true;last=Date.now()
 try{
  const data=await api('/seasons/pulse')
  if(guard!==token())return
  if(data.viewer){
   const key='mx.visit.'+data.viewer
   if(!feed)lastVisit=Number(localStorage.getItem(key)||0)
   localStorage.setItem(key,String(data.now))
  }
  feed=data;draw()
  api('/watch/feed?brief=1').then(d=>{
   if(guard!==token()||feed!==data||!Array.isArray(d.events))return
   data.watch=d.events
   if(d.events.length)draw()
  }).catch(()=>{})
 }catch{if(!feed||Date.now()-feed.now>120000){host.hidden=true;summary();document.dispatchEvent(new CustomEvent('maxi:floor-presence',{detail:{friends:[]}}))}}
 finally{loading=false}
}
export function mountPulse(el){
 if(session!==token()){feed=previous=null;last=0}
 host=document.createElement('div')
 host.className='mx-pulse';host.hidden=true
 host.innerHTML='<button data-daily aria-label="Open MAXI Pulse and daily headlines"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 10h4l3-8 4 16 3-8h4"/></svg>Pulse <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg></button><a class="mx-headline"></a><div class="mx-faces"></div><button data-tick aria-label="Pause ticker"></button>'
 el.insertBefore(host,el.querySelector(':scope > summary')?.nextSibling||null)
 paused=false
 if(sessionStorage.getItem('mx.pause')==='1'||(!sessionStorage.getItem('mx.pause')&&matchMedia('(prefers-reduced-motion: reduce)').matches))toggle()
 host.querySelector('[data-tick]').onclick=toggle
 host.querySelector('[data-daily]').onclick=open
 draw();refresh()
 if(!timer){
  window.addEventListener('storage',ev=>{if(!ev.key||ev.key==='maxi.employee.session.v1'){feed=previous=null;host.hidden=true;summary();document.dispatchEvent(new CustomEvent('maxi:floor-presence',{detail:{friends:[]}}));last=0;refresh()}})
  timer=setInterval(()=>{if(!document.hidden&&host?.isConnected){refresh();if(!paused)rotate()}},7000)
  document.addEventListener('visibilitychange',refresh)
 }
}
document.addEventListener('maxi:live',ev=>{
 const changed=live.map(x=>x.uid).join()!==ev.detail.map(x=>x.uid).join()
 live=ev.detail
 if(changed)draw(!checkedLive)
 checkedLive=true
})
