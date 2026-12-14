import {snapshot,restore,forecast} from './trail.js?v=peak2'
import {parties,colors,notes,session,send,market} from './camp.js?v=peak2'
import * as T from '../three.js'
import {climber} from './climber.js?v=peak2'
import {mountain} from './mountain.js?v=peak2'
import {start,tick,clip,choose,options,clamp,landing,names,pitch,peak} from './climb.js?v=peak2'
const $=id=>document.getElementById(id),canvas=$('view'),sheet=$('sheet')
const V=(...a)=>new T.Vector3(...a),pi=Math.PI
const roster=window.cast.map((d,i)=>d.key?i:-1).filter(i=>i>=0)
function saved(k,f){try{return localStorage.getItem(k)??f}catch{return f}}
function save(k,v){try{localStorage.setItem(k,v)}catch{}}
let index=Number(saved('world.skin',21))
if(!roster.includes(index))index=21
const scene=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.065,900)
let renderer
try{renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}
catch{
 $('begin').textContent='3D graphics unavailable'
 $('who').textContent='Enable WebGL to climb'
 throw Error('WebGL unavailable')
}
const landscape=mountain(scene),drawCamp=parties(scene)
const slot='maxi.ascent.2',user=session()
let suspended,weather=forecast(null),durable=false,lastStamp='',sharing=false,connected=false,people=[],mail=[]
try{const data=JSON.parse(saved(slot,'null'));if(restore(data))suspended=data}catch{}
let camp={n:-1,color:0}
if(suspended&&Number.isInteger(suspended.camp?.n)&&suspended.camp.n>=-1&&suspended.camp.n<=suspended.n&&Number.isInteger(suspended.camp.color)&&colors[suspended.camp.color])camp=suspended.camp

