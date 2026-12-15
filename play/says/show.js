import {moves,required,newGame,input,advanceGame,standings,snapshot} from './rules.js?v=2'
import {nearby} from '../nearby.js?v=show1'

const $=id=>document.getElementById(id),{api,token,esc,login}=window.MF
const owner=token(),sheet=$('sheet'),content=$('content'),params=new URLSearchParams(location.search)
const url='wss://maxi-friends-beta.foolyonsol.workers.dev/world/socket'
const roomCode=/^[A-Z0-9]{6}$/
const icons=[
 'M12 3a2 2 0 1 0 .01 0M4 5l5 5h6l5-5M12 10v5l-5 5M12 15l5 5',
 'M14 8a2 2 0 1 0 .01 0M10 11l-3 5h7l-2 5m-2-10 6 4 3-1M7 4h14',
 'M8 5a2 2 0 1 0 .01 0M4 15v-2q0-3 4-3h4l4-5M8 10v10m-3 0 3-5 3 5m6-11q3-1 3-5',
 'M20 9A8 8 0 1 0 20 16M20 4v5h-5M12 9v6m-3-3h6'
]
const svg=d=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
const btn=(id,label,cls='')=>'<button id="'+id+'" class="'+cls+'">'+esc(label)+'</button>'
const me={id:0,x:0,z:0},others=new Map(),muted=new Set(),log=[]
let skins,skin=0,stage,room,g,practice,slot=0,ws,revision=0,view='',onAir=false,action=-1,real=true,end=0,phaseKey='',toastId,auto='',tall,loading=false
let taps=[],acknowledged=0,resumeSteps
const local=()=>!!practice
const self=()=>g?.seats.find(s=>s.slot===slot)
const watching=()=>slot<0
const person=i=>room?.players[i]
const name=i=>i===-1?'House':i===slot?'You':person(i)?.name||'Player '+(i+1)
function show(id,yes){$(id).hidden=!yes}
function toast(text){
 if(sheet.open){$('note').textContent=text;return}
 clearTimeout(toastId);$('flash').textContent=text;show('flash',true)
 toastId=setTimeout(()=>show('flash',false),2950)
}
function panel(id,title,html){
 view=id;$('title').textContent=title;content.innerHTML=html;$('note').textContent=''
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
function close(){sheet.close();view=''}
$('close').onclick=close
sheet.onclick=e=>{if(e.target===sheet)close()}
sheet.onclose=()=>{if(!sheet.open)view=''}
function layout(){
 const w=document.body.clientWidth,h=document.body.clientHeight
 tall=matchMedia('(max-aspect-ratio:4/5)').matches
 const a=tall?.5:1672/941
 const field=Math.min(h,Math.max(h*(tall?.89:.81),w/a))
 $('set').style.setProperty('--w',Math.max(Math.min(w,field*a*1.12),field*a)+'px')
 $('set').style.setProperty('--h',field+'px')
 cast()
}
function display(top,main,sub='',tone=''){
 const el=$('display')
 el.className=tone
 el.innerHTML=(top?'<small>'+esc(top)+'</small>':'')+'<b class="'+(main.length>8?'long':'')+'">'+esc(main)+'</b>'+(sub?'<em>'+esc(sub)+'</em>':'')
}
function cast(){
 if(!stage)return
 if(!room){
  const ids=[skin,...[1,7,0,3,14,6].filter(i=>i!==skin)].slice(0,tall?3:5)
  stage(ids.map((avatar,slot)=>({slot,avatar})));return
 }
 const list=[]
 const add=i=>{if(i>=0&&person(i)&&!list.includes(i))list.push(i)}
 const ranks=g?standings(g):room.players.map((p,slot)=>({slot})).filter(s=>person(s.slot))
 if(g?.phase==='end')g.winners.forEach(add)
 if(!g||self()?.lives||self()?.ok!=null||g.phase==='reveal'&&g.caller===slot)add(slot)
 if(g?.phase!=="end")add(g?.caller)
 ranks.filter(s=>s.lives!==0&&!s.left).forEach(s=>add(s.slot))
 if(g?.phase==="reveal")ranks.filter(s=>s.ok!=null).forEach(s=>add(s.slot))
 if(g?.phase==="end")ranks.forEach(s=>add(s.slot))
 stage(list.slice(0,tall?3:5).map(i=>{
  const s=g?.seats.find(p=>p.slot===i)
  const hero=i===slot,host=g?.caller===i,reveal=g?.phase==='reveal'
  let label=name(i),style='',move=-1
  if(g?.phase==='end'){
   if(g.winners.includes(i)){label='★ '+label;move=2;style='host'}
  }else if(reveal){
   const ok=host?g.manual:s?.ok
   style=ok?'good':'bad';label=s?.lives===0?'Out':ok?'+'+s.delta:'−1 life'
   if(!ok)move=4
   else if(host)move=2
   else if(!hero)move=s.move??-1
  }else if(host){label=hero?'Caller':'◆ '+label;style='host'}
  else if(hero&&action>=0&&g?.phase==='act')move=action
  else if(s&&!s.lives)label='Out'
  return {slot:i,avatar:window.originalSkin(room.roster[i]),label,style,move,action:move<0?'':g.number+'-'+g.phase+'-'+(hero?taps.length:0),sequence:reveal&&s.ok&&!hero?s.answers:null}
 }))
}
let audio
function sound(on){
 onAir=on
 $('sound').innerHTML=svg('M3 9h4l5-4v14l-5-4H3z'+(on?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6'))
 $('sound').setAttribute('aria-label',on?'Mute sound':'Enable sound')
 $('sound').setAttribute('aria-pressed',String(on))
}
function tone(freq,dt=.15,delay=0){
 if(!audio||!onAir||document.hidden)return
 const t=audio.currentTime+delay,o=audio.createOscillator(),gain=audio.createGain()
 o.frequency.value=freq;o.type='triangle';gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.125,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+dt)
 o.connect(gain).connect(audio.destination);o.start(t);o.stop(t+dt)
}
$('sound').onclick=async()=>{
 try{audio??=new AudioContext();await audio.resume();sound(!onAir);tone(520);tone(780,.22,.09)}
 catch{sound(false);toast('Audio unavailable.')}
}
sound(false)
$('how').onclick=()=>panel('rules','Read the call',`
<p><b>MAXI says jump</b> means tap Jump. <b>Jump</b> on its own is a fake. Keep your hands off the controls until time runs out.</p>
<p>A double or triple takes two or three taps, left to right. <b>Reverse</b> goes right to left. <b>Rush</b> gives you one quick move. For <b>Memory</b>, study the sequence, then replay it only if MAXI says. Every tap locks in. A fake means skip the entire sequence. Use keys 1–4 on desktop. Three mistakes knock you out. The last player standing wins. At the final bell, most lives wins, then points.</p>
<p>Earn 100 points for a correct response plus 35 per extra move on real calls and up to 40 for speed. A streak of three doubles your points. Longer sequences give you extra time.</p>
<p><b>Calling online</b> · Choose MAXI says or Fake out, then tap the requested number of moves. You score 50 points plus up to 90 for fooling the room. Miss your turn and you lose a life. You can bluff twice in a row.</p>
<p>Online World XP requires two players who each actively call or answer three times and stay through the finish. Practice is local with no XP. The screen always decides the call.</p>`+btn('got','Got it','gold'))
$('how').addEventListener('click',()=>$('got').onclick=close)
$('skin').onclick=()=>{
 if(!skins)return
 panel('skin','Choose your MF','<div class="pick">'+skins.list().map(({d,i})=>btn('skin'+i,d.name,i===skin?'gold':'')).join('')+'</div>')
 for(const {i} of skins.list())$('skin'+i).onclick=()=>{
  if(token()!==owner)return location.reload()
  skin=i;localStorage.setItem('world.skin',i);close();home()
 }
}
function home(){
 close();room=g=practice=null;slot=0;phaseKey='';action=-1;auto=''
 $('set').dataset.rule=''
 $('display').className=''
 $('display').innerHTML='<b class="logo">MAXI<span>SAYS</span></b>'
 for(const id of ['pad','mine','wait','timer','leave','people'])show(id,false)
 show('home',true);show('hq',true);show('how',true);show('skin',!!skins)
 $('skin').textContent=window.cast[skin].name+'  ›'
 cast()
}
function send(m){if(ws?.readyState===1)ws.send(JSON.stringify(m))}
const voice=nearby({me,people:others,send,notice:toast,muted,
 voicePrompt:'Enable room voice? Other opted-in players can hear you in the lobby and at results. During play, only the caller can speak. Tap Mic on to stop.',
 voiceHint:'Room voice on · Only the caller speaks during play',
 canTalk:()=>!g||g.phase==='end'||g.caller===slot,
 renderButton:(b,on)=>{b.textContent=on?'Mic on':'Voice'}
})
function exit(){
 revision++;loading=false;resumeSteps=null;voice.stop();me.id=0;voice.update();send({type:'leave'})
 const prev=ws;ws=null;prev?.close();others.clear();log.length=0;muted.clear()
 history.replaceState(null,'','/play/says/')
 home()
}
$('leave').onclick=()=>{
 if(!watching()&&g&&g.phase!=='end'&&!confirm('Leave this match? Your score will be lost.'))return
 exit()
}
addEventListener('pagehide',()=>{if(ws)exit()})
addEventListener('storage',()=>{if(owner!==token()){exit();location.reload()}})
function copy(){
 const link=location.origin+'/play/says/?room='+room.code
 navigator.clipboard?.writeText(link).then(()=>toast('Invite copied')).catch(()=>prompt('Copy invite',link))
 if(!navigator.clipboard)prompt('Copy invite',link)
}
function playerMenu(p){
 if(!p||local()||p.id===me.id||watching())return
 panel('person',p.name,btn('mutePlayer',muted.has(p.id)?'Unmute':'Mute')+btn('report','Report')+btn('block','Block')+btn('back','Back to room'))
 $('mutePlayer').onclick=()=>{
  if(muted.has(p.id))muted.delete(p.id)
  else{muted.add(p.id);voice.forget(p.id)}
  players()
 }
 $('back').onclick=players
 for(const op of ['block','report'])$(op).onclick=async()=>{
  const reason=op==='report'?prompt('What happened?')?.trim():''
  if(op==='report'&&!reason||op==='block'&&!confirm('Block this player and leave the room?'))return
  try{
   await api('/world/'+op,{peer:p.id,code:room.code,reason})
   if(op==='block'){exit();toast('Player blocked.')}
   else{players();toast('Report received.')}
  }catch(e){toast(e.message)}
 }
}
function transcript(){
 if(!$('transcript'))return
 const logEl=$('transcript')
 logEl.innerHTML=log.filter(m=>!muted.has(m.id)).map(m=>'<p><b>'+esc(m.name)+'</b>'+esc(m.text)+'</p>').join('')
 logEl.scrollTop=logEl.scrollHeight
}
function roster(){
 if(!$('roster')||!room)return
 const rows=g?standings(g):room.players.map((_,slot)=>({slot}))
 $('roster').innerHTML=rows.filter(s=>person(s.slot)).map(s=>{
  const p=person(s.slot),status=!p.online?'Away':g?s.lives+' ♥ · '+s.points:p.ready?'Ready':'Waiting'
  return '<button data-seat="'+s.slot+'"><span>'+esc(name(s.slot))+'</span><b>'+status+'</b></button>'
 }).join('')
 $('roster').querySelectorAll('button').forEach(b=>b.onclick=()=>playerMenu(person(+b.dataset.seat)))
}
function players(){
 if(!room)return
 panel('people',watching()?'Standings':local()?'Practice scores':'Room '+room.code,(watching()||local()?'':'<div id="transcript"></div><form id="say"><input id="message" aria-label="Message" placeholder="Room chat" maxlength="120" required autocomplete="off"><button>Send</button></form>')+'<div id="roster"></div>')
 $('people').textContent=local()||watching()?'Scores':'Room'
 if($('say'))$('say').onsubmit=e=>{
  e.preventDefault()
  const text=$('message').value.trim()
  if(text)send({type:'chat',text})
  $('message').value=''
 }
 roster();transcript()
}
$('people').onclick=players
function rooms(){
 panel('rooms','Find a show',btn('host','Create private room','gold')+btn('public','Host public room')+
 '<form id="join"><input id="code" placeholder="Room code" maxlength="6" required pattern="[A-Za-z0-9]{6}" autocomplete="off" aria-label="Room code"><button>Join</button></form><small>Public shows</small><div id="browser">Checking rooms…</div>')
 $('host').onclick=()=>connect('private')
 $('public').onclick=()=>connect('public')
 $('join').onsubmit=e=>{e.preventDefault();connect('join',$('code').value.toUpperCase())}
 const el=$('browser')
 async function refresh(){
  try{
   const list=(await api('/world/list')).rooms.filter(r=>r.says)
   if(!el.isConnected)return
   el.innerHTML=list.map(r=>'<button data-code="'+r.code+'" '+(r.phase==='lobby'&&!r.join?'disabled':'')+'><span>'+r.code+' · '+r.count+'/'+r.capacity+'</span><b>'+(r.join?'Join':r.phase==='lobby'?'Full':'Watch')+'</b></button>').join('')||'<p>No public shows right now. Host one or play a practice round.</p>'
   el.querySelectorAll('button').forEach(b=>b.onclick=()=>connect(list.find(r=>r.code===b.dataset.code).join?'join':'watch',b.dataset.code))
  }catch{el.textContent='Rooms unavailable. Retrying…'}
  if(el.isConnected&&sheet.open)setTimeout(()=>{if(el.isConnected&&sheet.open)refresh()},5500)
 }
 refresh()
}
$('rooms').onclick=rooms
$('quick').onclick=()=>connect('quick')
function enterUI(){
 close()
 for(const id of ['home','hq','skin','flash','pad','mine','timer'])show(id,false)
 show('leave',true);show('wait',true);show('people',false)
 display('MAXI Says','Joining');$('wait').textContent='Connecting to the stage…'
}
async function connect(mode,code='',retry=0){
 if(mode!=='watch'&&!token())return login()
 if(owner!==token())return location.reload()
 const id=++revision
 loading=true;enterUI()
 if(mode==='watch')slot=-1
 try{
  const {key}=await api('/world/enter',{mode,code,says:true,avatar:skin})
  if(id!==revision)return
  const socket=ws=new WebSocket(url,['maxi',key])
  const stop=setTimeout(()=>{if(ws===socket&&loading)socket.close()},10000)
  socket.onmessage=e=>{
   if(id!==revision)return
   const m=JSON.parse(e.data)
   if(m.type==='seat'){slot=m.slot;code=m.code}
   if(m.type==='room'){
    clearTimeout(stop);loading=false;room=m;g=m.show
    me.id=person(slot)?.id||0
    others.clear()
    if(!watching())m.players.forEach((p,i)=>{if(p&&i!==slot)others.set(p.id,{...p,x:0,z:0})})
    voice.update();draw(m.left)
    if(auto&&m.code===auto&&m.private&&m.phase==='lobby'&&!person(slot)?.ready){
     auto='';send({type:'ready'})
    }
   }
   if(m.type==='resumeSteps')resumeSteps=m
   if(m.type==='ack'&&m.number===g?.number&&g.phase==='act'){
    acknowledged=Math.max(acknowledged,m.step+1);feedback()
   }
   if(m.type==='audio')voice.play(m)
   if(m.type==='chat'){
    const p=person(m.slot)
    if(!p||muted.has(p.id))return
    log.push({name:p.name,id:p.id,text:m.text});if(log.length>40)log.shift()
    if(view==='people')transcript()
    else $('people').textContent='Room •'
   }
  }
  socket.onclose=e=>{
   clearTimeout(stop)
   if(id!==revision)return
   voice.stop()
   if(code&&!watching()&&e.code!==4000&&retry<3){
    const n=revision;toast('Reconnecting…')
    setTimeout(()=>{if(n===revision)connect('resume',code,retry+1)},800+retry*500)
    return
   }
   exit();toast(e.reason||'Room closed. Try joining again.')
  }
 }catch(e){if(id===revision){exit();toast(e.message)}}
}
setInterval(()=>{if(ws)send({type:'ping'})},10000)
function practiceStart(){
 enterUI()
 slot=0;phaseKey='';action=-1
 const ids=[skin,...[1,7,3,14,0].filter(x=>x!==skin)].slice(0,4)
 room={roster:ids,players:ids.map((i,j)=>({name:window.cast[i].name,online:true,slot:j}))}
 practice=newGame([0,1,2,3],performance.now(),true,!sessionStorage.getItem('says.trained'))
 syncPractice()
}
function syncPractice(){
 g=snapshot(practice);draw(practice.until-performance.now())
}
$('local').onclick=practiceStart
function select(flag){
 if(taps.length||!flag&&!g?.allowFake)return
 real=flag
 $('real').setAttribute('aria-pressed',String(real));$('fake').setAttribute('aria-pressed',String(!real))
}
$('real').onclick=()=>select(true);$('fake').onclick=()=>select(false)
const sequenceText=steps=>steps.map(n=>moves[n]).join(' › ')
function feedback(){
 const call=g.caller===slot
 const active=(call?g.phase==='pick':g.phase==='act')&&!watching()&&self()?.lives
 show('chain',!!active&&g.size>1)
 if(!active)return
 const full=taps.length===g.size
 if(g.size>1){
  const slots=Array.from({length:g.size},(_,i)=>{
   const picked=taps[i]!=null
   return '<span class="'+(picked?'hit':i===taps.length?'next':'')+'">'+(picked?moves[taps[i]]:i+1)+'</span>'
  })
  $('chain').innerHTML=slots.join('')
 }
 if(full)$('prompt').textContent=call?'Call locked':acknowledged===g.size?'Answer locked':'Sending…'
 else if(taps.length)$('prompt').textContent='Next move · '+(taps.length+1)+' of '+g.size
}
function choose(move){
 if(!g||taps.length>=g.size||watching()||!self()?.lives||performance.now()>=end||sheet.open||loading)return
 const call=g.phase==='pick'&&g.caller===slot
 if(!call&&(g.phase!=='act'||g.caller===slot))return
 if(!local()&&ws?.readyState!==1)return
 if(call){
  taps.push(move)
  if(taps.length===g.size)send({type:'call',number:g.number,move:taps[0],real,sequence:taps})
 }else{
  const m={type:'answer',number:g.number,move,step:taps.length}
  if(local()){
   if(!input(practice,slot,m,performance.now()))return
   acknowledged++
  }else send(m)
  taps.push(move)
 }
 action=move
 tone(325+move*78)
 buttons();cast()
}
$('moves').innerHTML=moves.map((m,i)=>'<button aria-label="'+m+'">'+svg(icons[i])+m+'<kbd>'+(i+1)+'</kbd></button>').join('')
const controls=[...$('moves').children]
controls.forEach((b,i)=>b.onclick=()=>choose(i))
addEventListener('keydown',e=>{
 if(sheet.open||e.repeat||e.altKey||e.metaKey||e.ctrlKey)return
 if(['1','2','3','4'].includes(e.key))choose(+e.key-1)
 if(g?.phase==='pick'&&g.caller===slot&&e.key.toLowerCase()==='f')select(!real)
})
function buttons(){
 const caller=g.caller===slot,eligible=!watching()&&self()?.lives>0
 const pick=caller&&g.phase==='pick'
 const enabled=eligible&&taps.length<g.size&&(pick||!caller&&g.phase==='act')
 show('mode',pick);show('moves',eligible&&(!caller||pick))
 $('real').disabled=taps.length>0
 $('fake').disabled=!g.allowFake||taps.length>0
 feedback()
 controls.forEach((b,i)=>{b.disabled=!enabled;b.classList.toggle('chosen',action===i)})
}
function draw(ms){
 const phase=g?.phase||'lobby',key=(g?.number||0)+'-'+phase
 const fresh=phaseKey!==key
 if(fresh){
  phaseKey=key;action=-1;taps=[];acknowledged=0;select(true)
  if(phase==='count'||phase==='end')close()
  if(local()&&phase==='reveal'&&g.number===2)sessionStorage.setItem('says.trained','1')
  $('set').dataset.rule=g?.rule||''
  if(phase==='study'){tone(520);tone(650,.2,.15)}
  if(phase==='act'){tone(740);tone(986,.18,.085)}
  else if(phase==='armed')tone(220,.19)
  else if(phase==='reveal')tone(self()?.ok===false?130:530,.38)
  else if(phase==='end')[523,659,784,1046].forEach((n,i)=>tone(n,.52,i*.146))
 }
 if(resumeSteps){
  if(resumeSteps.number===g?.number&&phase==='act'){
   taps=resumeSteps.answers;action=taps.at(-1);acknowledged=taps.length
  }
  resumeSteps=null
 }
 end=performance.now()+Math.max(0,ms)
 const live=phase!=='lobby'&&phase!=='end',mine=self()
 show('people',true);show('mine',live);show('pad',live);show('wait',!live)
 show('how',!live);show('timer',phase==='act'||phase==='study'||phase==='pick'&&!local())
 if(local()||watching())$('people').textContent='Scores'
 else if(!$('people').textContent.includes('•'))$('people').textContent='Room'
 if(view==='people')roster()
 cast()
 if(phase==='lobby'){
  const seats=room.players.filter(Boolean),n=seats.filter(p=>p.online).length
  display(room.private?'Private show':'Public show',room.code,n+' / 16 on stage')
  $('wait').innerHTML='<p>'+(n<2?'Waiting for a second player…':seats.filter(p=>p.ready).length+' / '+seats.length+' ready · All ready starts the show')+'</p>'+btn('copy','Invite')+btn('ready',person(slot)?.ready?'Cancel ready':'Ready up','gold')
  $('copy').onclick=copy
  $('ready').onclick=()=>send({type:'ready'})
  return
 }
 if(phase==='end'){
  const win=g.winners.includes(slot)
  const champ=g.winners.length>1?'Tied show':win?'You win':name(g.winners[0])
  display('Final bell',champ.slice(0,12),standings(g)[0]?.points+' pts · '+g.number+' calls',win?'good':'')
  const p=person(slot)
  const summary=watching()?"Show complete":local()?'Practice · No XP':room.saving?'Saving results…':room.failed?'XP could not be saved':p?.saved?'+'+p.xp+' World XP':'No XP · Need 2 players with 3 active turns each'
  $('wait').innerHTML='<p>'+summary+'</p>'+btn('exit','Exit')+btn('results','Scores')+btn('rematch',p?.ready?'Cancel ready':local()?'Again':'Rematch','gold')
  $('exit').onclick=exit;$('results').onclick=players
  show("rematch",!watching())
  $("rematch").disabled=!!room.saving
  $('rematch').onclick=()=>local()?practiceStart():send({type:'ready'})
  return
 }
 const caller=g.caller===slot,out=!watching()&&!mine?.lives
 $('round').textContent='Call '+Math.max(1,g.number)+' / '+g.limit
 $('score').textContent=watching()?'Watching':out?'Out':mine.points+' pts'
 $('lives').textContent=watching()?g.seats.filter(s=>s.lives&&!s.left).length+' left':'♥'.repeat(mine.lives)+'♡'.repeat(3-mine.lives)
 const who=name(g.caller).slice(0,14)
 const size=g.size||1,kind=({reverse:'Reverse',rush:'Rush',memory:'Memory'})[g.rule]||['','Single','Double','Triple'][size]
 const direction=({reverse:'Right to left',rush:'One quick tap',memory:'Learn the order'})[g.rule]||(size>1?'Left to right':'Watch the screen')
 const instruction=size===1?'Choose a move':'Pick '+size+' moves in order'
 let prompt=''
 if(phase==='count'){
  display('MAXI says','Get ready','Three lives')
  prompt='Only move when the call starts with MAXI says.'
 }else if(phase==='pick'){
  display(kind+' call',caller?'Your call':who.slice(0,10),caller?instruction:'Choosing a call')
  prompt=caller?(g.allowFake?'Real or fake? ':'Real only. ')+instruction+'.':direction+' · Wait for the call…'
 }else if(phase==='armed'){
  display('Stand by',kind==='Single'?'Ready?':kind+'!',direction)
  prompt=caller?'Call locked':direction+' · Wait for MAXI says'
 }else if(phase==='study'){
  display('Remember',sequenceText(g.sequence),'Wait for the call')
  $('display').classList.add('size'+size)
  prompt='Memorize the order. Don’t tap yet.'
 }else if(phase==='act'){
  const headline=g.real?'MAXI says':g.decoy
  if(g.rule==='memory')display(headline,'Replay','From memory')
  else if(g.rule==='reverse')display(headline,g.sequence.map(n=>moves[n]).join(' ‹ '),'Right to left')
  else display(headline,sequenceText(g.sequence))
  $('display').classList.add('size'+size)
  if(caller)prompt='The room is answering…'
  else if(g.tutorial&&g.number<=2)prompt=g.real?'Tap '+moves[g.move]+' now!':'No MAXI says. Don’t tap!'
  else if(g.rule==='memory')prompt='Replay only if MAXI says'
  else prompt=size>1?'Only MAXI says · '+direction:'Only move if MAXI says.'
 }else{
  const correct=caller?g.manual:mine?.ok
  const result=watching()||!mine||mine.ok==null&&!caller?'Results':caller?g.manual?g.missed+' fooled':'Too late':correct?mine.streak>=3?'2× streak':'Correct':out?'Out!':'−1 life'
  display(g.real?(size>1?kind+' call':'MAXI says '+moves[g.move]):'Fake out',result,watching()?'':mine?.delta?'+'+mine.delta+' pts':g.real?'Move required':'Stay still',correct?'good':correct===false?'bad':'')
  const order=required(g)
  prompt=g.real?sequenceText(order):'No MAXI says. Staying still was correct.'
  if(!caller&&mine?.ok===false){
   const missed=order.findIndex((n,i)=>mine.answers?.[i]!==n)
   if(!g.real)prompt='Fake call · You tapped '+moves[mine.move]+'. Stay still.'
   else if(missed>=0){
    const played=mine.answers?.[missed]
    prompt=(size>1?'Step '+(missed+1)+' · ':'')+(played==null?'Time ran out':'You tapped '+moves[played])+' · Needed '+moves[order[missed]]
   }
  }else if(caller&&!g.manual)prompt='Choose all moves before the timer runs out.'
  else if(correct&&!caller&&mine.streak>=3)prompt='Streak of '+mine.streak+' · Double points'
 }
 $('prompt').textContent=out?'You’re out · Watch the rest of the show.':watching()?'Spectating · '+who+' calling':prompt
 buttons()
}
function clock(){
 const now=performance.now()
 if(practice&&practice.phase!=='end'){
  if(advanceGame(practice,now)){
   if(practice.phase==='act'){
    for(const s of practice.seats.slice(1)){
     if(!s.lives)continue
     const ok=Math.random()<.87-practice.number*.023
     if(!practice.real&&ok)continue
     const delay=.3+Math.random()*.58
     required(practice).forEach((n,step)=>{
      const move=ok||step>0?n:(n+1)%moves.length
      input(practice,s.slot,{type:'answer',move,step,number:practice.number},now+practice.duration*delay*(step+1)/practice.size)
     })
    }
   }
   syncPractice()
  }
 }
 if(g&&g.phase==='count'&&!loading){
  const n=Math.max(1,Math.min(3,Math.ceil((end-now)/1000)))
  const el=$('display').querySelector('b')
  if(el&&el.textContent!==String(n)){el.textContent=n;tone(315)}
 }
 if(!$('timer').hidden&&g){
  const f=Math.max(0,Math.min(1,(end-now)/(g.phase==='pick'?g.pickTime:g.duration)))
  const bar=$('timer').firstElementChild
  bar.style.transform='scaleX('+f+')';bar.style.background=f<.25?'#ff684f':''
 }
 requestAnimationFrame(clock)
}
layout();addEventListener('resize',layout)
requestAnimationFrame(clock)
home()
import('./stage.js?v=2').then(({makeStage})=>{
 stage=makeStage(()=>toast('A character could not load. You can still play.'))
 cast()
}).catch(()=>toast('3D unavailable. The controls and scoreboard still work.'))
skins=await window.availableSkins()
skin=skins.current()
if(!room&&!loading){
 home()
 const code=(params.get('room')||params.get('watch')||'').toUpperCase()
 if(roomCode.test(code)){
  if(sessionStorage.getItem('says.party')===code){
   auto=code;sessionStorage.removeItem('says.party')
  }
  if(params.has('watch'))connect('watch',code)
  else if(token())connect('join',code)
  else{
   panel('sign','Join '+code,'<p>Sign in to take your seat. You can also practice locally without an account.</p>'+btn('sign','Sign in','gold')+btn('train','Practice'))
   $('sign').onclick=login;$('train').onclick=practiceStart
  }
 }
}
