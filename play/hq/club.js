import {nearby} from '../nearby.js?v=club1'
import {radio} from './fm.js?v=1'
const $=id=>document.getElementById(id)
const {token,api,esc,login}=window.MF
const roof=new URLSearchParams(location.search).get('deck')==='roof',space=roof?'maxi-terrace':'maxi-club'
const me={id:0,x:0,z:3.65,tx:0,tz:3.65,avatar:0},others=new Map(),muted=new Set(),lines=[]
const sheet=$('sheet'),page=$('content'),owner=token()
const labelGame={says:'MAXI Says',circuit:'Party Circuit',gp:'Grand Prix',race:'Sprints'}
let socket,joining=false,crew=[],ready=[],game='circuit',mode='',stage,skins,lastMove=0,moveTimer,timeout,offer=0,unread=false,skinAt=0
const paths={
 down:'M5 9l7 7 7-7',next:'M9 5l7 7-7 7',close:'M5 5l14 14M19 5L5 19',
 audio:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
 shirt:'M8 3a4 4 0 0 0 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6z',
 people:'M15 21v-2a6 5 0 0 0-12 0v2M9 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4a4 4 0 0 1 0 7m1 3q5 1 5 7',
 chat:'M3 5q0-2 2-2h14q2 0 2 2v11q0 2-2 2H9l-6 4zM8 9h8m-8 4h5',
 pad:'M7 5h10q3 0 4 5l1 7q-.2 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-7q1-5 4-5M6 11h4m-2-2v4m7-1h.3m2-3h.3',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0m-7 7v5M9 22h6',
 mute:'M3 3l18 18M9 4a3 3 0 0 1 6 1v5M9 9v2a3 3 0 0 0 4 3M5 10a7 7 0 0 0 11 6m3-6v2m-7 5v5M9 22h6',
 copy:'M8 8h13v13H8zM3 15V3h12'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('i[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
$('plate').src='hq/'+(roof?'roof':'lounge')+'.webp'
$('place').textContent=roof?'Rooftop':'Lounge'
document.body.classList.toggle('roof',roof)
for(let i=0;i<12;i++){
 const e=document.createElement('u')
 e.style.cssText='left:'+i*8+'%;animation-delay:-'+i*.427+'s;animation-duration:'+(1+i%5*.22)+'s'
 $('sparks').append(e)
}
function notice(text){
 clearTimeout(timeout)
 const toast=$('toast')
 const host=sheet.open?$('cap'):document.body
 host.append(toast);toast.hidden=false;toast.textContent=text
 timeout=setTimeout(()=>toast.hidden=true,3400)
}
radio($('radio'),notice)
function open(key,title,html){
 mode=key;sheet.dataset.page=key;$('title').textContent=title;page.innerHTML=html
 $('toast').hidden=true
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
function close(){sheet.close();mode=''}
$('close').onclick=close
sheet.onclose=()=>{if(!sheet.open)mode=''}
sheet.onclick=e=>{if(e.target===sheet)close()}
function item(id,name,desc='',href='',css=''){
 const tag=href?'a':'button'
 return '<'+tag+' class="'+css+'" id="'+id+'" '+(href?'href="'+href+'"':'')+'><span>'+esc(name)+(desc?'<small>'+esc(desc)+'</small>':'')+'</span>'+icon('next')+'</'+tag+'>'
}
const button=(id,label,cls='')=>'<button id="'+id+'" class="'+cls+'">'+esc(label)+'</button>'
const row=(...args)=>'<div class="row">'+args.join('')+'</div>'
// Keep the lobby and its active sheet intact until the player chooses to leave.
const gate=document.createElement('dialog')
gate.id='departure';gate.setAttribute('aria-labelledby','destination')
document.body.append(gate)
const gamesInfo={
 says:'Take turns calling moves. Watch for memory, reverse and speed rounds. Freeze on a fake. Three mistakes and you’re out.',
 gp:'Race two laps each at Maxi Mart, STUCK and Bitcoin Mountain. Place higher to score for your team.',
 circuit:'Play seven team challenges. Move, dash and outscore the other side across the arenas.',
 race:'Three 20-second sprints. Steer left and right to push your team’s total distance higher.'
}
function preview(title,detail,go,cta='Open '+title,kind='Leave HQ'){
 const current=roof?'Rooftop':'Lounge'
 const warning=crew.length?'You’ll leave your party and disconnect from lobby chat and voice.':me.id?'You’ll leave this lobby and disconnect from chat and voice.':'You’ll leave the '+current+' when you continue.'
 gate.innerHTML='<small>'+esc(kind)+'</small><h2 id="destination">'+esc(title)+'</h2><p>'+esc(detail)+'</p><p class="warning">'+esc(warning)+'</p>'+
  button('proceed',cta,'primary')+button('stay','Stay in '+current)
 const submit=$('proceed')
 // A double tap on a game must not also activate its launch button.
 submit.disabled=true;setTimeout(()=>submit.disabled=false,400)
 $('stay').onclick=()=>gate.close()
 submit.onclick=()=>{gate.close();go()}
 gate.onclick=e=>{
  if(e.target!==gate)return
  const r=gate.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)gate.close()
 }
 gate.showModal();$('stay').focus({preventScroll:true})
}
function destination(a){
 const info={
  brand:['The Floor','Return to the Maxi Friends social feed.'],
  bull:['Bull Run','Drive an RC car through Times Square or Hollywood. Pick Battle Run, Stampede, Circuit or Explore.','Local · No World XP'],
  cars:['Bull Run','Choose your driver, RC car and course in the garage.','Local · No World XP'],
  says:['MAXI Says',gamesInfo.says,'2–16 online · Solo practice'],
  peak:['Ascent','Climb the mountain, gather supplies and visit camps. Sign in to save your progress.','World · Exploration'],
  couch:['Local arcade','Choose a map or a series to play solo or with a second player on this device.','Local · No World XP'],
  prix:['Grand Prix',gamesInfo.gp,'Online · 2–4 players'],
  localPrix:['Grand Prix',gamesInfo.gp,'Local · No World XP'],
  host:['Private room','Select a series and share the invitation with friends.','Online · 2–4 players'],
  public:['Public room','Choose a series. Other players can find and join this room.','Online · 2–4 players'],
  rooms:['Game rooms','Browse active matches, enter a room code or watch a public game.'],
  lobbies:['Game rooms','Browse active matches, enter a room code or watch a public game.'],
  profile:['Player profile','Open the player’s public Maxi Friends profile.'],
  recent:['World XP','Review your recent matches and online rewards.'],
  other:[roof?'Lounge':'Rooftop',roof?'The main lobby, arcade and racing garage.':'Visit the outdoor lounge and listen to MAXI FM.','Switch lobby']
 }
 for(const k of ['circuit','gp','race'])info['team'+k]=[labelGame[k],gamesInfo[k],'Quick play · 2–4 online']
 const [title,description,kind]=info[a.id]||[a.querySelector('span')?.firstChild.textContent,a.querySelector('small')?.textContent||'Open this destination.']
 preview(title,description,()=>location.assign(a.href),undefined,kind)
}
document.addEventListener('click',e=>{
 const a=e.target.closest('#brand,#sheet a[href]')
 if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
 e.preventDefault();destination(a)
})

function ask(){
 if(me.id)return session()
 open('entry','Join the lobby',"<p>Other players here will see your character and public profile name. Walk up to chat, or invite up to three people into a party. Your microphone starts off.</p>"+button('enterHQ',token()?'Go online':'Sign in to join','primary')+button('solo','Keep exploring solo'))
 $('solo').onclick=close
 $('enterHQ').onclick=()=>{close();if(!token())preview('Sign in','Continue to your Maxi Friends account to join a live lobby.',login,'Sign in');else join()}
}
function session(){
 open('session','In the '+(roof?'rooftop lobby':'lounge'),'<p>'+ (1+others.size)+' / 20 players here</p>'+item('directory','Players & party')+item('recent','My games & World XP','','?lobby=recent')+button('exit','Leave online lobby','warn'))
 $('directory').onclick=party
 $('exit').onclick=()=>preview('Go solo','You can still walk around HQ.',()=>{close();leave();notice('Exploring solo')},'Leave online lobby','Go offline')
}
$('access').onclick=ask
function places(){
 open('places','MAXI HQ',item('other',roof?'Lounge':'Rooftop',roof?'Arcade, garage and main lobby':'City lights, firepit and MAXI FM','hq/'+(roof?'':'?deck=roof'))+
 item('gameList','Arcade','All games & active rooms')+item('cars','Garage','Bull Run · RC racing','bull-run/')+
 item('prices','Markets','Market pulse & watchlist','/markets/')+item('plaza','Plaza','Meet up in MAXI World','?plaza=1')+item('desk','My office','Daily briefing & career','/shift/')+
 '<p>Tap the floor or use WASD to walk. Tap a character for player options. Changing rooms leaves your current lobby and party.</p>')
 $('gameList').onclick=games
}
$('location').onclick=places
function games(){
 open('games','Games','<small>Preview a game before leaving HQ</small>'+item('says','MAXI Says','Follow calls or freeze · 2–16 online or solo','says/')+item('bull','Bull Run','RC racing · Local vs AI','bull-run/')+item('quick','Team games','Party Circuit, Grand Prix & Sprints · 2–4 online')+
 item('lobbies','Browse rooms','Join, spectate or enter a code','?lobby=rooms')+
 item('peak','Ascent','Mountain expedition · Saved progress','ascent/')+
 item('couch','Local arcade','Solo or two players on one device','?lobby=practice')+
 row(button('ranks','Weekly ranks'),button('recent','World XP'))+
 '<p>Only qualifying online matches earn World XP. Local games are free play.</p>')
 $('quick').onclick=()=>online()
 $('ranks').onclick=()=>preview('Weekly ranks','View this week’s online standings.',()=>location.assign('/play/?lobby=weekly'))
 $('recent').onclick=()=>preview('World XP','Review your recent matches and online rewards.',()=>token()?location.assign('/play/?lobby=recent'):login())
}
$('games').onclick=games
function online(){
 open('online','Team games',Object.keys(gamesInfo).filter(k=>k!=='says').map(k=>item('team'+k,labelGame[k],gamesInfo[k],'?lobby=quick&game='+k)).join('')+item('together',crew.length?'My party':'Party up','Invite people in this lobby')+

 item('host','Create private room','Invite friends by code or link','?lobby=private')+
 item('public','Host public room','Anyone can request an open seat','?lobby=public')+
 '<p>Online series include Party Circuit, Sprints and Grand Prix. Two players must each complete three active rounds and stay through the finish to earn World XP.</p>')
 $('together').onclick=party
}
function visit(key){
 if(key==='market')return preview('Markets','Check the market pulse and your watchlist.',()=>location.assign('/markets/'))
 if(key==='fm')return $('radio').click()
 if(key==='arcade')return games()
 if(key==='garage')return open('car','Garage',item('bull','Bull Run','Battle, Stampede, Circuit and Explore','bull-run/')+item('prix','Grand Prix','Three tracks · Online','?lobby=quick&game=gp')+item('localPrix','Grand Prix','Local racing','?arena=gp'))
 const dest=key==='roof'?'Rooftop':'Lounge'
 preview(dest,roof?'Return to the main lobby and arcade.':'Visit the outdoor lounge and listen to MAXI FM.',()=>location.assign('/play/hq/'+(roof?'':'?deck=roof')),'Enter '+dest,'Switch lobby')
}
function closet(){
 if(!skins)return notice('Loading your characters…')
 open('closet','Choose your MF','<div class="pick">'+skins.list().map(({d,i})=>button('skin'+i,d.name,me.avatar===i?'selected':'')).join('')+'</div>')
 for(const {i} of skins.list())$('skin'+i).onclick=()=>{
  if(me.id&&Date.now()-skinAt<1300)return notice('Give it a second before switching again.')
  if(i===2&&owner!==token())return location.reload()
  localStorage.setItem('world.skin',i);localStorage.setItem('bull.driver',i)
  if(me.id){skinAt=Date.now();send({type:'skin',avatar:i})}
  me.avatar=i;stage?.add(me);close();update()
 }
}
$('closet').onclick=closet
function person(p){
 if(p===me)return closet()
 if(!others.has(p.id))return
 const invite=(!crew.length||crew[0]===me.id)&&crew.length<4&&!crew.includes(p.id)
 open('person',p.name,'<p>'+esc(window.cast[window.originalSkin(p.avatar)].name)+'</p>'+
 (invite?button('invite','Invite to party','primary'):'')+
 (p.public?item('profile','View profile','','/people/'+p.id):'')+
 row(button('quiet',muted.has(p.id)?'Unmute':'Mute'),button('flag','Report'),button('block','Block','warn')))
 if(invite)$('invite').onclick=()=>{
  if(!crew.length)send({type:'createCrew',game})
  send({type:'invite',peer:p.id});close()
 }
 $('quiet').onclick=()=>{
  if(muted.has(p.id))muted.delete(p.id)
  else{muted.add(p.id);voice.forget(p.id);stage?.bubble(p,'')}
  close()
 }
 $('flag').onclick=async()=>{
  const reason=prompt('What happened?')?.trim()
  if(!reason)return
  try{await api('/world/report',{peer:p.id,code:'HQ',reason});close();notice('Report received.')}catch(e){notice(e.message)}
 }
 $('block').onclick=async()=>{
  if(!confirm('Block this player in MAXI World?'))return
  try{await api('/world/block',{peer:p.id});close();notice('Player blocked.')}catch(e){notice(e.message)}
 }
}
function party(){
 if(!me.id)return ask()
 const lead=crew[0]===me.id,here=[me,...others.values()]
 open('party',crew.length?'My party · '+crew.length+'/4':'Players here · '+here.length,
  (crew.length?'<div class="row">'+Object.entries(labelGame).map(([k,name])=>'<button data-game="'+k+'" class="'+(k===game?'selected':'')+'" '+(!lead?'disabled':'')+'>'+name+'</button>').join('')+'</div>'+
  '<p class="gameNote"><b>'+labelGame[game]+'</b> · '+gamesInfo[game]+' Ready up to leave HQ together when the host starts.</p>'+
  crew.map(id=>'<div class="member"><b>'+esc(id===me.id?'You':others.get(id)?.name||'Player')+'</b><small>'+(crew[0]===id?'Host · ':'')+(ready.includes(id)?'Ready':'Waiting')+'</small></div>').join('')+
  (crew.length>1?button('ready',ready.includes(me.id)?'Cancel ready':'Ready for '+labelGame[game],ready.includes(me.id)?'selected':'primary'):'')+
  (lead&&crew.length>=2&&ready.length===crew.length?button('launch','Enter '+labelGame[game]+' together','primary'):'')+
  button('disband','Leave party'):'')+
  (others.size?'<small>Lobby · Tap a player</small>':'<p>You’re here first. Share this lobby link to meet friends here.</p>')+
  [...others.values()].map(p=>item('p'+p.id,p.name,window.cast[window.originalSkin(p.avatar)].name)).join('')+
  button('copy','Copy lobby link')+item('rooms','Browse game rooms','','?lobby=rooms'))
 for(const p of others.values())$('p'+p.id).onclick=()=>person(p)
 $('copy').onclick=async()=>{
  const url=location.origin+'/play/hq/'+(roof?'?deck=roof':'')
  try{await navigator.clipboard.writeText(url);notice('Lobby link copied')}catch{prompt('Copy lobby link',url)}
 }
 if(!crew.length)return
 page.querySelectorAll('[data-game]').forEach(el=>el.onclick=()=>send({type:'choose',game:el.dataset.game}))
 if($('ready'))$('ready').onclick=()=>send({type:'confirm',game,on:!ready.includes(me.id)})
 if($('launch'))$('launch').onclick=()=>send({type:'launch',game})
 $('disband').onclick=()=>{if(confirm('Leave the party and stay in this lobby?'))send({type:'leaveCrew'})}
}
$('party').onclick=party
function invitation(id,out){
 offer=id
 const el=$('invitation');el.hidden=!id
 if(!id)return
 close()
 el.innerHTML='<span>'+esc(others.get(id)?.name||'Player')+(out?' · Invite sent':' invited you to a party')+'</span>'+(out?'':button('accept','Join'))+button('decline',out?'Cancel':'Pass')
 if(!out)$('accept').onclick=()=>send({type:'accept',peer:id})
 $('decline').onclick=()=>send({type:'decline',peer:id})
}
function paintLog(){
 const target=$('log')
 if(!target)return
 target.innerHTML=lines.filter(l=>!muted.has(l.id)).map(l=>'<p><button data-author="'+l.id+'"><b>'+esc(l.name)+'</b></button>'+esc(l.text)+'</p>').join('')||'<p>Say hi to the lobby. Only people here now can see new messages.</p>'
 target.querySelectorAll('button').forEach(el=>el.onclick=()=>{const p=others.get(+el.dataset.author);if(p)person(p)})
 target.scrollTop=target.scrollHeight
}
function chat(){
 if(!me.id)return ask()
 unread=false;update()
 open('chat','Lobby chat','<div id="log" aria-live="polite"></div><form id="say"><input id="message" autocomplete="off" maxlength="100" required placeholder="Say something…" aria-label="Message"><button class="primary">Send</button></form>')
 paintLog()
 $('say').onsubmit=e=>{
  e.preventDefault()
  const input=$('message'),text=input.value.trim()
  if(!text)return
  send({type:'say',text});input.value='';input.focus()
  const b=$('say').querySelector('button');b.disabled=true;setTimeout(()=>b.disabled=false,1150)
 }
}
$('chat').onclick=chat
function send(data){if(socket?.readyState===1)socket.send(JSON.stringify(data))}
const voice=nearby({send,me,people:others,muted,notice,renderButton:(b,on)=>{
 b.innerHTML=icon(on?'mic':'mute')+'<span>'+(on?'Mic on':'Voice')+'</span>'
 b.setAttribute('aria-pressed',String(on))
}})
function update(){
 $('access').classList.toggle('on',!!me.id);$('access').disabled=joining
 $('access').querySelector('span').textContent=joining?'Joining…':me.id?others.size+1+' online':'Join lobby'
 $('who').textContent=window.cast[window.originalSkin(me.avatar)].name
 $('closet').setAttribute('aria-label','Character · '+$('who').textContent)
 $('party').querySelector('span').textContent=crew.length?'Party '+crew.length:'Party'
 $('party').classList.toggle('on',crew.length>0)
 $('chat').classList.toggle('unread',unread)
 voice.update()
 if(sheet.open&&mode==='party'&&me.id)party()
}
function arrive(data){
 const p=others.get(data.id)||{}
 Object.assign(p,data);others.set(p.id,p);stage?.add(p)
}
function depart(id){
 const p=others.get(id)
 if(!p)return
 stage?.remove(p);others.delete(id);voice.forget(id)
 if(offer===id)invitation(0)
 for(let i=lines.length-1;i>=0;i--)if(lines[i].id===id)lines.splice(i,1)
 if(mode==='chat')paintLog()
}
function leave(){
 gate.close()
 clearTimeout(moveTimer)
 voice.stop();send({type:'leave'})
 const old=socket;socket=null;old?.close()
 joining=false;me.id=0;crew=[];ready=[];lines.length=0;unread=false
 invitation(0);close()
 for(const id of others.keys())depart(id)
 update()
}
function message(m){
 switch(m.type){
  case 'welcome':
   joining=false
   Object.assign(me,m.people[0],{name:'You'})
   stage?.add(me);m.people.slice(1).forEach(arrive)
   notice('Online · Tap a player to party up')
   break
  case 'arrived':arrive(m.person);break
  case 'gone':depart(m.id);break
  case 'walk':if(others.has(m.id))Object.assign(others.get(m.id),m);return
  case 'say':{
   const p=m.id===me.id?me:others.get(m.id)
   if(!p||muted.has(m.id))return
   lines.push({name:p.name,id:p.id,text:m.text})
   if(lines.length>60)lines.shift()
   stage?.bubble(p,m.text)
   if(mode==='chat'&&sheet.open)paintLog()
   else if(m.id!==me.id)unread=true
   break
  }
  case 'audio':voice.play(m);if(!muted.has(m.id)&&others.has(m.id))stage?.talk(others.get(m.id));return
  case 'crew':{
   const fresh=m.ids.length>crew.length
   crew=m.ids;game=m.game||'circuit';ready=m.ready||[]
   if(fresh&&crew.length>1&&mode!=='chat')party()
   break
  }
  case 'offer':if(muted.has(m.from))send({type:'decline',peer:m.from});else invitation(m.from,false);return
  case 'waiting':invitation(m.for,true);return
  case 'cancelled':invitation(0);return
  case 'notice':notice(m.text);return
  case 'party':
   if(m.says){
    sessionStorage.setItem('says.party',m.code)
    leave();location.assign('/play/says/?room='+m.code);return
   }
   sessionStorage.setItem('plaza.party',m.code);sessionStorage.setItem('hq.ready',m.code)
   leave();location.assign('/play/?party='+m.code);return
  default:return
 }
 update()
}
async function join(){
 if(me.id||joining)return
 if(owner!==token())return location.reload()
 joining=true;update()
 try{
  const {key}=await api('/world/enter',{mode:'plaza',space,avatar:me.avatar})
  if(!joining||owner!==token())return leave()
  const ws=socket=new WebSocket('wss://maxi-friends-beta.foolyonsol.workers.dev/world/socket',['maxi',key])
  setTimeout(()=>{if(socket===ws&&joining)ws.close()},9500)
  ws.onmessage=e=>{if(socket===ws)message(JSON.parse(e.data))}
  ws.onclose=e=>{if(ws===socket){leave();notice(e.reason||'Disconnected. Tap Join lobby to reconnect.')}}
 }catch(e){leave();notice(e.message)}
}
function move(x,z){
 if(Math.abs(x-me.tx)+Math.abs(z-me.tz)<.005)return
 me.tx=x;me.tz=z
 if(!me.id)return
 clearTimeout(moveTimer)
 const flush=()=>{lastMove=performance.now();send({type:'walk',x:me.tx,z:me.tz})}
 if(performance.now()-lastMove>=92)flush()
 else moveTimer=setTimeout(flush,95-(performance.now()-lastMove))
}
setInterval(()=>{
 if(owner!==token()){leave();location.reload();return}
 if(me.id)send({type:'ping'})
},11000)
addEventListener('storage',()=>{if(owner!==token()){leave();location.reload()}})
addEventListener('pagehide',leave)
async function markets(){
 if(document.hidden)return
 const el=$('ticker')
 try{
  const {assets,stale,updatedAt}=await api('/market/overview')
  const data=assets.filter(x=>['BTC','ETH','SOL'].includes(x.symbol)&&Number.isFinite(x.change24h)&&Math.abs(Date.now()-Date.parse(x.providerUpdatedAt||updatedAt))<900000)
  el.innerHTML=data.map(x=>x.symbol+'<em class="'+(x.change24h<0?'red':'')+'">'+(x.change24h>=0?'+':'')+x.change24h.toFixed(2)+'%</em>').join('')
  el.hidden=stale||!data.length
 }catch{el.hidden=true}
}
markets();setInterval(markets,60000)
update()
const floor=import('./scene.js?v=2').catch(()=>null)
skins=await window.availableSkins()
if(!joining&&!me.id)me.avatar=skins.current()
update()
try{
 stage=(await floor).createFloor({me,roof,move,person,visit,notice})
 for(const p of others.values())stage.add(p)
}catch(e){console.warn(e);$('tip').textContent='3D unavailable · Use Games or Party below'}