let w,h,portrait,density,quality=1
function resize(){
 w=innerWidth;h=innerHeight;portrait=w<=h
 density=Math.min(devicePixelRatio,1.8,Math.sqrt(2100000/(w*h)))
 renderer.setPixelRatio(density*quality);renderer.setSize(w,h,false)
 cam.aspect=w/h;cam.updateProjectionMatrix()
}
resize();addEventListener('resize',resize)
let p=start(),hero,menu=true,request=0,orbit=0,tilt=0,free=false,instant=true,time=0,last=0,prevMode='',lastPaint=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const shadow=new T.Mesh(new T.CircleGeometry(.39,24),new T.MeshBasicMaterial({color:0x31172c,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide}))
shadow.scale.y=1.8;shadow.rotation.x=-.21;scene.add(shadow)
const pin=new T.Mesh(new T.TorusGeometry(.105,.028,6,14),new T.MeshBasicMaterial({color:0xffd148}))
const line=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:16},()=>V())),new T.LineBasicMaterial({color:0xff963a}))
line.frustumCulled=false
scene.add(pin,line)
const targets=Array.from({length:2},()=>{
 const el=document.createElement('i');$('markers').append(el);return {el}
})
let changing=false
async function select(id){
 const serial=++request
 changing=true;index=id
 $('begin').disabled=true
 $('who').textContent=window.cast[id].name.split(' ·')[0]
 try{
  const next=await climber(id)
  if(serial!==request)return
  if(hero)scene.remove(hero.root)
  hero=next;scene.add(hero.root)
  $('begin').textContent=label();$('begin').disabled=false
 }catch{
  if(serial===request){$('begin').textContent='Retry character';$('begin').disabled=false;hero=null}
 }finally{if(serial===request)changing=false}
}
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>select(roster[(roster.indexOf(index)+delta+roster.length)%roster.length])
let audio,wind,gain,sound=saved('peak.sound','on')==='on'
function enable(){
 if(!sound||!window.AudioContext)return
 if(!audio){
  audio=new AudioContext()
  gain=audio.createGain();gain.gain.value=.22;gain.connect(audio.destination)
  const b=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate),data=b.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  const src=audio.createBufferSource();src.buffer=b;src.loop=true
  wind=audio.createBiquadFilter();wind.type='lowpass';wind.frequency.value=340;wind.Q.value=.4
  src.connect(wind).connect(gain);src.start()
 }
 audio.resume().catch(()=>{})
}
function tone(hz,sec=.11,end=hz,loud=.32){
 if(!audio||!sound)return
 const osc=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
 osc.type='triangle';osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+sec)
 g.gain.setValueAtTime(loud,t);g.gain.exponentialRampToValueAtTime(.001,t+sec)
 osc.connect(g).connect(gain);osc.start();osc.stop(t+sec)
}
const keys=new Set()
let joy,drag,mouseAction=false,pick=null,dx=0,dy=0
function center(){
 free=false;orbit=tilt=0;$('look').classList.remove('on');$('look').textContent='View'
}
function resetInputs(){
 queued=0;keys.clear();joy=drag=pick=null;dx=dy=0;mouseAction=false
 $('stick').firstElementChild.style.transform=''
}
function look(){
 resetInputs()
 if(free)center()
 else{free=true;$('look').classList.add('on');$('look').textContent='Reset';orbit=p.mode==='walk'?pi*.82:1.04}
}
$('look').onclick=look
function pad(x,y){
 const r=Math.max(42,Math.hypot(x,y));dx=x/r;dy=-y/r
 $('stick').firstElementChild.style.transform='translate('+dx*29+'px,'+-dy*29+'px)'
}
canvas.onpointerdown=e=>{
 if(menu||sheet.open||p.mode==='summit')return
 const id=e.pointerId,x=e.clientX,y=e.clientY
 canvas.setPointerCapture(id)
 if(!free&&!joy&&x<w*.57&&y>h*.54){joy={id,x,y};return}
 if(!drag)drag={id,x,y,ox:x,oy:y}
}
canvas.onpointermove=e=>{
 if(joy?.id===e.pointerId){pad(e.clientX-joy.x,e.clientY-joy.y);return}
 if(drag?.id!==e.pointerId)return
 const x=e.clientX,y=e.clientY
 const max=free&&p.mode==='walk'?pi:p.mode==='walk'?1.12:1.22
 orbit=clamp(orbit-(x-drag.x)*.009,-max,max)
 tilt=clamp(tilt+(y-drag.y)*.007,-.52,.64)
 drag.x=x;drag.y=y
}
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId||free||Math.hypot(drag.ox-e.clientX,drag.oy-e.clientY)>13)return
 const hits=targets.filter(o=>o.node).sort((a,b)=>Math.hypot(a.x-e.clientX,a.y-e.clientY)-Math.hypot(b.x-e.clientX,b.y-e.clientY))
 const best=hits[0]
 if(best&&Math.hypot(best.x-e.clientX,best.y-e.clientY)<46)pick=best.node
}
canvas.onlostpointercapture=e=>{
 if(joy?.id===e.pointerId){joy=null;pad(0,0)}
 if(drag?.id===e.pointerId)drag=null
}
function anchor(){if(!free&&clip(p)){saveTrail(true);tone(1100,.18,510)}}
$('clip').onclick=anchor
$('jump').onpointerdown=()=>{mouseAction=true}
$('jump').onclick=e=>{if(!e.detail)mouseAction=true}
addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(k==='escape'){e.preventDefault();if(sheet.open)close();else if(!menu)pause();return}
 if(menu||sheet.open)return
 if(k===' '||k.startsWith('arrow'))e.preventDefault()
 if(e.repeat)return
 keys.add(k)
 if(k===' '&&!free)mouseAction=true
 if(k==='e')anchor()
 if(k==='v')look()
 if(k==='p')pause()
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
function input(){
 let x=dx+Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'))
 let up=dy+Number(keys.has('arrowup')||keys.has('w'))-Number(keys.has('arrowdown')||keys.has('s'))
 const length=Math.max(1,Math.hypot(x,up));x/=length;up/=length
 return {x,up,action:mouseAction,tap:pick}
}
function popup(html){
 resetInputs();$('content').innerHTML=html
 if(!sheet.open)sheet.showModal()
 if(gain)gain.gain.value=0
}
function close(){
 sheet.close();$('results').hidden=menu||p.mode!=='summit';last=performance.now()
 if(gain&&sound&&!menu)gain.gain.value=.22
}
sheet.oncancel=e=>{e.preventDefault();close()}
function guide(){
 popup('<small>Field guide · Solo</small><h2>Read the rock.</h2><p><b>Move</b> with the lower left pad or WASD. Push farther to run. Drag the view to look around. Press View again to reset.</p><p><b>Climb</b> by moving up to the white holds. Tap a marked hold or steer upward. Bear left for rest shelves or right for gaps. Tap Leap or Space at a gap.</p><p><b>Release</b> on mint shelves to refill grip. Use Clip or E to set a safety rope. A slip sends you to your last clip or ledge. Two clips per section.</p><p>Progress saves at holds and ledges on this device. Open Camp on flat ground to pitch a tent. Shared players update every few seconds.</p><button class="primary" id="ok">Got it</button>')
 $('ok').onclick=close
}
function pause(){
 if(sheet.open||menu||p.mode==='summit')return
 saveTrail(true)
 popup('<small>'+names[p.n]+' · '+Math.floor(p.y)+' m</small><h2>Take a breath.</h2><p>Highest point '+Math.floor(p.best)+' m · '+p.falls+' falls · '+p.clips+' clips</p><button id="resume" class="primary">Resume</button><button id="help">Controls & climbing</button><button id="sound">Sound '+(sound?'on':'off')+'</button><button id="base">Save &amp; exit</button><button id="return">Restart expedition</button>')
 $('resume').onclick=close;$('help').onclick=guide
 $('sound').onclick=()=>{
  sound=!sound;save('peak.sound',sound?'on':'off')
  if(sound)enable()
  if(gain)gain.gain.value=0
  $('sound').textContent='Sound '+(sound?'on':'off')
 }
 $('base').disabled=!durable
 $('base').onclick=home
 $('return').onclick=()=>{
  popup('<small>End this attempt?</small><h2>Return to base?</h2><p>This clears your saved climb, tent and clips on this device. Remove any shared camp online from Camp.</p><button class="primary" id="stay">Keep climbing</button><button id="leave">Clear save</button>')
  $('stay').onclick=close;$('leave').onclick=clearTrail
 }
}
$('pause').onclick=pause;$('guide').onclick=guide
addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function home(){
 shared(false);menu=true;close();if(gain)gain.gain.value=0
 resetInputs();p=start();center();instant=true;prevMode=''
 $('camp').textContent='Camp';$('begin').textContent=label();$('menu').hidden=false;$('play').hidden=true
}
$('begin').onclick=()=>{
 if(changing)return
 if(!hero){select(index);return}
 enable();if(gain&&sound)gain.gain.value=.22
 save('world.skin',index)
 p=restore(suspended)||start();prevMode=p.mode;avg=.025;lastPaint=performance.now();menu=false;instant=true;center();resetInputs()
 $('menu').hidden=true;$('play').hidden=false;last=performance.now()
 saveTrail(true);tone(330,.33,660)
}
$('results').onclick=summit
function summit(){
 const t=Math.ceil(p.time)
 popup('<small>Expedition · 240 / 240 m</small><h2>MAX Peak.</h2><p>'+window.cast[index].name.split(' ·')[0]+' reached the summit in '+Math.floor(t/60)+'m '+t%60+'s.</p><p>'+p.steps+' moves · '+p.clips+' clips · '+p.falls+' falls · '+countStamps()+' / 3 lookouts</p><button class="primary" id="vista">Enjoy the view</button><button id="again">Climb again</button><a href="../?game=linkup">Arcade</a>')
 $('vista').onclick=close;$('again').onclick=clearTrail
}
let sway=0,avg=.025,queued=0
const aim=V(),desired=V(),focus=V(),project=V()
function camera(dt){
 let fov=portrait?63:52
 if(menu){
  const shift=portrait?0:1.34
  hero.root.position.set(0,0,9);hero.root.rotation.y=pi+.22
  desired.set(.36,1.13,portrait?4.23:5.1)
  focus.set(shift,portrait?1.16:1.04,9)
  fov=portrait?64:48
 }else{
  const onWall=p.mode!=='walk'&&p.mode!=='summit'
  const r=onWall?(portrait?5.27:5.1):(portrait?5.37:5.54)
  const target=onWall&&!free&&!reduced?-1.06*Math.sin(p.x*.49):0
  sway+=(target-sway)*(instant?1:1-Math.exp(-dt*2.6))
  const side=free?0:sway
  const a=p.mode==='summit'?pi+.28*Math.sin(time*.27):orbit+side
  const h=onWall?1.67+Math.abs(side)*1.63:1.95
  desired.set(p.x+Math.sin(a)*r,p.y+h+tilt*r,p.z+Math.cos(a)*r)
  if(!onWall)desired.z=Math.max(desired.z,landing(p.n)+(p.n===12?-8:.48))
  focus.set(p.x-side*.47,p.y+(onWall?1.29:1.18),p.z)
 }
 const blend=instant?1:1-Math.exp(-dt*8)
 cam.position.lerp(desired,blend);aim.lerp(focus,blend)
 cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(aim);cam.updateMatrixWorld();instant=false
}
function hud(input){
 const q=p.hold,next=choose(p,input.x)
 const climbing=p.mode==='cling',walking=p.mode==='walk'
 $('zone').textContent=names[p.n];$('alt').textContent=Math.floor(p.y)
 const progress=clamp(p.y/peak*100,0,100)+'%'
 $('scale').firstChild.style.height=progress;$('scale').lastChild.style.bottom=progress
 $('energy').style.transform='scaleX('+p.grip/100+')'
 $('energy').style.background=p.grip<25?'#ff6f54':p.grip<50?'#ffda49':'var(--mint)'
 $('clip').disabled=free||!climbing||!p.bolts||p.anchor===q
 $('clip').textContent=p.anchor&&p.anchor===q?'Safe':'Clip ×'+p.bolts
 $('jump').disabled=free
 const approaching=p.mode==='reach'&&p.clock>p.duration-.26
 $('jump').textContent=walking?'Jump':next?.step?'Leap':'Reach'
 const msg=free?'Drag to explore · Reset to move':p.mode==='fall'?(p.anchor?'Rope catching…':'Slipped!'):p.notice>0?p.flash:
 walking?(p.n===0?'Move up to the rock · Drag left pad':'Walk forward to the next wall'):
 (climbing||approaching)&&q.rest&&p.grip<95?(p.n===0||input.up<.2?'Recovering grip…':'Release to recover grip'):climbing&&next?.step?'Leap the gap':
 climbing&&p.grip<24?'Low grip · Clip now':climbing&&q.line===0?'Left · Rest shelves     Right · Leaps':
 p.n===0&&p.steps<6?'Hold up or tap a marked hold':''
 $('message').textContent=msg
 const list=climbing||walking||approaching?options(p):[]
 targets.forEach((o,i)=>{
  const node=o.node=list[i]
  o.el.hidden=!node
  if(!node)return
  project.set(node.x,node.y+.13,node.z+.1).project(cam)
  o.x=(1+project.x)*w/2;o.y=(1-project.y)*h/2
  o.el.hidden=project.z>1||free
  o.el.className=(node===next?'hot ':'')+(node.rest?'rest':'')
  o.el.style.transform='translate3d('+(o.x-12)+'px,'+(o.y-12)+'px,0)'
 })
}
function frame(now){
 requestAnimationFrame(frame)
 if(document.hidden||sheet.open||!hero)return
 if((menu||p.mode==='summit')&&now-last<33)return
 const dt=clamp((now-last)/1000,0,.1)
 last=now;time+=dt
 const control=input()
 if(mouseAction||pick)queued=.28
 if(free||menu)queued=0
 if(!menu&&!free){
  const steps=Math.ceil(dt/.016)
  for(let i=0;i<steps;i++){
   const use=queued>0&&(p.mode==='cling'||p.mode==='walk')
   tick(p,dt/steps,{weather:weather.level,...(use?{...control,action:!pick}:{x:control.x,up:control.up})})
   queued=use?0:Math.max(0,queued-dt/steps)
  }
  mouseAction=false
  if(!queued)pick=null
  saveTrail()
  if(prevMode!==p.mode){
   if(p.mode==='cling')tone(p.hold.rest?460:245,.11,135)
   if(p.mode==='fall')tone(235,.48,51)
   if(p.mode==='mantle')tone(330,.37,640)
   if(p.mode==='summit'){
    tone(440,.8,880);$('play').hidden=true
    setTimeout(()=>{if(!menu&&p.mode==='summit')summit()},1800)
   }
   if(p.mode==='reach'&&prevMode==='walk')center()
   prevMode=p.mode
  }
  if(!drag){orbit*=Math.exp(-dt*2);tilt*=Math.exp(-dt*2)}
 }
 if(wind)wind.frequency.value=290+p.y*2+Math.sin(time*.9)*59
 hero.update(p,dt,menu)
 camera(dt)
 landscape(cam,time,weather.level,p.stamps)
 drawCamp(p,menu?{n:-1}:camp,menu?[]:people,time,dt)
 shadow.visible=!menu&&['reach','cling'].includes(p.mode)
 shadow.position.set(p.x+.13,p.y+.77,p.z-.44)
 pin.visible=line.visible=!menu&&!!p.anchor
 if(pin.visible){
  pin.position.set(p.anchor.x+.25,p.anchor.y,p.anchor.z+.23)
  const pos=line.geometry.attributes.position
  for(let i=0;i<16;i++){
   const t=i/15
   pos.setXYZ(i,pin.position.x*(1-t)+(p.x-.22)*t,pin.position.y*(1-t)+(p.y+.78)*t-.24*Math.sin(pi*t),pin.position.z*(1-t)+(p.z+.18)*t+.47*Math.sin(pi*t))
  }
  pos.needsUpdate=true
 }
 if(!menu&&p.n<12)hud(control)
 avg+=(dt-avg)*.06
 if(!menu&&now-lastPaint>3600){
  if(avg>.039&&quality>.63){quality-=.13;resize()}
  lastPaint=now
 }
 renderer.render(scene,cam)
}
canvas.onwebglcontextlost=e=>{e.preventDefault();pause()}
canvas.onwebglcontextrestored=resize
select(index);requestAnimationFrame(frame)

