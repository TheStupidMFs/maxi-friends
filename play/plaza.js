import {downtown,venue} from './city.js?v=block1'
import {nearby} from './nearby.js'
import {createPlaza} from './plaza-scene.js?v=peak6'
const $=id=>document.getElementById(id)
const {api,esc,login,token}=window.MF
const url='wss://maxi-friends-beta.foolyonsol.workers.dev/world/socket'
const selectable=await window.availableSkins()
const me={id:0,x:0,z:2,tx:0,tz:2,self:true,name:'You',avatar:selectable.current()}
const people=new Map(),muted=new Set(),log=[],keys=new Set()
let stage,visitorCount=0,joining=false,ws,mode='',lastWalk=0,pending=false,going,waiting,noticeTimer
const send=msg=>{if(ws?.readyState===1)ws.send(JSON.stringify(msg))}
const exitGame=()=>location.assign('/play/?game=linkup')
const close=()=>$('sheet').close()
function notice(text){
 clearTimeout(noticeTimer);$('alert').hidden=false;$('alert').textContent=text
 noticeTimer=setTimeout(()=>$('alert').hidden=true,3300)
}
const params=new URLSearchParams(location.search)
const audio=nearby({send,me,people,muted,notice})
let room=null
const office=params.get('hq')==='1'
let personal,brief,assets,network,projects
const originalSession=token()
if(token()){
 try{personal=await api('/shift/hq');me.outfit=personal.equipped}catch{}
}
if(office){
 if(!personal?.active){
  location.replace('/shift/');throw Error('Clock in to enter HQ')
 }
 let desk
 try{[desk,brief]=await Promise.all([api('/shift/state'),api('/shift/brief')])}
 catch{location.replace('/shift/');throw Error('Open HQ to continue')}
 if(token()!==originalSession||!desk.active){location.replace('/shift/');throw Error('Session changed')}
 room={key:'hq',privateHQ:true,theme:desk.desk.theme,name:'MAXI HQ',host:'You',category:'Office',decor:personal.equipped}
 document.querySelector('#badge span').textContent='HQ'
 $('population').textContent='Private'
 $('poster').querySelector('b').textContent='DAILY BRIEF'
 $('poster').querySelector('b').style.fontSize='13cqw'
 $('poster').querySelector('span').textContent='★ '+personal.rank+' ★'
 $('broadcast').textContent=desk.streak+' day streak · '+personal.balance+' MB'
 $('joinPlaza').textContent='My desk'
 $('walkTip').textContent='Career on the left · Store on the right'
 $('account').textContent='MAXI HQ'
 const checkOffice=()=>{
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date())
  if(today!==desk.today||token()!==session){document.body.replaceChildren();location.replace('/shift/')}
 }
 const session=originalSession
 setInterval(checkOffice,1200);addEventListener('pageshow',checkOffice)
}else if(params.has('venue')){
 if(params.get('venue')==='summit'){
  const access=originalSession&&await api('/world/summit').catch(()=>null)
  if(!access?.member||token()!==originalSession){
   document.body.replaceChildren()
   location.replace('/play/ascent/?club=locked')
   await new Promise(()=>{})
  }
  room={key:'summit-lodge',city:'summit',name:'Summit Club',label:'MAXI',theme:'ink',category:'Apartment',wings:['FIRESIDE','THE TRAIL']}
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  addEventListener('storage',()=>{if(token()!==originalSession)location.replace('/play/ascent/')})
 }else room=venue(params.get('venue'))
}else if(params.has('space')){
 try{
  room=(await api('/district/space?key='+encodeURIComponent(params.get('space')))).room
 }catch{
  history.replaceState(null,'','/play/?plaza=1');notice('Space unavailable. Welcome to the Plaza.')
 }
}
try{stage=createPlaza($('town'),$('screen'),$('tags'),person,walk,visit,room)}
catch(e){
 console.error(e)
 $('town').innerHTML='<div style="position:absolute;top:35%;text-align:center;width:100%;padding:12px">3D requires WebGL 2. Enable hardware acceleration to walk around the Plaza.<br><br><a style="color:#ffe442" href="/live/">Watch Live</a> · <a style="color:#ffe442" href="/work">Explore Work</a></div>'
 $('actions').hidden=$('walkTip').hidden=$('squareHead').hidden=true
}
$('account').textContent=token()?'My profile':'Sign in'
$('account').onclick=()=>token()?location.assign('/profile'):login()
function sheet(key,title,body){
 keys.clear();mode=key
 $('contents').innerHTML='<small>MAXI World &nbsp; / &nbsp; Plaza</small><h2>'+esc(title)+'</h2>'+body
 if(!$('sheet').open)$('sheet').showModal()
 if(office)$('contents').querySelector('small').textContent='MAXI World / Private HQ'
 if(room&&['join','me','chat','people'].includes(key)){
  for(const el of $('contents').querySelectorAll('p,h2,small'))el.textContent=el.textContent.replaceAll('Plaza','room').replaceAll('the square','this room')
 }
 if(room?.city==='summit')$('contents').querySelector('small').textContent='MAXI World / Summit Club'
 $('sheet').scrollTop=0
}
$('dismiss').onclick=close
$('sheet').addEventListener('click',e=>{if(e.target!==$('sheet'))return
 const b=$('sheet').getBoundingClientRect()
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()})
$('sheet').onclose=()=>{mode='';paintScreen()}
const line=(id,name,hint='→')=>'<button class="line" id="'+id+'"><span>'+esc(name)+'</span><small>'+esc(hint)+'</small></button>'
const link=(url,name)=>'<a class="line" href="'+url+'">'+esc(name)+' <span>↗</span></a>'
function update(){
 audio.update()
 $('joinPlaza').textContent=room?.preview?'Private':me.id?'Online ✓':joining?'Connecting…':room?'Join room':'Join Plaza'
 $('joinPlaza').classList.toggle('joined',!!me.id)
 $('joinPlaza').disabled=joining
 $('population').textContent=me.id?(people.size+1)+' here':visitorCount?visitorCount+' online':'People'
 if(mode==='people')directory()
}
function wardrobe(){
 sheet('skin','Your character','<p>Use the same character in the Plaza and Link Up.</p><label>Choose your MF<select id="look">'+selectable.list().map(({d:p,i})=>'<option value="'+i+'" '+(i===me.avatar?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><button class="go" id="wear">Wear it →</button>')
 $('wear').onclick=()=>{
  me.avatar=Number($('look').value);localStorage.setItem('world.skin',me.avatar);stage.actor(me,true)
  send({type:'skin',avatar:me.avatar});close()
 }
}
$('wardrobe').onclick=wardrobe
function joinPrompt(){
 if(office)return officeMenu()
 if(room?.preview)return city.mine().catch(e=>notice(e.message))
 if(me.id){
  sheet('me','You’re in the Plaza','<p>Other players can see your character and your public profile name. Chat is visible to everyone in the square.</p>'+line('style','Change character')+line('leavePlaza','Go solo'))
  $('style').onclick=wardrobe
  $('leavePlaza').onclick=()=>{close();disconnect();notice('Exploring solo')}
  return
 }
 sheet('join',token()?'Join the Plaza':'Meet the crew','<p>Walk around and watch the screen on your own, or join to chat and play together. Players see your character and public profile name. No mic required.</p><button class="go" id="confirmJoin">'+(token()?'Go online':'Sign in to join')+' →</button><button class="back" id="solo">Keep exploring solo</button>')
 $('confirmJoin').onclick=()=>{if(!token())return login();close();join()}
 $('solo').onclick=close
}
$('joinPlaza').onclick=joinPrompt
function directory(){
 if(!me.id)return joinPrompt()
 sheet('people','Here now',Array.from(people.values(),p=>line('visitor'+p.id,p.name,window.cast[window.originalSkin(p.avatar)].name)).join('')||'<p>You’re first here. Invite a friend to meet you in the Plaza.</p>')
 for(const p of people.values())$('visitor'+p.id).onclick=()=>person(p.id)
 $('contents').insertAdjacentHTML('beforeend',line('copyPlaza',room?'Copy room link':'Copy Plaza link'))
 $('copyPlaza').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.origin+'/play/'+roomUrl());$('copyPlaza').textContent='Copied!'}
  catch{$('copyPlaza').textContent=location.origin+'/play/'+roomUrl()}
 }
}
$('population').onclick=directory
function person(id){
 if(id===-1)return city.cart()
 if(id===-2)return city.guide()
 if(id===-3)return city.browse().catch(e=>notice(e.message))
 if(id===me.id)return wardrobe()
 const p=people.get(id)
 if(!p)return
 sheet('person',p.name,'<p>'+esc(window.cast[window.originalSkin(p.avatar)].name)+' · Plaza</p><button class="go" id="invitePlayer">Invite to Link Up →</button>'+(p.public?link('/people/'+id,'View profile')+link('/district/?pitch='+id,'Pitch a project'):'')+'<div class="row"><button id="quiet">'+(muted.has(id)?'Unmute':'Mute')+'</button><button id="flag">Report</button><button id="ignore">Block</button></div>')
 $('invitePlayer').dataset.id=id
 $('invitePlayer').onclick=()=>{close();send({type:'invite',peer:id})}
 $('quiet').onclick=()=>{
  if(muted.has(id))muted.delete(id)
  else{muted.add(id);audio.forget(id);const tag=$('tags').querySelector('[data-person="'+id+'"]');if(tag)delete tag.dataset.speech}
  close()
 }
 $('flag').onclick=async()=>{
  const reason=prompt('What happened in the Plaza?')?.trim()
  if(!reason)return
  try{await api('/world/report',{peer:id,code:'PLAZA',reason});close();notice('Report received.')}catch(e){alert(e.message)}
 }
 $('ignore').onclick=async()=>{
  if(!confirm('Block this player in MAXI World? You will no longer see each other here.'))return
  try{await api('/world/block',{peer:id});close();notice('Blocked in MAXI World.')}catch(e){alert(e.message)}
 }
}
function offer(id,out){
 waiting=id
 $('offer').hidden=!id
 if(!id)return
 if($('sheet').open)close()
 $('offer').innerHTML='<span>'+(out?'Waiting for '+esc(people.get(id)?.name):esc(people.get(id)?.name)+' invited you to Link Up')+'</span>'+(out?'':'<button id="accept">Join</button>')+'<button id="decline">'+(out?'Cancel':'Pass')+'</button>'
 if(!out)$('accept').onclick=()=>{send({type:'accept',peer:id});$('accept').disabled=true}
 $('decline').onclick=()=>{send({type:'decline',peer:id});offer(0)}
}
function renderLog(){
 const el=$('messages')
 if(!el)return
 el.innerHTML=log.filter(m=>!muted.has(m.id)).map(m=>'<div><b>'+esc(m.name)+'</b> '+esc(m.text)+'</div>').join('')||'Say hello to the Plaza.'
 el.scrollTop=el.scrollHeight
}
function chat(){
 if(!me.id)return joinPrompt()
 $('chatBtn').classList.remove('unread')
 sheet('chat','Plaza chat','<p>Everyone in the Plaza can read this chat.</p><div id="messages" aria-live="polite"></div><form class="row" id="sayBox"><input aria-label="Chat message" maxlength="100" placeholder="Say hello…" autocomplete="off" required><button>Send</button></form><div class="row" id="quick"><button>👋</button><button>GG</button><button>🔥</button><button>Let’s play!</button></div>')
 renderLog()
 $('sayBox').onsubmit=e=>{
  e.preventDefault();const input=e.target.querySelector('input')
  if(input.value.trim())send({type:'say',text:input.value})
  input.value=''
 }
 $('quick').onclick=e=>{if(e.target.tagName==='BUTTON'){send({type:'say',text:e.target.textContent});close()}}
}
$('chatBtn').onclick=chat
function speech(m){
 const p=m.id===me.id?me:people.get(m.id)
 if(!p||muted.has(m.id))return
 log.push({...m,name:p.name});if(log.length>45)log.shift()
 if(mode==='chat')renderLog()
 else if(p!==me)$('chatBtn').classList.add('unread')
 const tag=$('tags').querySelector('[data-person="'+p.id+'"]')
 if(tag){
  clearTimeout(p.bubble);tag.dataset.speech=m.text
  p.bubble=setTimeout(()=>delete tag.dataset.speech,4700)
 }
}
function depart(id){
 audio.forget(id);people.delete(id);stage.remove(id)
 if(mode==='person'&&$('invitePlayer')?.dataset.id===String(id)){close();notice('This player left the Plaza.')}
 if(waiting===id)offer(0)
}
function disconnect(){
 audio.stop()
 send({type:'leave'});ws?.close();ws=null
 joining=false;offer(0);log.length=0;pending=false
 if(me.id){stage.remove(me.id);me.id=0;stage.actor(me,true)}
 for(const id of people.keys())depart(id)
 if($('sheet').open)close()
 update();count()
}
function arrived(p){
 if(p.id===me.id){me.avatar=p.avatar;me.outfit=p.outfit;stage.actor(me,true);return}
 people.set(p.id,p);stage.actor(p,false)
}
async function join(){
 if(joining||me.id||room?.preview)return
 joining=true;update()
 try{
  const {key}=await api('/world/enter',{mode:'plaza',space:room?.key,avatar:me.avatar})
  const socket=ws=new WebSocket(url,['maxi',key])
  setTimeout(()=>{if(ws===socket&&joining)socket.close()},9500)
  socket.onmessage=e=>{
   if(ws!==socket)return
   const m=JSON.parse(e.data)
   if(m.type==='welcome'){
    stage.remove(me.id);Object.assign(me,m.people[0],{self:true,name:'You'});joining=false
    stage.actor(me,true);m.people.slice(1).forEach(arrived);update();notice('You’re online. Tap someone to say hi or play.')
   }
   if(m.type==='arrived'){arrived(m.person);update()}
   if(m.type==='gone'){depart(m.id);update()}
   if(m.type==='walk'&&people.has(m.id))Object.assign(people.get(m.id),m)
   if(m.type==='audio')audio.play(m)
   if(m.type==='say')speech(m)
   if(m.type==='notice')notice(m.text)
   if(m.type==='offer'){
    if(muted.has(m.from))send({type:'decline',peer:m.from})
    else offer(m.from,false)
   }
   if(m.type==='waiting')offer(m.for,true)
   if(m.type==='cancelled'){offer(0);notice('Invite closed.')}
   if(m.type==='party'){
    ws=null;offer(0);close();keys.clear()
    sessionStorage.setItem('plaza.party',m.code)
    notice('Heading to Link Up together…')
    walk(8.65,-2.8)
    setTimeout(()=>location.assign('/play/?party='+m.code),950)
   }
  }
  socket.onclose=e=>{if(ws===socket){disconnect();notice(e.reason||'Lost connection. Join again when ready.')}}
 }catch(e){disconnect();notice(e.message)}
}
async function count(){
 if(document.hidden)return
 try{
  const d=await api('/world/list');visitorCount=room?0:Number(d.visitors)||0
  if(!room)$('arcadeBtn').title=d.rooms?.length?d.rooms.length+' public rooms · Play or spectate':'Host or join a game'
  if(!me.id)update()
 }catch{}
}
function walk(x,z){
 going=null;me.tx=Math.min(11.5,Math.max(-11.5,x));me.tz=Math.max(-3,Math.min(z,6))
 pending=true;$('walkTip').hidden=true
}
function visit(place){
 if($('sheet').open)close()
 keys.clear()
 if(!room&&place==='heights')walk(-4.6,3.7)
 else if(!room&&place==='cart')walk(-7.1,4.6)
 else if(place==='desk')walk(4.6,3.7);else walk({arcade:8.65,club:0,exchange:-8.65}[place],-2.6)
 going=place
}
async function refreshOffice(){
 if(document.hidden)return
 const safe=path=>api(path).catch(()=>null)
 const [q,people,projectList]=await Promise.all([safe('/market/assets'),safe('/world/friends'),safe('/district/me')])
 if(token()!==originalSession)return
 assets=q;network=people;projects=projectList
 const cards=(assets?.assets||[]).filter(a=>Number.isFinite(a.change24h)&&['BTC','SOL','ETH'].includes(a.symbol))
 if(cards.length)$('broadcast').textContent=(assets.stale?'Delayed · ':'24h · ')+cards.map(c=>c.symbol+' '+(c.change24h>0?'+':'')+c.change24h.toFixed(1)+'%').join('  /  ')
}
function officeTerminal(place){
 if(place==='exchange'){
  const current=(projects?.projects||[]).filter(r=>r.stage==='active').slice(0,3)
  return sheet('career','Career desk','<p>Active projects</p>'+current.map(r=>link('/inbox/'+r.chat,r.title)).join('')+link('/district/#projects','Project requests')+'<p>Open opportunities</p>'+brief.jobs.slice(0,4).map(j=>link('/work/'+j.id,j.title)).join('')+link('/shift/#resume','Update résumé'))
 }
 if(place==='arcade'){
  const worn=personal.catalogue.filter(i=>personal.equipped[i.slot]===i.key)
  return sheet('store','My collection','<p>'+personal.balance+' virtual MAXI Bucks · '+personal.owned.length+' items</p>'+worn.map(i=>'<p>'+esc(i.name)+' · '+esc(i.info)+'</p>').join('')+link('/shift/#store','Shop or change gear')+link('/shift/#bank','View MAXI ID'))
 }
 const quotes=(assets?.assets||[]).filter(r=>Number.isFinite(r.change24h)).slice(0,4)
 sheet('brief','Daily brief','<p>'+brief.tasks.length+'/3 missions · '+personal.week+'/3 weekly days</p>'+(quotes.length?'<p>'+esc(assets.source)+' · '+(assets.stale?'Delayed · ':'')+esc(new Date(assets.updatedAt).toLocaleString())+' · 24h</p>':'<p>Quotes unavailable</p>')+quotes.map(r=>link(window.MF.coin(r.symbol),r.symbol+' · '+r.change24h.toFixed(2)+'%')).join('')+link('/shift/','Full report & MAXI Bot')+link('/shift/#money','Private portfolio')+'<p>In the Plaza</p>'+(network?.online||[]).map(r=>link('/people/'+r.id,r.name)).join('')+link('/play/','Visit the Plaza'))
}
function officeMenu(){
 sheet('hq','Private office','<p>'+esc(personal.rank)+' · '+personal.balance+' virtual MAXI Bucks</p>'+link('/shift/','Morning briefing')+link('/shift/#money','Portfolio & goals')+link('/shift/#career','Projects & career')+link('/shift/#networkHQ','My network')+link('/shift/#myWorld','Friends & events')+link('/shift/#progressHQ','Missions')+link('/shift/#store','Store & furnishings')+link('/play/?plaza=1','Leave for the Plaza'))
}
function destination(place){
 if(room?.city==='summit'){
  if(place==='exchange')return me.id?chat():joinPrompt()
  if(place==='arcade')return location.assign('/play/ascent/')
  sheet('summit','Summit Club','<p>21,000 meters up. Every member here has earned MAXI status. Join the room to meet other finishers.</p>'+line('summitTalk',me.id?'Room chat':'Join the room')+line('summitReturn','Return to the mountain'))
  $('summitTalk').onclick=()=>me.id?chat():joinPrompt()
  $('summitReturn').onclick=()=>location.assign('/play/ascent/')
  return
 }
 if(office)return officeTerminal(place)
 Promise.resolve(city.use(place)).catch(err=>notice(err.message))
}
function roomUrl(){
 return !room||room.preview?'?plaza=1':room.city?'?venue='+room.city:'?space='+encodeURIComponent(room.key)
}
const city=downtown({$,api,esc,token,login,me,sheet,line,close,notice,travel,here:()=>room,club,chat,exitGame,wardrobe})
function resident(id,name,avatar,x,z){
 stage.actor({npc:true,id,name,avatar,x,z,tx:x,tz:z},false)
}
function decorate(){
 if(!room)resident(-1,'Labia · NPC',7,-7,3.35)
 if(room?.city==='exchange')resident(-2,'Fooly · NPC',6,2.45,-.6)
 if(room?.city==='heights')resident(-3,'Agent · NPC',4,-2.7,-.65)
 document.querySelector('#badge span').textContent=room?.label?.toUpperCase()||(room?'SPACE':'PLAZA')
 $('returnCity').hidden=!room
 $('chapterBtn').hidden=!!room&&!room.city
 $('door').hidden=true
 $('walkTip').hidden=false
 $('walkTip').textContent=room?'Tap the screen or explore both sides':'Tap to walk · Tap a building to enter'
 const poster=$('poster')
 poster.className=room?.city||''
 const title=document.createElement('b'),top=document.createElement('span')
 top.textContent=room?.city==='summit'?'★   MAXI WORLD   ★':room?.city?'★   DOWNTOWN   ★':'★   MAXI FRIENDS   ★'
 title.textContent=room?.name||'THE PLAZA'
 title.style.fontSize=room?.name?.length>14?'7cqw':room?'12cqw':'16cqw'
 if(room?.logo){
  const img=new Image();img.alt=room.name;img.src=room.logo;img.style.cssText='max-width:50%;max-height:55%';title.replaceChildren(img)
 }
 const info=$('broadcast')
 poster.replaceChildren(top,title,info)
 $('tune').setAttribute('aria-label',room?'Interact with '+room.name:'Enter the Club')
 $('arcadeBtn').textContent=room?'Interact':'Link Up →'
 $('arcadeBtn').title=room?'Use this room':'Rooftop games'
 $('joinPlaza').hidden=false
 $('account').textContent=token()?'My place':'Sign in'
 if(token())$('account').onclick=()=>city.mine().catch(e=>notice(e.message))
 update();paintScreen()
}
function travel(next,x=0,z=2){
 if(joining)return notice('Finish connecting before changing rooms.')
 if(next?.key===room?.key&&!!next?.preview===!!room?.preview&&x===0){close();return}
 const online=!!me.id&&!next?.preview
 if(ws||me.id)disconnect()
 if($('sheet').open)close()
 keys.clear();going=null;pending=false;visitorCount=0
 const renderer=stage.dispose()
 room=next
 Object.assign(me,{x,z,tx:x,tz:z})
 stage=createPlaza($('town'),$('screen'),$('tags'),person,walk,visit,room,renderer)
 stage.actor(me,true)
 history.replaceState(null,'','/play/?plaza=1'+roomUrl())
 live=[];upcoming=[];signal='Checking the lineup…'
 decorate();refresh();count()
 if(online)join()
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('town').animate([{opacity:.32},{opacity:1}],{duration:280})
}
$('returnCity').onclick=()=>travel(null)
$('chapterBtn').onclick=city.guide
$('map').onclick=city.map
$('arcadeBtn').onclick=()=>room?destination('club'):city.arcade()
addEventListener('keydown',e=>{
 if($('sheet').open||document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return
 const key=e.key.toLowerCase()
 if(['arrowright','arrowleft','arrowup','arrowdown','a','s','w','d'].includes(key)){e.preventDefault();keys.add(key)}
 if(key==='enter'&&document.activeElement===document.body){if(!$('door').hidden)$('door').click();else chat()}
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
addEventListener('blur',()=>keys.clear())
function frame(t){
 requestAnimationFrame(frame)
 if(document.hidden)return
 const x=(keys.has('arrowright')||keys.has('d'))-(keys.has('arrowleft')||keys.has('a'))
 const z=(keys.has('arrowdown')||keys.has('s'))-(keys.has('arrowup')||keys.has('w'))
 if(x||z)walk(me.x+x*.82,me.z+z*.82)
 if(pending&&t-lastWalk>=105){lastWalk=t;pending=false;send({type:'walk',x:me.tx,z:me.tz})}
 stage.frame(t)
 const near=!room&&Math.hypot(me.x+4.6,me.z-2)<1.96?'heights':!room&&Math.hypot(me.x+8.5,me.z-3.35)<2.15?'cart':!room&&Math.hypot(me.x-4.6,me.z-2)<1.9?'desk':me.z< -1.6&&Math.abs(me.x)<10.9?(me.x< -5?'exchange':me.x>5?'arcade':'club'):null
 const door=$('door')
 if(!near||going)door.hidden=true
 else if(door.hidden||door.dataset.place!==near){
  door.hidden=false;door.dataset.place=near
  door.textContent=(room?({exchange:room.wings?.[0]||'Directory',club:room.label||'Room details',arcade:room.wings?.[1]||'Back to Plaza'}[near]):{heights:'MF Heights',cart:'Towel cart',desk:'Clock in',club:'Enter the Club',exchange:'Enter the Exchange',arcade:'Enter the Arcade'}[near])+' →'
  if(office)door.textContent={exchange:'Career',club:'Daily brief',arcade:'MAXI Store'}[near]+' →'
  door.onclick=()=>destination(near)
 }
 if(going&&Math.hypot(me.x-me.tx,me.z-me.tz)<.12){
  const place=going;going=null;destination(place)
 }
}
// Only verified public directory entries with an explicit Plaza opt-in can play here.
let live=[],upcoming=[],active='',nextRefresh='',screenVisible=true,signal='Checking the lineup…'
const stream=c=>'https://customer-'+c.customerCode+'.cloudflarestream.com/'+c.uid+'/iframe?autoplay=true&muted=true&preload=true'
function player(c){
 const frame=document.createElement('iframe')
 frame.src=stream(c);frame.allow='autoplay; fullscreen; picture-in-picture';frame.title=c.displayName+' live';frame.tabIndex=0
 return frame
}
function paintScreen(){
 if(office)return
 const c=live.length?live[Math.floor(Date.now()/120000)%live.length]:null
 const feature={summit:'MEMBERS ONLY  /  21,000 M',exchange:'Employee 000 · Archive',heights:'Knock · Leave a note',studio:'The missing take · Chapter 01',arcade:'Link Up · Seven games'}[room?.city]
 $('broadcast').textContent=feature||(room?.preview?'Private preview':signal)
 const target=!feature&&!room?.preview&&c&&screenVisible&&mode!=='club'&&!document.hidden?c.uid:''
 if(target===active)return
 active=target;$('feed').replaceChildren()
 if(target){
  const label=document.createElement('b');label.textContent='LIVE · '+c.displayName
  const preview=player(c);preview.tabIndex=-1
  $('feed').append(preview,label)
 }
}
async function refresh(){
 if(document.hidden)return
 try{
  const snapshot=room
  const d=await api('/stream/channels')
  if(room!==snapshot)return
  const all=d.channels.filter(c=>(room&&!room.city?c.studioCast:c.plazaCast)===true&&c.audience==='Everyone'&&c.enabled!==false&&/^[a-z0-9]+$/i.test(c.customerCode)&&/^[a-z0-9_-]+$/i.test(c.uid))
  live=all.filter(c=>c.isLive===true).sort((a,b)=>a.uid.localeCompare(b.uid))
  upcoming=all.filter(c=>!c.isLive&&Date.parse(c.nextShow)>Date.now()).sort((a,b)=>Date.parse(a.nextShow)-Date.parse(b.nextShow))
  signal=upcoming.length?'Next · '+upcoming[0].displayName:'The Club · Between shows'
 }catch{live=[];upcoming=[];signal='Live schedule unavailable'}
 paintScreen()
 if(mode==='club'&&((!nextRefresh&&live.length)||(nextRefresh&&!live.some(c=>c.uid===nextRefresh))))club()
}
function club(uid=active){
 const c=live.find(c=>c.uid===uid)||live[0]
 nextRefresh=c?.uid||''
 sheet('club',c?c.displayName:'The Club',c?'<div id="watch"></div><p>'+esc(c.title||'Live on Maxi Friends')+'</p>'+line('roomChat','Room chat'):'<p>'+esc(signal)+'.</p>'+upcoming.slice(0,3).map(u=>'<p>'+esc(u.displayName)+' · '+esc(new Date(u.nextShow).toLocaleString())+'</p>').join(''))
 paintScreen()
 if(c)$('watch').append(player(c))
 for(const channel of live.filter(o=>o!==c)){
  const b=document.createElement('button');b.className='line';b.textContent='Watch '+channel.displayName;b.onclick=()=>club(channel.uid);$('contents').append(b)
 }
 if($('roomChat'))$('roomChat').onclick=chat
 if(room?.city==='club'){
  $('contents').insertAdjacentHTML('beforeend',line('watchChapter','Chapter 01 · Screening'))
  $('watchChapter').onclick=city.guide
 }
}
if(stage)$('tune').onclick=()=>visit('club')
if(stage){
 new IntersectionObserver(([entry])=>{
  screenVisible=entry.isIntersecting;paintScreen()
 },{root:$('town')}).observe($('screen'))
 stage.actor(me,true);requestAnimationFrame(frame)
 if(office){
  refreshOffice();setInterval(refreshOffice,180000)
  $('tune').setAttribute('aria-label','Open daily brief')
  $('map').onclick=$('population').onclick=$('joinPlaza').onclick=officeMenu
  $('chatBtn').textContent='Inbox';$('chatBtn').onclick=()=>location.assign('/inbox')
  $('arcadeBtn').textContent='Store →';$('arcadeBtn').onclick=()=>visit('arcade')
  $('sheet').onclose=()=>{mode=''}
  $('map').lastChild.textContent='HQ'
 }else{
 decorate();refresh();count()
 if(room?.host)notice('Hosted by '+room.host)
 setInterval(async()=>{
  const current=room
  if(!current?.host||current.preview||document.hidden||joining)return
  try{const data=await api('/district/space?key='+encodeURIComponent(current.key))
   if(room===current&&data.room.owner!==current.owner)travel(null)
  }catch(err){
   if(room===current&&/unpublished|unavailable or/i.test(err.message)){travel(null);notice('This space has closed.')}
  }
 },60000)
 const mailBadge=async()=>{
  if(!token()||document.hidden)return
  try{const d=await api('/district/pending');$('account').textContent='My place'+(d.mail?' • '+d.mail:'')}catch{}
 }
 mailBadge();setInterval(mailBadge,90000)

 if(['club','exchange'].includes(params.get('meet')))visit(params.get('meet'))
 setInterval(()=>{send({type:'ping'});paintScreen()},10000)
 setInterval(()=>{refresh();count()},30000)
 document.addEventListener('visibilitychange',()=>{keys.clear();paintScreen();if(!document.hidden)refresh()})
 addEventListener('pagehide',()=>{if(ws)disconnect()})
 }
}