function saveTrail(force=false){
 if(menu||!p)return
 if(p.mode==='summit'){
  if(suspended){suspended=null;try{localStorage.removeItem(slot)}catch{}}
  return
 }
 if(!force&&(!['walk','cling','mantle'].includes(p.mode)||lastStamp===p.n+'-'+p.steps+'-'+p.falls+'-'+p.clips+'-'+p.stamps))return
 lastStamp=p.n+'-'+p.steps+'-'+p.falls+'-'+p.clips+'-'+p.stamps
 suspended=snapshot(p,camp)
 try{localStorage.setItem(slot,JSON.stringify(suspended));durable=true}catch{durable=false}
}
function label(){
 const resumed=restore(suspended)
 return resumed?'Continue · '+Math.floor(resumed.y)+' m':'Start ascent  ↑'
}
function clearTrail(){
 suspended=null;lastStamp='';camp.n=-1
 try{localStorage.removeItem(slot)}catch{}
 home();$('begin').textContent=label()
}
async function refresh(){
 try{weather=forecast(await market())}catch{weather=forecast(null)}
}
let syncing=false,lastSync=0,version=0
function shared(on){
 version++;sharing=on;lastSync=0;people=[];mail=[]
 $('camp').classList.toggle('shared',on);$('camp').textContent='Camp'
}
async function sync(){
 if(syncing||!sharing||menu||document.hidden)return
 if(user!==session()){shared(false);return}
 const current=version
 syncing=true;lastSync=performance.now()
 try{
  const r=await send('sync',{skin:index,x:p.x,y:clamp(p.y,0,peak),camp:camp.n,color:camp.color})
  if(current===version&&user===session()){
   people=r.people;mail=r.notes;connected=true
   $('camp').textContent=people.length?'Camp · '+people.length:'Camp'
  }
 }catch{if(current===version){people=[];connected=false;$('camp').textContent='Retrying'}}
 finally{syncing=false}
}
function countStamps(){return p.stamps.toString(2).replaceAll('0','').length}
function campMenu(){
 saveTrail(true)
 const linked=!!user&&session()===user
 const canPitch=p.mode==='walk'&&p.n<12
 const title=canPitch?names[p.n]:names[Math.min(p.n,11)]
 popup('<small>Expedition · '+Math.floor(p.y)+' m / 240 m</small><h2>'+title+'</h2>'+
 '<div id="trail">'+weather.text+'<br>Lookouts '+countStamps()+' / 3 · 60, 120 and 180 m</div><p>'+(durable?'Saved on this device.':'Storage unavailable. Keep this tab open.')+' '+(camp.n<0?'No tent pitched.':'Tent at '+names[camp.n]+'.')+'</p>'+
 '<div id="palette"></div><button class="primary" id="pitch" '+(canPitch?'':'disabled')+'>'+(canPitch?camp.n===p.n?'Pack up tent':'Pitch tent here':'Pitch on a flat ledge')+'</button>'+
 '<button class="secondary" id="share">'+(sharing?'Stop sharing & remove camp online':linked?'Share mountain':'Sign in to share')+'</button>'+
 '<div id="notice"></div><div id="visitors"></div><button id="back">Back to climb</button>')
 const notice=$('notice')
 $('back').onclick=close
 colors.forEach((color,i)=>{
  const b=document.createElement('button')
  b.style.background=color;b.setAttribute('aria-label',['Ember','Mint','Rose','Glacier'][i]);b.setAttribute('aria-pressed',camp.color===i)
  b.onclick=()=>{camp.color=i;saveTrail(true);lastSync=0;campMenu()}
  $('palette').append(b)
 })
 $('pitch').onclick=()=>{
  if(!canPitch)return
  camp.n=camp.n===p.n?-1:p.n;saveTrail(true);lastSync=0
  p.flash=camp.n<0?'Tent packed':'Camp set · '+names[p.n];p.notice=2
  close();sync()
 }
 async function hide(){
  shared(false);$('camp').textContent='Camp'
  try{
   while(syncing)await new Promise(r=>setTimeout(r,100))
   await send('hide')
   if(notice.isConnected)campMenu()
  }catch{notice.textContent='Updates paused. Could not remove online camp. Reopen Camp to retry.'}
 }
 $('share').onclick=()=>{
  if(sharing){$('share').disabled=true;hide();return}
  if(!linked){
   sessionStorage.setItem('maxi.auth.return',location.pathname);sessionStorage.setItem('maxi.guest.signin','1');location.assign('/');return
  }
  popup('<small>Shared mountain</small><h2>Climb together?</h2><p>Signed-in players nearby can see your character, approximate in-game position and public display name. Private profiles appear as Climber. Tents and trail notes remain visible for up to seven days after your last update.</p><p>Stop sharing in Camp to remove your shared tent and notes. Progress stays on this device.</p><button id="join" class="primary">Share this session</button><button id="cancelShare">Go back</button>')
  $('cancelShare').onclick=campMenu
  $('join').onclick=()=>{shared(true);connected=false;close();sync()}
 }
 if(!sharing&&linked)send('check').then(r=>{
  if(!r.shared||!notice.isConnected)return
  const b=document.createElement('button');b.textContent='Remove previous online camp & notes';b.onclick=hide;notice.append(b)
 }).catch(()=>{if(notice.isConnected)notice.textContent='Could not check previous shared camp.'})
 if(!sharing)return
 notice.textContent=!connected?'Reconnecting…':people.length?'Nearby · '+people.length:'No other camps nearby yet.'
 for(const r of people){
  const b=document.createElement('button')
  b.className='secondary';b.textContent=r.name+(r.skin?' · '+Math.floor(r.y)+' m':'')+(r.camp>=0?' · Tent '+r.camp*20+' m ›':'')
  b.disabled=r.camp<0
  b.onclick=()=>{
   popup('<small>Trail note</small><h2>Leave a note</h2><p id="recipient"></p><div id="messages"></div><button id="closeNotes">Back</button>')
   $('recipient').textContent=r.name+' · '+names[r.camp]
   $('closeNotes').onclick=campMenu
   notes.forEach((msg,i)=>{
    const button=document.createElement('button');button.textContent=msg;button.className='secondary'
    button.onclick=async()=>{
     const dest=$('recipient')
     try{await send('note',{peer:r.id,msg:i});dest.textContent='Note left at camp.'}
     catch{dest.textContent='Could not leave a note. Try again later.'}
    }
    $('messages').append(button)
   })
  }
  $('visitors').append(b)
 }
 for(const r of mail){
  const el=document.createElement('p');el.textContent=r.name+' — '+notes[r.msg];$('visitors').append(el)
 }
}
$('camp').onclick=campMenu
addEventListener('pagehide',()=>saveTrail(true))
addEventListener('storage',()=>{if(user!==session()){shared(false);if(sheet.open)close()}})
refresh();setInterval(()=>{if(!document.hidden)refresh()},180000)
setInterval(()=>{if(sharing&&!menu&&performance.now()-lastSync>=5000)sync()},1000)
