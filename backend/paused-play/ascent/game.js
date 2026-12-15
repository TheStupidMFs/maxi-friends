import {landmarks,landmark,atSite} from './landmarks.js?v=peak13'
import {outings} from './outing.js?v=peak13'
import {completed,fieldBook,trailRecord} from './backcountry.js?v=peak13'
import {selection,earned,newFind} from './collection.js?v=peak13'
import {studio,collectionLog,displayName} from './studio.js?v=peak13'
import {roomRenderer} from './cabins.js?v=peak13'
import {dwellings,upgrade,cost,rest,gifts} from './homestead.js?v=peak11'
import {nearest,labels,verbs,weight,capacity} from './survival.js?v=peak10'
import {foraging} from './forage.js?v=peak10'
import {backpack} from './pack.js?v=peak11'
import {front,feature,zone,tally,progress as complete} from './ridge.js?v=peak7'
import {wild,grotto} from './wild.js?v=peak7'
import {campsites} from './fire.js?v=peak11'
import {inns,stop,inPerson,visitor,stock,meet,sip} from './lodge.js?v=peak7'
import {journal} from './journal.js?v=peak11'
import {snapshot,restore,forecast} from './trail.js?v=peak13'
import {parties,colors,notes,session,send,market} from './camp.js?v=peak13'
import * as T from '../three.js'
import {climber} from './climber.js?v=peak7'
import {mountain} from './mountain.js?v=peak13'
import {clearing,span,width,start,tick,clip,choose,challenge,looseLimit,options,clamp,landing,names,pitch,peak,levels,region,stages,lookouts} from './climb.js?v=peak10'
const $=id=>document.getElementById(id),canvas=$('view'),sheet=$('sheet')
const V=(...a)=>new T.Vector3(...a),pi=Math.PI
const roster=window.cast.map((_,i)=>i).filter(i=>i!==2)
function saved(k,f){try{return localStorage.getItem(k)??f}catch{return f}}
function save(k,v){try{localStorage.setItem(k,v)}catch{}}
const preferred=Number(saved('world.skin',0))
let index=preferred===2?0:window.originalSkin(preferred)

const scene=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.065,900)
let renderer
try{renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}
catch{
 $('begin').textContent='3D graphics unavailable'
 $('who').textContent='Enable WebGL to climb'
 throw Error('WebGL unavailable')
}
const landscape=mountain(scene),drawCamp=parties(scene)
const drawFire=campsites(scene),drawWild=wild(scene)
let event='',cavern,sequence=[],hits=0,needle=0,showing=0
let sky={level:0,force:0,warning:''}
let room=null,interior,doorstep,transferring=false
let fireside=false,crackle
const user=session()
let suspended,weather=forecast(null),lastStamp='',sharing=false,connected=false,people=[],mail=[]
let ready=false,blocked=false
const book=journal({user,session,send,valid:restore,storage:()=>localStorage,change:updateSave})

let camp={n:-1,color:0,tier:0}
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
const drawSupplies=foraging(scene)
const land=landmarks(scene,reduced)
const outing=outings({player:()=>p,land,renderer,reduced,tone,popup,close,leave:leaveField,commit:()=>saveTrail(true),enter:()=>{
 event='trail';center();resetInputs();$('results').hidden=true;$('outing').hidden=false;$('play').hidden=true
}})
const supplies=backpack({player:()=>p,popup,close,tone,commit:()=>saveTrail(true),reduced,weather:()=>sky.level,orient:faceSupply,stove:()=>camp.n===p.n&&camp.tier===2})
$('pack').onclick=()=>supplies.open()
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
  $('begin').textContent=label();$('begin').disabled=!ready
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
  const bed=audio.createBuffer(1,b.length,audio.sampleRate),samples=bed.getChannelData(0)
  let ember=0
  for(let i=0;i<samples.length;i++){
   ember=Math.random()<.00055?Math.random()*.7:ember*.979
   samples[i]=data[i]*(.026+ember)
  }
  const fire=audio.createBufferSource();fire.buffer=bed;fire.loop=true
  crackle=audio.createGain();crackle.gain.value=0;fire.connect(crackle).connect(gain);fire.start()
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
let turning=false,joy,drag,mouseAction=false,pick=null,dx=0,dy=0,handPress=0
function faceSupply(s){
 if(!s||reduced)return
 turning=true;free=false
 orbit=Math.atan2(p.x-s.x,p.z-landing(p.n)-s.d);tilt=0
 $('look').classList.add('on');$('look').textContent='Reset'
}
function center(){
 free=false;turning=false;orbit=tilt=0;$('look').classList.remove('on');$('look').textContent='View'
}
function resetInputs(){
 handPress=0;queued=0;keys.clear();joy=drag=pick=null;dx=dy=0;mouseAction=false
 $('stick').firstElementChild.style.transform=''
}
function look(){
 resetInputs()
 if(free||turning)center()
 else{free=true;$('look').classList.add('on');$('look').textContent='Reset';orbit=p.mode==='walk'?Math.abs(p.x)>5?-Math.sign(p.x)*pi*.65:pi*.82:1.04}
}
$('look').onclick=look
function pad(x,y){
 const r=Math.max(42,Math.hypot(x,y));dx=x/r;dy=-y/r
 $('stick').firstElementChild.style.transform='translate('+dx*29+'px,'+-dy*29+'px)'
}
canvas.onpointerdown=e=>{
 if(event){
  if(event==='cave'&&!sheet.open)selectGem(cavern.pick(e.clientX/w,e.clientY/h))
  return
 }
 if(menu||sheet.open||p.mode==='summit')return
 const id=e.pointerId,x=e.clientX,y=e.clientY
 canvas.setPointerCapture(id)
 if(!free&&!joy&&x<w*.57&&y>h*.54&&!targets.some(o=>o.node&&Math.hypot(o.x-x,o.y-y)<46)){joy={id,x,y};return}
 if(!drag)drag={id,x,y,ox:x,oy:y}
}
canvas.onpointermove=e=>{
 if(joy?.id===e.pointerId){pad(e.clientX-joy.x,e.clientY-joy.y);return}
 if(drag?.id!==e.pointerId)return
 const x=e.clientX,y=e.clientY
 const walking=p.mode==='walk'
 if(walking&&!free&&!turning){
  if(Math.hypot(x-drag.ox,y-drag.oy)<6)return
  turning=true;orbit=walkAngle()
  $('look').classList.add('on');$('look').textContent='Reset'
 }
 orbit-=(x-drag.x)*.009
 if(!walking)orbit=clamp(orbit,-1.22,1.22)
 tilt=clamp(tilt+(y-drag.y)*.007,walking?-.24:-.52,.64)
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
function placeHand(hand){
 if(free||event||sheet.open||menu||p.mode!=='cling')return
 handPress=hand
}
for(const [id,side] of [['leftHand',-1],['rightHand',1]]){
 $(id).onpointerdown=e=>{if(e.button===0)placeHand(side)}
 $(id).onclick=e=>{if(!e.detail)placeHand(side)}
}
function anchor(){if(!free&&clip(p)){saveTrail(true);tone(1100,.18,510)}}
$('clip').onclick=anchor
$('jump').onpointerdown=()=>{mouseAction=true}
$('jump').onclick=e=>{if(!e.detail)mouseAction=true}
addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(event&&!sheet.open){
  if(k==='escape')leaveField()
  if(event==='cave'&&['1','2','3'].includes(k))selectGem(Number(k)-1)
  return
 }
 if(k==='escape'){e.preventDefault();if(sheet.open)close();else if(!menu)pause();return}
 if(menu||sheet.open)return
 if(k===' '||k.startsWith('arrow'))e.preventDefault()
 if(e.repeat)return
 keys.add(k)
 if(k===' '&&!free&&p.mode==='walk')mouseAction=true
 if(k==='z'||k==='x')placeHand(k==='z'?-1:1)
 if(k==='e')anchor()
 if(k==='f'&&!free&&!$('visit').hidden)$('visit').click()
 if(k==='b'&&p.mode==='walk'&&!free)supplies.open()
 if(k==='v')look()
 if(k==='p')pause()
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
function input(){
 let x=dx+Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'))
 let up=dy+Number(keys.has('arrowup')||keys.has('w'))-Number(keys.has('arrowdown')||keys.has('s'))
 const length=Math.max(1,Math.hypot(x,up));x/=length;up/=length
 if(turning&&p.mode==='walk'){
  const c=Math.cos(orbit),s=Math.sin(orbit),lateral=x
  x=lateral*c-up*s;up=lateral*s+up*c
 }
 return {x,up,action:mouseAction,hand:handPress,tap:pick}
}
function dismissFire(){
 if(!fireside)return
 fireside=false;sheet.classList.remove('fireside');$('play').hidden=false;hero.root.visible=true
}
function dismissRoom(){
 if(!room)return
 room=null;sheet.classList.remove('inCamp');$('play').hidden=menu||p.mode==='summit';last=performance.now()
}
function popup(html){
 dismissRoom()
 sheet.scrollTop=0
 if(event)leaveField()
 dismissFire()
 resetInputs();$('content').innerHTML=html
 if(!sheet.open)sheet.showModal()
 if(gain)gain.gain.value=0
}
function close(){
 if(blocked||transferring)return
 dismissRoom()
 dismissFire();sheet.close();$('results').hidden=menu||p.mode!=='summit';last=performance.now()
 if(gain&&sound&&!menu)gain.gain.value=.22
}
sheet.oncancel=e=>{e.preventDefault();close()}
function guide(){
 popup('<small>Field guide · 21,000 m</small><h2>Read the rock.</h2><p><b>Move</b> with the lower left pad or WASD. Push farther to run. Drag the right side to turn as you walk. Tap Reset to face the climb. Gold flags mark views along side trails. Follow the red flag back to the wall.</p><p><b>Side trails</b> Follow the teal stones past the camps. Skim the lake, sort prices at the abandoned exchange and photograph rare wildlife. These clues open a secret vault. See Camp → Side trails for directions. Each stop is optional.</p><p><b>Supplies</b> Open Pack (B) to find wood, berries, fishing pools and game trails. Follow the arrow to the gold diamond and tap the action (F). Warm up and cook at shelters or light a fire with two wood. Your reserves only drop when you move or climb.</p><p><b>Hands</b> Walk to the wall. Tap Left or Right (Z / X) once per hold. Alternate to save 6 grip. Tap a ring first or steer with A / D to aim either hand. Without aim, each hand takes its side at a fork.</p><p><b>Routes</b> Left has mint rests. Right has gaps. Blue holds let you cross to the other route. Red holds crumble when the timer ends. Clip before committing. Press a hand in the gold band for timed moves.</p><p><b>Release</b> on mint shelves to refill grip. Use Clip or E to set a safety rope. A slip sends you to your last clip or ledge. Two clips per section.</p><p>Climb 21 stages of 1,000 m. Each stage is roughly one daily session. Sign in for private account saves across devices. Sign in by 20,000 m for the permanent MAXI profile badge. Use Save &amp; exit before switching devices. Follow the fox sideways for a cave. Tap red beacons for rescues. Storms drain grip faster. Wait on mint holds for clear skies. Look for fires every 200 m and meet a visitor once per stage. Take tea and tap Tea while hanging to regain up to 45 grip. Pitch a tent on flat ground. Use 2 wood to insulate it and 4 more to build a cabin. Move it to the next ledge for free. Look in My camp → Collection for keepsakes. Inside your cabin, tap Decorate to set up your shelves. Share in Camp to visit other climbers on your ledge, even while they are offline.</p><button class="primary" id="ok">Got it</button>')
 $('ok').onclick=close
}
function bindExit(){
 updateSave()
 $('base').onclick=async()=>{
  const btn=$('base');btn.disabled=true;btn.textContent='Saving…'
  await book.flush()
  if(!btn.isConnected||book.conflict||!sheet.open)return
  if(book.pending){btn.textContent='Retry save & exit';btn.disabled=false;return}
  if(book.safe)home()
 }
}
function milestone(){
 const completed=p.n/50
 tone(523,.7,1046)
 popup('<small>'+Math.round(p.y).toLocaleString('en-US')+' m · Stage '+completed+' of 21</small><h2>'+stages[completed-1]+' cleared.</h2>'+
  '<div class="segments">'+stages.map((_,i)=>i<completed?'<i class="full"></i>':'<i></i>').join('')+'</div>'+
  '<p>Trophy earned · '+stages[completed-1]+'<br>Next up · '+stages[completed]+'<br>'+Math.floor(p.time/60)+' minutes climbed · '+p.falls+' falls</p>'+
  '<span id="syncStatus"></span><button class="primary" id="base">Save &amp; exit</button>'+
  '<button class="secondary" id="carry">Continue climbing</button><button id="setup">Open camp</button>')
 $('carry').onclick=close;$('setup').onclick=campMenu
 bindExit()
}
function pause(){
 if(sheet.open||menu||p.mode==='summit')return
 saveTrail(true)
 popup('<small>'+names[p.n]+' · '+Math.floor(p.y)+' m</small><h2>Take a breath.</h2>'+summary()+'<p>Highest point '+Math.floor(p.best)+' m · '+p.falls+' falls · '+p.clips+' clips</p><button id="resume" class="primary">Resume</button><button id="help">Controls & climbing</button><button id="sound">Sound '+(sound?'on':'off')+'</button><button id="base">Save &amp; exit</button><button id="return">Restart expedition</button>')
 $('resume').onclick=close;$('help').onclick=guide
 $('sound').onclick=()=>{
  sound=!sound;save('peak.sound',sound?'on':'off')
  if(sound)enable()
  if(gain)gain.gain.value=0
  $('sound').textContent='Sound '+(sound?'on':'off')
 }
 bindExit()
 $('return').onclick=()=>{
  popup('<small>End this attempt?</small><h2>Return to base?</h2><p>This clears your climb, collection, camp upgrades and clips '+(user?'across your signed-in devices':'on this device')+'. Remove any shared camp online from Camp.</p><button class="primary" id="stay">Keep climbing</button><button id="leave">Clear save</button>')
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
 if(!ready){location.reload();return}
 if(changing)return
 if(user!==session()){location.reload();return}
 if(book.conflict){resolveConflict();return}
 if(!hero){select(index);return}
 enable();if(gain&&sound)gain.gain.value=.22
 save('world.skin',index)
 p=restore(suspended)||start();prevMode=p.mode;avg=.025;lastPaint=performance.now();menu=false;instant=true;center();resetInputs()
 $('menu').hidden=true;$('play').hidden=false;last=performance.now()
 if(p.mode==='summit'){$('play').hidden=true;summit();return}
 if(!suspended)saveTrail(true)
 tone(330,.33,660)
}
$('results').onclick=summit
function summit(){
 const t=Math.ceil(p.time)
 popup('<small>Expedition · 21,000 / 21,000 m</small><h2>MAX Peak.</h2><p>'+window.cast[index].name.split(' ·')[0]+' reached the summit in '+Math.floor(t/3600)+'h '+Math.floor(t/60)%60+'m '+t%60+'s.</p><p>'+p.steps+' moves · '+p.clips+' clips · '+p.falls+' falls · '+countStamps()+' / 24 lookouts</p>'+encounters()+discoveries()+fieldBook(p)+collectionLog(p,stages)+(camp.tier===2?'<button class="secondary" id="finalDisplay">Display the Crown trophy</button>':'')+'<div id="award"></div><button class="primary" id="vista">Enjoy the view</button><button id="peakCamp">Camp &amp; sharing</button><button id="again">Climb again</button><a href="../?game=linkup">Arcade</a>')
 $('peakCamp').onclick=()=>campMenu('nearby')
 $('vista').onclick=close
 if($('finalDisplay'))$('finalDisplay').onclick=decorate
 $('again').onclick=()=>restartAt(0)
 award()
}
function award(){
 const el=$('award')
 if(!el)return
 if(book.maxi){
  el.innerHTML='<p>Character unlocked · The Maxi</p><a href="../?venue=summit" class="maxiAward">Enter Summit Club →</a><a href="/profile/" class="maxiAward">MAXI · View profile</a>'
 }else if(!user){
  el.innerHTML='<p>Sign in, import this climb and replay the last stage to earn MAXI on your profile.</p><button class="secondary">Sign in</button>'
  el.firstElementChild.nextElementSibling.onclick=signIn
 }else if(book.pending){
  el.innerHTML='<button class="secondary">Summit save · '+book.status()+'</button>'
  el.firstElementChild.onclick=()=>book.flush()
 }else{
  el.innerHTML='<p>This finish is saved. For MAXI status, climb the last stage signed in with a full expedition record.</p><button class="secondary">Replay from 20,000 m</button>'
  el.firstElementChild.onclick=()=>restartAt(1000)
 }
}
function restartAt(n){
 popup('<small>Summit log</small><h2>'+(n?'Replay the final stage?':'Start over?')+'</h2><p>This replaces your saved summit. '+(n?'The Crown trophy returns when you finish again.':'Your camp and collection reset.')+' Any earned MAXI badge stays on your profile.</p><button class="primary" id="accept">Continue</button><button id="cancelRun">Cancel</button>')
 $('cancelRun').onclick=summit
 $('accept').onclick=()=>{
  if(!n){clearTrail();return}
  const next=start(n)
  Object.assign(next,{...trailRecord(p),steps:p.steps,time:p.time,clips:p.clips,falls:p.falls,met:p.met,stamps:p.stamps,caves:p.caves,rescues:p.rescues})
  if(camp.n>n)camp.n=-1
  if(camp.trophy===21)delete camp.trophy
  p=next;prevMode='walk';instant=true;center();lastStamp=''
  $('play').hidden=false;close();saveTrail(true)
 }
}
let sway=0,avg=.025,queued=0
const aim=V(),desired=V(),focus=V(),project=V()
function walkAngle(){
 const wing=clamp((Math.abs(p.x)-3)/6,0,1)
 return -.26*clamp((p.z-7)/11,0,1)*(portrait?1:.67)-Math.sign(p.x)*wing*.72
}
function camera(dt){
 let fov=portrait?63:52
 if(fireside){
  const z=landing(p.n),base=p.n===0,y=p.n*20
  const hasGuest=!!visitor(p.n)
  const x=hasGuest?-.16:2.38
  desired.set(x-.22,y+1.73,z+(base?10.7:8.85))
  focus.set(x+(portrait?0:1.45),y+(portrait?-.15:.98),z+(base?4:2))
  fov=portrait?65:48
 }else if(menu){
  const shift=portrait?0:1.34
  hero.root.position.set(0,0,9);hero.root.rotation.y=pi+.22
  desired.set(.36,1.13,portrait?4.23:5.1)
  focus.set(shift,portrait?1.16:1.04,9)
  fov=portrait?64:48
 }else{
  const onWall=p.mode!=='walk'&&p.mode!=='summit'
  const encounter=portrait&&!free&&p.mode==='walk'&&feature(p)
  // Frame the climber and all reachable holds together at narrow aspect ratios.
  const exits=onWall&&!free&&p.hold?options(p):[]
  const left=Math.min(p.x,...exits.map(o=>o.x)),right=Math.max(p.x,...exits.map(o=>o.x))
  const mid=(left+right)/2
  const spread=(right-left)/2
  const fit=spread/(Math.tan(fov*pi/360)*cam.aspect*.78)
  let r=onWall?(portrait?5.27:5.1):encounter?8.8:portrait&&p.n%4===1?9.6:stop(p.n)&&portrait?7.75:5.54
  if(exits.length)r=Math.max(r,fit)
  const wide=!onWall&&p.mode==='walk'&&clearing(p.n)
  if(wide&&!free){
   fov=portrait?69:58
   r=portrait?6.7:6.45
  }
  const target=onWall&&!free&&!reduced?-1.06*Math.sin(p.x*.49)*clamp(1.6-spread,0,1):0
  sway+=(target-sway)*(instant?1:1-Math.exp(-dt*2.6))
  const side=free||!onWall?0:sway
  const a=p.mode==='summit'?pi+.28*Math.sin(time*.27):!onWall&&!free&&!turning?walkAngle():orbit+side
  const h=onWall?1.67+Math.abs(side)*1.63:wide?3.45:2.6
  desired.set(p.x+Math.sin(a)*r,p.y+h+tilt*r,p.z+Math.cos(a)*r)
  if(!onWall&&p.n<levels){
   desired.y=Math.max(p.y+.77,desired.y)
   if(Math.abs(desired.x)<width(p.n)+3)desired.z=Math.max(desired.z,landing(p.n)+1.24)
   // Raise the camera over the hut when looking back down the approach.
   if(stop(p.n)&&Math.abs(desired.x-3.2)<2.4&&desired.z<landing(p.n)+5)desired.y=Math.max(p.y+4.6,desired.y)
   if((desired.x-p.x)**2+(desired.z-p.z)**2<3.5)desired.y=p.y+4.15
  }
  focus.set(p.x-side*.47,p.y+(onWall?1.29:1.18),p.z)
  if(exits.length){
   const shift=(mid-p.x)*clamp(spread,0,1)
   desired.x+=shift;focus.x+=shift
  }
  if(!turning&&(encounter==='fox'||encounter==='cave'))focus.x+=clamp(zone(p).side*3.1-p.x,-2.9,2.9)*.48
  if(encounter==='rescue')focus.x-=.39
  const detour=wide&&!free&&!turning&&landmark(p.n)
  if(detour&&Math.abs(p.x-detour.x)<6.4){
   const f=clamp((6.4-Math.abs(p.x-detour.x))/4,0,1)
   desired.x+=(p.x-detour.side*1.2-desired.x)*f
   desired.y+=f*1.32
   desired.z=Math.max(desired.z,detour.center+5.7*f)
   focus.x+=(detour.x-focus.x)*f*.68
   focus.z+=(detour.center-focus.z)*f*.46
  }
 }
 const blend=instant?1:1-Math.exp(-dt*8)
 cam.position.lerp(desired,blend);aim.lerp(focus,blend)
 cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(aim);cam.updateMatrixWorld();instant=false
}
function hud(input){
 const q=p.hold,next=pick||choose(p,input.x)
 const climbing=p.mode==='cling',walking=p.mode==='walk'
 $('zone').textContent=names[p.n];$('alt').textContent=Math.floor(p.y).toLocaleString('en-US')
 const leg=region(p.n)
 $('leg').textContent='STAGE '+(leg+1)+' / 21'
 const progress=clamp((p.y-leg*1000)/10,0,100)+'%'
 $('scale').firstChild.style.height=progress;$('scale').lastChild.style.bottom=progress
 $('energy').style.transform='scaleX('+p.grip/100+')'
 $('energy').style.background=p.grip<25?'#ff6f54':p.grip<50?'#ffda49':'var(--mint)'
 $('clip').hidden=walking
 $('grip').hidden=walking
 const bag=$('pack')
 bag.hidden=!walking||free
 if(!bag.hidden){
  bag.children[1].firstChild.style.width=p.pack.food+'%'
  bag.children[2].firstChild.style.width=p.pack.heat+'%'
  bag.classList.toggle('low',Math.min(p.pack.food,p.pack.heat)<=20)
  bag.setAttribute('aria-label','Open pack. Food '+Math.round(p.pack.food)+'%, warmth '+Math.round(p.pack.heat)+'%')
 }
 $('clip').disabled=free||q?.loose||!climbing||!p.bolts||p.anchor===q
 $('clip').textContent=p.anchor&&p.anchor===q?'Safe':'Clip ×'+p.bolts
 const hands=!walking&&p.mode!=='fall'&&!free
 $('buttons').classList.toggle('onRock',hands)
 $('jump').hidden=!walking||free
 for(const [id,side] of [['leftHand',-1],['rightHand',1]]){
  const b=$(id)
  b.hidden=!hands;b.disabled=!climbing
  b.classList.toggle('loaded',p.hand===side&&!q?.rest)
  b.lastElementChild.textContent=p.hand===side&&!q?.rest?'−6':side===-1?'Z':'X'
 }
 const approaching=p.mode==='reach'&&p.clock>p.duration-.26

 const task=feature(p),event=visitor(p.n)
 $('play').style.setProperty('--squall',sky.force.toFixed(2))
 $('storm').hidden=!sky.warning
 $('storm').textContent=sky.warning
 $('visit').hidden=free||!(walking&&(stop(p.n)||['beacon','rescue','cave'].includes(task))||climbing&&p.tea>0)
 $('visit').textContent=climbing?'Tea ×'+p.tea:event?(inPerson(event.story)?'Meet ':'Radio · ')+event.story[1]:'Shelter'
 if(task==='beacon')$('visit').textContent='Answer SOS'
 if(task==='rescue')$('visit').textContent='Help IcyEuro'
 if(task==='cave')$('visit').textContent='Enter cave'
 $('visit').disabled=climbing&&p.grip>=100
 const offset=p.z-landing(p.n)
 const distance=Math.hypot(p.x,offset-1.6)
 const sideTrail=walking&&!free&&landmark(p.n)
 const here=sideTrail&&atSite(p,sideTrail)
 const site=walking&&!free&&nearest(p,offset),goal=walking&&supplies.tracked()
 if(site){
  $('visit').textContent=verbs[site.id];$('visit').hidden=false
 }else if(here){
  $('visit').textContent=completed(p,sideTrail)?'Field notes':sideTrail.action;$('visit').hidden=false
 }else if(walking&&!free&&doorstep){
  $('visit').textContent=doorstep.id?'Visit camp':'Go inside';$('visit').hidden=false
 }else if(walking&&!free&&!stop(p.n)&&p.pack.lit&&!task){
  $('visit').textContent='Campfire';$('visit').hidden=false
 }
 const exploring=walking&&(Math.abs(p.x)>4||offset>7)
 const nearFlag=walking&&clearing(p.n)&&Math.abs(p.x)>span(p.n,Math.sign(p.x))-3.6
 const lead=sideTrail&&!completed(p,sideTrail)&&!goal&&!site&&!here&&(Math.abs(p.x)<2.5||p.x*sideTrail.side>0)
 const target=goal||(lead?sideTrail:null)
 const bearing=Math.atan2((target?target.x:0)-p.x,offset-(target?target.d:1.6))+(turning?orbit:walkAngle())
 const trailHint=nearFlag&&!turning?'Vista · Tap View to look around':!p.n&&Math.abs(p.x)<3.2&&offset>8&&!turning?'Open Pack to find supplies':'Climb · '+Math.round(distance)+' m'
 const msg=free?'Drag to explore · Reset to move':p.mode==='fall'?(p.broken?'Rock gave way!':p.anchor?'Rope catching…':'Slipped!'):p.notice>0?p.flash:
 walking?(exploring||turning&&distance>3?trailHint:p.n===0?'Move up to the rock · Drag left pad':'Move toward the wall'):
 (climbing||approaching)&&q.rest&&p.grip<95?(input.up<.2?'Recovering grip…':'Release to recover grip'):climbing&&next?.step?'Leap the gap':
 climbing&&p.grip<24?'Low grip · Clip now':climbing&&q.line===0?'Left · Rest shelves     Right · Leaps':
 p.n===0&&p.steps<6?'Follow the white rings':''
 const hint=task==='fox'?(zone(p).side===1?'Follow the fox →':'← Follow the fox'):
  task==='cave'?'You found a hidden cave':task==='beacon'?'Distress signal · Tap Answer SOS':
  task==='rescue'?'IcyEuro needs a line':task==='climb'||walking&&p.mission===leg?'Rescue · Climb to '+(zone(p).call+2)*20+' m':''
 const test=climbing&&!free&&challenge(p,next)
 const timing=test?.cursor!=null
 $('balance').hidden=!timing
 if(timing){
  $('balance').style.setProperty('--band',test.width*100+'%')
  $('balance').firstChild.style.left=test.cursor*100+'%'
 }
 const list=climbing||walking&&distance<6||approaching?options(p):[]
 const loose=climbing&&q.loose
 $('message').classList.toggle('danger',!!loose)
 const cue=climbing&&!free&&q.row!==24&&(
  loose?'Loose rock · '+Math.max(0,looseLimit(p.n)-p.clock).toFixed(1)+'s · Move now':
  timing?(p.notice&&p.flash.startsWith('Missed')?p.flash:(next.step?'Leap':'Reach')+' · Press a hand in gold'):
  pick?'Hold selected · Choose a hand':
  q.rest&&p.grip<87?'Release to refill grip':
  list.some(o=>o.bridge)?(list.some(o=>o.loose)?'Blue crosses over · Red crumbles':'Blue crosses over · White stays'):
  q.bridge?'Choose your exit · Left or right':
  !q.line?'Left for rests · Right for leaps':
  test?.direction?(test.direction<0?'Reach left or aim at the ring':'Reach right or aim at the ring'):
  p.grip<24?'Low grip · Clip or use tea':'Alternate hands · Left / Right')
 const tracking=goal&&!site&&!free
 const clue=lead?sideTrail.name+' · '+Math.ceil(Math.hypot(p.x-sideTrail.x,offset-sideTrail.d))+' m':''
 const text=free?msg:site?'Tap '+verbs[site.id]:tracking?labels[goal.id]+' · '+Math.ceil(Math.hypot(p.x-goal.x,offset-goal.d))+' m':here&&!completed(p,sideTrail)?sideTrail.name+' · Stop '+(sideTrail.i+1)+' of 4':walking&&p.notice>0&&!p.flash.startsWith('Explore ')?p.flash:hint||cue||clue||msg
 const message=$('message')
 if(message.textContent!==text)message.textContent=text
 const pointing=tracking||lead&&text===clue||walking&&!free&&text===trailHint&&text.startsWith('Climb ·')
 message.classList.toggle('pointing',pointing)
 if(pointing)message.style.setProperty('--bearing',bearing+'rad')
 targets.forEach((o,i)=>{
  const node=o.node=list[i]
  o.el.hidden=!node
  if(!node)return
  project.set(node.x,node.y+.13,node.z+.1).project(cam)
  o.x=(1+project.x)*w/2;o.y=(1-project.y)*h/2
  o.el.hidden=project.z>1||free
  o.el.className=[node===next?'hot':'',node.rest?'rest':node.loose?'fragile':node.bridge?'cross':'',node===pick?'aimed':''].join(' ')
  o.el.textContent=node.loose?'!':node.bridge?'↔':node===pick?'✓':''
  o.el.style.transform='translate3d('+(o.x-12)+'px,'+(o.y-12)+'px,0)'
 })
}
function frame(now){
 requestAnimationFrame(frame)
 if(room&&sheet.open&&!document.hidden){
  if(now-last<33)return
  last=now;interior??=roomRenderer()
  interior(renderer,w,h,now*.001,room.tier,colors[room.color],reduced,room)
  return
 }
 if(document.hidden||sheet.open&&!fireside||!hero)return
 if((menu||fireside||p.mode==='summit')&&now-last<33)return
 const dt=clamp((now-last)/1000,0,.1)
 last=now;time+=dt
 if(event==='trail'){outing.draw(dt,w,h);return}
 if(event==='cave'){
  const j=sequence.length-Math.ceil(showing/.88)
  if(showing>0)showing=Math.max(0,showing-dt)
  const lit=showing>0&&showing%.88>.15?sequence[j]:-1
  cavern.render(renderer,time,w,h,lit)
  if($('missionText').dataset.demo&&$('missionText').dataset.lit!==String(lit)){
   $('missionText').dataset.lit=String(lit)
   $('missionText').textContent=lit<0?'Watch the crystals':'Watch · '+['1 Ice','2 Sun','3 Rose'][lit]
   $('fieldTools').querySelectorAll('.gemKeys button').forEach((b,i)=>b.classList.toggle('lit',lit===i))
   if(lit>=0)tone([330,440,550][lit],.24,660)
  }
  if(showing===0&&$('missionText').dataset.demo){
   delete $('missionText').dataset.demo
   $('missionText').textContent='Repeat the order · 0 / '+sequence.length
  }
  return
 }
 if(event==='rescue'){
  needle=.5+.47*Math.sin(time*(reduced?1.45:2.36))
  $('cursor').style.left=(needle*100)+'%'
 }
 const control=input()
 sky=menu?{level:0,force:0,warning:''}:front(p,weather.level)
 if(mouseAction||pick&&p.mode==='walk')queued=.28
 if(free||menu)queued=0
 if(!menu&&!free&&!fireside&&!event){
  const stamps=p.stamps
  const steps=Math.ceil(dt/.016)
  for(let i=0;i<steps;i++){
   const use=(i===0&&handPress||queued>0)&&(p.mode==='cling'||p.mode==='walk')
   tick(p,dt/steps,{weather:sky.level,...(use?{...control,action:mouseAction&&!pick}:{x:control.x,up:control.up})})
   queued=use?0:Math.max(0,queued-dt/steps)
  }
  if(p.stamps!==stamps){
   const name=newFind({...p,stamps},p)
   if(name){p.flash='Cabin find · '+name;p.notice=3;tone(680,.34,1020)}
  }
  mouseAction=false
  if(handPress||p.mode!=='cling'&&!queued||pick&&!options(p).includes(pick))pick=null
  handPress=0
  if(p.mission!==-1&&(zone(p)?.stage!==p.mission||p.n>zone(p).call+2))p.mission=-1
  saveTrail()
  if(prevMode!==p.mode){
   if(p.mode==='walk'&&prevMode==='mantle'){
    const special=feature(p)
    if(special==='fox'||special==='beacon'||special==='rescue'){
     p.wait=2.4
     tone(special==='fox'?660:385,.32,790)
    }
   }
   if(p.mode==='walk'&&prevMode==='mantle'&&stop(p.n)){
    if(p.n%50===0)milestone()
    else if(visitor(p.n))openFire()
    else{p.wait=2;p.notice=1.9;p.flash='Shelter · Stock up on tea'}
   }
   if(p.mode==='cling')tone(p.hold.loose?145:p.hold.rest?460:245,p.hold.loose?.41:.11,p.hold.loose?49:135)
   if(p.mode==='fall'){tone(235,.48,51);if(p.broken)tone(84,.35,32)}
   if(p.mode==='mantle')tone(330,.37,640)
   if(p.mode==='summit'){
    tone(440,.8,880);$('play').hidden=true
    setTimeout(()=>{if(!menu&&!blocked&&p.mode==='summit')summit()},1800)
   }
   if(p.mode==='reach'&&prevMode==='walk')center()
   prevMode=p.mode
  }
  if(!drag&&!turning){orbit*=Math.exp(-dt*2);tilt*=Math.exp(-dt*2)}
 }
 if(wind)wind.frequency.value=290+sky.force*710+Math.min(580,p.y*.14)+Math.sin(time*.9)*59
 hero.update(p,dt,menu)
 camera(dt)
 landscape(cam,time,sky.level,p.stamps,sky.force,reduced,p)
 land.trail(p,time,menu||fireside)
 drawWild(p,time,dt,menu||fireside)
 drawSupplies(p,time,menu||fireside||!!event,reduced,supplies.tracked()?.id)
 drawFire(p,camp,people,time,dt,menu)
 if(crackle)crackle.gain.value=fireside?.85:!menu&&p.mode==='walk'&&(stop(p.n)||p.pack.lit)?.36:0
 doorstep=drawCamp(p,menu?{n:-1}:camp,menu?[]:people,time,dt)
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
 if(!menu&&p.n<levels&&!fireside)hud(control)
 avg+=(dt-avg)*.06
 if(!menu&&now-lastPaint>3600){
  if(avg>.039&&quality>.63){quality-=.13;resize()}
  lastPaint=now
 }
 renderer.render(scene,cam)
}
canvas.onwebglcontextlost=e=>{e.preventDefault();pause()}
canvas.onwebglcontextrestored=resize
boot();requestAnimationFrame(frame)

function saveTrail(force=false,displayChange=false){
 if(menu||!p||blocked||transferring)return
 if(p.mode==='summit'&&suspended?.n===levels&&!displayChange)return
 if(p.mode==='summit')force=true
 if(!force&&p.mode==='walk'&&suspended?.n===p.n&&p.time-suspended.time>=10){
  force=suspended.walkX==null||Math.hypot(p.x-suspended.walkX,p.z-suspended.walkZ)>1.8
 }
 if(!force&&(!['walk','cling','mantle'].includes(p.mode)||lastStamp===p.n+'-'+p.steps+'-'+p.falls+'-'+p.clips+'-'+p.stamps))return
 lastStamp=p.n+'-'+p.steps+'-'+p.falls+'-'+p.clips+'-'+p.stamps
 suspended={...snapshot(p,camp),skin:index}
 book.write(suspended)
 if(force||p.mode==='walk')book.flush()
}
function label(){
 const resumed=restore(suspended)
 return resumed?.mode==='summit'?'View summit':resumed?'Continue · '+height(suspended):'Start ascent  ↑'
}
function clearTrail(){
 suspended=null;lastStamp='';camp={n:-1,color:0,tier:0}
 book.write(null);book.flush()
 home();$('begin').textContent=label()
}
async function refresh(){
 try{weather=forecast(await market())}catch{weather=forecast(null)}
}
let syncing=false,lastSync=0,version=0,published=''
function shared(on){
 version++;sharing=on;lastSync=0;published='';people=[];mail=[]
 $('camp').classList.toggle('shared',on);$('camp').textContent='Camp'
}
async function sync(){
 if(syncing||!sharing||menu||document.hidden)return
 if(user!==session()){shared(false);return}
 const current=version
 syncing=true;lastSync=performance.now()
 try{
  const display=selection(camp)
  const key=camp.tier===2&&camp.n>=0?camp.n+'-'+JSON.stringify(display):''
  const publish=key&&published!==key&&!book.pending&&!blocked
  const r=await send('sync',{...(publish?{display}:{}),skin:index,x:p.x,y:clamp(p.y,0,peak),...(p.mode==='walk'?{walkZ:p.z}:{}),camp:camp.n,color:camp.color,tier:camp.tier})
  if(current===version&&user===session()){
   if(!key||r.published)published=key
   people=r.people;mail=r.notes;connected=true
   $('camp').textContent=people.length?'Camp · '+people.length:'Camp'
  }
 }catch{if(current===version){people=[];connected=false;$('camp').textContent='Retrying'}}
 finally{syncing=false;if(sheet.open)showNearby()}
}
function openFire(reply=''){
 if(p.mode!=='walk'||!stop(p.n))return
 const person=visitor(p.n),story=person?.story
 const seen=person&&!!(p.met&(1<<person.stage))
 const stockLabel=p.stocked===p.n?'Tea collected':p.tea===2?'Flask full':'Take hot tea'
 popup('<small>'+p.n*20+' m · '+(story?(inPerson(story)?'Fireside story':'Camp radio'):'Mountain shelter')+'</small><h2>'+(story?story[1]:'Warm up')+'</h2>'+
  '<p>'+(story?(reply||story[2]):'Fill your flask here. On the wall, tap Tea to restore up to 45 grip. Each shelter has one serving.')+'</p>'+
  (person&&!seen?'<div class="replies"><button class="secondary" id="one">'+story[3]+'</button><button class="secondary" id="two">'+story[4]+'</button></div>':'')+
  '<button class="primary" id="take" '+(p.stocked===p.n||p.tea===2?'disabled':'')+'>'+stockLabel+' · '+p.tea+'/2</button>'+
  '<button id="firePack" class="secondary">Cook &amp; warm up</button><button id="depart">Back to the trail</button>')
 fireside=true;sheet.classList.add('fireside');$('play').hidden=true;hero.root.visible=false
 if(gain&&sound)gain.gain.value=.22
 if(person&&!seen)for(const id of ['one','two'])$(id).onclick=()=>{
  const met=p.met
  if(meet(p)){
   const name=newFind({...p,met},p)
   saveTrail(true);openFire(story[id==='one'?5:6]+(name?'<br><small>Cabin find · '+name+'</small>':''));tone(419,.31,790)
  }
 }
 $('take').onclick=()=>{if(stock(p)){saveTrail(true);openFire(reply);tone(330,.28,660)}}
 $('firePack').onclick=()=>supplies.open()
 $('depart').onclick=()=>{p.wait=0;close()}
}
$('visit').onclick=()=>{
 const site=nearest(p,p.z-landing(p.n))
 if(site){supplies.gather(site);return}
 if(!free&&atSite(p)){outing.open(landmark(p.n));return}
 if(doorstep&&p.mode==='walk'&&!free){enterCamp(doorstep);return}
 const k=feature(p)
 if(['beacon','rescue','cave'].includes(k)){enterField(k);return}
 if(p.mode==='walk'&&p.pack.lit&&!stop(p.n))supplies.open()
 else if(p.mode==='walk')openFire()
 else if(sip(p)){saveTrail(true);tone(400,.25,620)}
}
function discoveries(){
 const a=zone(p)
 const next=a&&p.mission===a.stage?' · SOS at '+(a.call+2)*20+' m':''
 return '<div class="logbook">'+tally(p.caves)+'/21 caves · '+tally(p.rescues)+'/21 rescues'+next+'</div>'
}
function encounters(){
 const visits=inns.filter(a=>p.met&(1<<a.stage))
 if(!visits.length)return '<div class="logbook">Tea '+p.tea+'/2 · No stories collected yet</div>'
 return '<details class="logbook"><summary>Tea '+p.tea+'/2 · Fireside stories '+visits.length+'/21</summary>'+
 visits.map(a=>'<p><b>'+a.story[1]+' · '+a.n*20+' m</b><br>'+a.story[2]+'</p>').join('')+'</details>'
}
function countStamps(){return p.stamps.toString(2).replaceAll('0','').length}
function campMenu(tab='home',status=''){
 if(typeof tab!=='string')tab='home'
 const linked=!!user&&session()===user
 const walk=p.mode==='walk'&&p.n<levels,here=walk&&camp.n===p.n
 const tier=camp.tier,price=cost[tier],title=dwellings[tier]
 const tabs={home:'My camp',nearby:'Nearby',book:'Guestbook'}
 popup('<div class="basecamp"><small>'+Math.floor(p.y)+' m · '+names[Math.min(p.n,levels-1)]+'</small>'+
  '<nav>'+Object.entries(tabs).map(([k,v])=>'<button id="tab-'+k+'" aria-pressed="'+(tab===k)+'">'+v+'</button>').join('')+'</nav>'+
  '<div id="panel"></div><div id="notice" role="status"></div><button id="back">Back to climb</button></div>')
 for(const k of Object.keys(tabs))$('tab-'+k).onclick=()=>campMenu(k)
 $('back').onclick=p.mode==='summit'?summit:close
 if(p.mode==='summit')$('back').textContent='Back to summit'
 const panel=$('panel'),notice=$('notice')
 notice.textContent=status
 if(tab==='book'){
  panel.innerHTML='<h2>Guestbook</h2><small>Last 7 days</small>'
  if(!linked){panel.innerHTML+='<button id="login" class="secondary">Sign in for visits &amp; gifts</button>';$('login').onclick=signIn;return}
  guestbook(panel,notice)
  return
 }
 if(tab==='home'){
  panel.innerHTML='<h2>'+title+'</h2><div class="buildSteps">'+dwellings.map((s,i)=>'<i class="'+(tier>=i?'built':'')+'"></i>').join('')+'</div>'+
   '<p>'+(here?'Set up here':camp.n<0?'Packed for the trail':'Pitched at '+camp.n*20+' m')+' · '+p.pack.wood+' wood in pack<br>'+
   ['Rest to 55% warmth. Insulate to reach 85%.','Rest to 85% warmth. Build a cabin for a stove.','Full warmth and a stove on this ledge.'][tier]+'</p>'+
   (here?'<button class="primary" id="enter">Go inside</button>'+
    (price?'<button class="secondary" id="upgrade" '+(p.pack.wood<price?'disabled':'')+'>'+(tier?'Build cabin':'Insulate tent')+' · '+price+' wood</button>':''):
    '<button class="primary" id="pitch" '+(walk?'':'disabled')+'>'+(walk?(camp.n<0?'Set up ':'Move here · ')+title.toLowerCase():'Find a flat ledge')+'</button>')+
   '<div id="palette"></div>'+
   '<button class="secondary" id="campPack">Pack · '+Math.round(p.pack.food)+'% food · '+Math.round(p.pack.heat)+'% warmth</button>'+
   (walk&&stop(p.n)?'<button class="secondary" id="fireLink">Visit campfire</button>':'')+
   (here?'<button id="pitch">Pack up · Keep upgrades</button>':'')+
   fieldBook(p)+collectionLog(p,stages)+'<details><summary>Trail log &amp; conditions</summary>'+summary()+'<div id="trail">'+(sky.warning?sky.warning+' · ':'')+weather.text+' · '+countStamps()+' / 24 lookouts</div>'+
   encounters()+discoveries()+'<div class="logbook">'+(p.n>=1040?'Final ridge':'Next shelter · '+((Math.floor(p.n/10)+1)*200)+' m')+'</div></details>'
  const changed=()=>{saveTrail(true,true);lastSync=0;campMenu();sync()}
  $('campPack').onclick=()=>supplies.open()
  if($('fireLink'))$('fireLink').onclick=()=>openFire()
  if(here)$('enter').onclick=()=>enterCamp({camp:p.n})
  if($('upgrade'))$('upgrade').onclick=()=>{if(upgrade(p,camp)){tone(440,.3,780);changed()}}
  $('pitch').onclick=()=>{if(walk){camp.n=here?-1:p.n;changed()}}
  colors.forEach((color,i)=>{
   const b=document.createElement('button')
   b.style.background=color;b.setAttribute('aria-label',['Ember','Mint','Rose','Glacier'][i]);b.setAttribute('aria-pressed',camp.color===i)
   b.onclick=()=>{if(camp.color!==i){camp.color=i;changed()}}
   $('palette').append(b)
  })
  return
 }
 panel.innerHTML='<h2>Nearby camps</h2><p>'+(sharing?'Visit camps on your ledge, even if the owner is offline. Visits appear in their guestbook.':'Share this session to find other climbers and visit their camps.')+'</p><div id="visitors"></div>'+
  '<button class="secondary" id="share">'+(sharing?'Stop sharing & remove camp online':linked?'Share mountain':'Sign in to share')+'</button>'
 async function hide(){
  shared(false);$('share').disabled=true
  try{
   while(syncing)await new Promise(r=>setTimeout(r,100))
   await send('hide')
   if(notice.isConnected)campMenu('nearby','Online camp removed.')
  }catch{if(notice.isConnected)campMenu('nearby','Updates paused. Could not remove camp. Retry below.')}
 }
 $('share').onclick=()=>{
  if(sharing){hide();return}
  if(!linked){signIn();return}
  popup('<small>Shared mountain</small><h2>Climb together?</h2><p>Nearby climbers can see your character, in-game position and public display name. Private names appear as Climber.</p><p>People on your ledge can visit your camp and see your selected decor for 7 days after your last update. Visits and notes go in the host’s guestbook for 7 days.</p><p>Stop sharing under Nearby to remove your online camp, visits and notes. Gifts already sent stay with the recipient.</p><button id="join" class="primary">Share this session</button><button id="cancelShare">Go back</button>')
  $('cancelShare').onclick=()=>campMenu('nearby')
  $('join').onclick=async()=>{
   const btn=$('join');btn.disabled=true;btn.textContent='Finding camps…'
   shared(true);connected=false;await sync()
   if(btn.isConnected&&sheet.open&&!blocked)campMenu('nearby')
  }
 }
 if(!sharing&&linked)send('check').then(r=>{
  if(!r.shared||!notice.isConnected)return
  const b=document.createElement('button');b.textContent='Remove previous online camp & notes';b.onclick=hide;notice.append(b)
 }).catch(()=>{if(notice.isConnected)notice.textContent='Could not check previous shared camp.'})
 if(sharing)showNearby()
}
function showNearby(){
 const list=$('visitors')
 if(!list||!sharing)return
 list.replaceChildren()
 if(!connected||!people.length){list.textContent=connected?'No nearby climbers yet.':'Reconnecting…';return}
 for(const r of people){
  const at=r.camp===p.n&&p.mode==='walk'
  const b=document.createElement('button')
  b.className='secondary';b.disabled=!at
  b.textContent=r.name+' · '+(Number.isInteger(r.skin)?'Online':'Offline')
  const line=document.createElement('small')
  line.textContent=r.camp<0?'Climbing · '+Math.floor(r.y)+' m':(at?'Visit ':'')+dwellings[r.tier??0]+' · '+r.camp*20+' m'+(at?' →':'')
  b.append(line);b.onclick=()=>enterCamp(r);list.append(b)
 }
}
async function enterCamp(r){
 if(p.mode!=='walk'||r.camp!==p.n||blocked)return
 if(!r.id){showRoom(ownRoom());return}
 if(!sharing)return
 popup('<small>Shared mountain</small><h2>Visiting camp…</h2><button id="leaveVisit">Back</button>')
 const back=$('leaveVisit')
 back.onclick=()=>campMenu('nearby')
 try{
  if(performance.now()-lastSync>2500)await sync()
  if(!back.isConnected||!sheet.open||!sharing)return
  const {host}=await send('visit',{peer:r.id,camp:r.camp})
  if(back.isConnected&&sheet.open&&sharing)showRoom(host)
 }catch{if(back.isConnected&&sheet.open)campMenu('nearby','Camp unavailable. Check your connection or try another camp.')}
}
function ownRoom(){return {camp:camp.n,tier:camp.tier,color:camp.color,...selection(camp)}}
function previewRoom(host){
 room=host;sheet.classList.add('inCamp');$('play').hidden=true
}
function decorate(){
 const summitView=p.mode==='summit'
 if(camp.tier!==2||!summitView&&(p.mode!=='walk'||camp.n!==p.n))return
 studio({p,camp,stages,popup,preview:previewRoom,cancel:()=>summitView?summit():showRoom(ownRoom()),apply:display=>{
  camp={n:camp.n,color:camp.color,tier:2,...display}
  saveTrail(true,true)
  tone(523,.22,784)
  if(summitView)summit()
  else showRoom(ownRoom(),'Room updated · '+(displayName(camp,stages)||'Cabin ready'))
  if(sharing)book.flush().then(()=>{lastSync=0;sync()})
 }})
}
function showRoom(host,status=''){
 const guest=!!host.id,limit=[55,85,100][host.tier]
 popup('<div class="cabinPanel"><small id="host"></small><h2>'+dwellings[host.tier]+'</h2>'+
  '<div id="roomStatus" role="status"></div><div class="roomActions">'+
  '<button class="primary" id="rest" '+(p.pack.heat>=limit?'disabled':'')+'>'+(p.pack.heat>=limit?'Rested':'Warm to '+limit+'%')+'</button>'+
  (guest?'<button class="secondary" id="write">Leave note</button><button class="secondary" id="give">Leave supplies</button>':
   '<button class="secondary" id="insidePack">'+(host.tier===2?'Use stove':'Trail pack')+'</button><button class="secondary" id="insideBook">Guestbook</button>')+
  '<button class="secondary" id="outside">Go outside</button></div>'+
  (!guest&&host.tier===2?'<button id="decorate">Decorate cabin</button>':'')+'<div id="choices"></div></div>')
 previewRoom(host)
 $('host').textContent=(guest?host.name+' · '+(host.online?'Online':'Offline'):'My camp')+' · '+p.n*20+' m'
 const msg=$('roomStatus'),choices=$('choices')
 msg.textContent=status||displayName(host,stages)||(!guest&&host.tier===2?'Stove ready · No wood needed':'Warmth '+Math.round(p.pack.heat)+'%')
 $('outside').onclick=close
 $('rest').onclick=()=>{if(rest(p,host.tier)){saveTrail(true);showRoom(host,'Rested · '+Math.round(p.pack.heat)+'% warmth')}}
 if(!guest){
  if($('decorate'))$('decorate').onclick=decorate
  $('insidePack').onclick=()=>supplies.open()
  $('insideBook').onclick=()=>campMenu('book')
  return
 }
 const option=(label,fn,disabled=false)=>{
  const b=document.createElement('button');b.className='secondary';b.textContent=label;b.onclick=fn;b.disabled=disabled;choices.append(b)
 }
 $('write').onclick=()=>{
  choices.replaceChildren()
  notes.forEach((note,i)=>option(note,async()=>{
   choices.replaceChildren();msg.textContent='Sending…'
   try{await send('note',{peer:host.id,msg:i});msg.textContent='Note left in guestbook.'}
   catch{msg.textContent='Could not leave a note. Try again later.'}
  }))
  choices.scrollIntoView({block:'nearest'})
 }
 $('give').onclick=()=>{
  choices.textContent='One gift per person every 24 hours. Unclaimed gifts expire after 7 days.'
  for(const [item,label] of Object.entries(gifts))option(label+' · '+p.pack[item]+' in pack',()=>{
   choices.textContent='This will remove one item from your pack.'
   option('Send 1 '+label,async()=>{
    const ok=await exchange('give',{peer:host.id,camp:host.camp,item})
    if(!blocked)showRoom(host,ok?'Gift left at camp.':'Could not confirm gift. Check your pack, gift limit and connection.')
   })
   option('Cancel',()=>showRoom(host))
  },!p.pack[item])
  choices.scrollIntoView({block:'nearest'})
 }
}
async function exchange(action,body){
 if(transferring||blocked||p.mode!=='walk')return false
 saveTrail(true);transferring=true;sheet.inert=true
 const status=$('choices')||$('notice')
 if(status)status.textContent=action==='give'?'Leaving supplies…':'Collecting supplies…'
 try{
  suspended=await book.transfer(action,body)
  p.pack={...suspended.pack}
  return true
 }catch{return false}
 finally{sheet.inert=false;transferring=false}
}
async function guestbook(panel,notice){
 const list=document.createElement('div')
 list.className='entries';list.textContent='Opening guestbook…';panel.append(list)
 try{
  const {visits,gifts:inbox}=await send('guestbook')
  if(!panel.isConnected)return
  list.replaceChildren()
  if(inbox.length){
   const available=p.mode==='walk'&&weight(p.pack)<capacity
   list.textContent=available?'Supplies left for you':'Reach a ledge with a free pack slot to collect.'
   for(const {name,peer,sent,item} of inbox){
    const b=document.createElement('button');b.className='secondary';b.disabled=!available
    b.textContent='Collect 1 '+gifts[item]+' · '+name
    b.onclick=async()=>{
     const ok=await exchange('claim',{peer,sent,item})
     if(!blocked)campMenu('book',ok?'Added to your pack.':'Could not confirm pickup. Check your pack and connection.')
    }
    list.append(b)
   }
  }
  if(!visits.length&&!mail.length&&!inbox.length)list.textContent='No visits yet. Share your camp under Nearby so climbers can stop by while you’re away.'
  for(const r of visits.length?visits:mail){
   const el=document.createElement('p')
   el.textContent=r.name+(r.seen?' · '+r.camp*20+' m · '+new Date(r.seen).toLocaleDateString():'')+(notes[r.msg]?'\n“'+notes[r.msg]+'”':'')
   list.append(el)
  }
 }catch{list.textContent='Could not open guestbook. Try again later.'}
}
$('camp').onclick=campMenu
addEventListener('pagehide',()=>saveTrail(true))
addEventListener('storage',()=>{if(user!==session()){shared(false);location.reload()}})
refresh();setInterval(()=>{if(!document.hidden)refresh()},180000)
setInterval(()=>{if(sharing&&!menu&&performance.now()-lastSync>=5000)sync()},1000)

function height(s){
 return Math.floor(restore(s)?.y||0).toLocaleString('en-US')+' m'
}
function summary(){
 const a=menu?restore(suspended)||start():p
 const leg=region(a.n),meters=Math.floor(a.y),target=(leg+1)*1000
 const next=lookouts.find((q,i)=>q.n>=a.n&&!(a.stamps&(1<<i)))
 return '<div id="summary"><b>Stage '+(leg+1)+' / 21 · '+stages[leg]+'</b>'+
  '<progress max="1000" value="'+clamp(meters-leg*1000,0,1000)+'"></progress>'+
  Math.max(0,target-meters)+' m to '+target.toLocaleString('en-US')+' m'+
  (next?'<br>Next lookout · '+(next.n*20).toLocaleString('en-US')+' m':'')+
  (!user?'<br>Sign in by 20,000 m for MAXI status.':'')+'<span id="syncStatus">'+book.status()+'</span></div>'
}
function updateSave(){
 if(book.maxi&&!roster.includes(2))roster.push(2)
 $('members').hidden=!book.maxi
 if($('award'))award()
 $('journal').textContent=book.status()
 if($('syncStatus'))$('syncStatus').textContent=book.status()
 if($('base')&&!book.pending)$('base').disabled=!book.safe
 if(book.conflict&&!blocked&&ready)resolveConflict()
}
function applyCheckpoint(){
 suspended=book.current
 const t=suspended?.camp
 camp=t&&Number.isInteger(t.n)&&t.n>=-1&&t.n<=Math.min(suspended.n,levels-1)&&Number.isInteger(t.color)&&colors[t.color]?{n:t.n,color:t.color,tier:[1,2].includes(t.tier)?t.tier:0,...(t.tier===2?earned(suspended,t):{})}:{n:-1,color:0,tier:0}
 const wanted=window.originalSkin(suspended?.skin??preferred)
 index=wanted===2&&!book.maxi?0:wanted
 lastStamp=''
}
async function boot(){
 $('journal').disabled=true
 $('prev').disabled=$('next').disabled=true
 const original=index,model=select(index)
 try{
  await book.load()
  applyCheckpoint()
  await model
  ready=true
  if(original!==index)await select(index)
  $('prev').disabled=$('next').disabled=$('journal').disabled=false
  $('begin').textContent=hero?label():'Retry character'
  $('begin').disabled=false
  updateSave()
  if(!book.conflict&&new URLSearchParams(location.search).get('club')==='locked'){
   popup('<small>Summit Club</small><h2>Members only</h2><p>Sign in with a MAXI profile that has reached 21,000 m. If you already have the badge, check your connection and try again.</p><button id="unlock" class="primary">'+(user?'Back to the trail':'Sign in')+'</button>')
   $('unlock').onclick=user?close:signIn
   history.replaceState(null,'',location.pathname)
  }else if(!book.conflict&&user){
   if(!suspended&&book.guest())showJournal()
   else if(book.pending)book.flush()
  }
 }catch{
  $('journal').disabled=false;$('journal').textContent='Sign in again'
  $('begin').disabled=false;$('begin').textContent='Retry account save'
 }
}
function signIn(){
 sessionStorage.setItem('maxi.auth.return',location.pathname)
 sessionStorage.setItem('maxi.guest.signin','1')
 location.assign('/')
}
function showJournal(){
 if(!ready||!user){signIn();return}
 if(book.conflict){resolveConflict();return}
 const existing=book.guest()
 popup('<small>Private expedition</small><h2>Your climb</h2>'+summary()+
  '<p>Use the same account on another device. Choose Save &amp; exit before switching.</p>'+
  (existing?'<button class="secondary" id="import">Import device climb · '+height(existing)+'</button>':'')+
  (book.pending?'<button id="retry">Retry sync</button>':'')+'<button class="primary" id="done">Back</button>')
 $('done').onclick=close
 if($('retry'))$('retry').onclick=()=>book.flush()
 if(existing)$('import').onclick=()=>{
  popup('<small>Import device climb</small><h2>'+height(existing)+'</h2><p>This replaces your private account climb at '+height(book.current)+'. The original device save stays here.</p><button class="primary" id="confirmImport">Use device climb</button><button id="cancel">Cancel</button>')
  $('cancel').onclick=close
  $('confirmImport').onclick=()=>{
   book.write({...existing,skin:roster.includes(existing.skin)?existing.skin:index,stamps:restore(existing).stamps})
   applyCheckpoint();close();select(index);book.flush()
  }
 }
}
$('journal').onclick=showJournal
function detail(s){
 return s?height(s)+' · '+s.steps.toLocaleString('en-US')+' moves':'Restarted'
}
function resolveConflict(){
 blocked=true
 const remote=book.conflict.save
 popup('<small>Two saved climbs</small><h2>Choose one</h2><p>Another device updated this account. The climb you choose will replace the other one.</p>'+
  '<button class="primary" id="remote">Account · '+detail(remote)+'</button>'+
  '<button class="secondary" id="mine">This device · '+detail(book.current)+'</button>')
 for(const id of ['remote','mine'])$(id).onclick=()=>{
  const mine=id==='mine'
  book.choose(mine);blocked=false
  if(!mine){applyCheckpoint();home();select(index)}
  else{close();book.flush()}
 }
}
setInterval(()=>{if(!document.hidden)book.flush()},10000)
addEventListener('online',()=>book.flush())

function leaveField(){
 if(event==='trail')outing.stop()
 event='';$('outing').hidden=true;$('play').hidden=p.mode==='summit';$('results').hidden=p.mode!=='summit'
 $('fieldTools').replaceChildren()
 resetInputs();p.wait=0;instant=true
}
$('leaveField').onclick=leaveField
sheet.addEventListener('click',e=>{
 if(e.target.id==='fieldAlbum'&&p.wildlife&&!blocked){
  close();outing.album()
 }
})
function enterField(k){
 const a=zone(p)
 if(k==='beacon'){
  popup('<small>Rescue beacon · '+p.n*20+' m</small><h2>IcyEuro is stranded</h2><p>Climb two ledges to '+(a.call+2)*20+' m, then tap Help IcyEuro to throw a line. Finish the rescue to refill your tea flask.</p><button class="primary" id="acceptSOS">Take the call</button><button id="ignore">Keep climbing</button>')
  $('ignore').onclick=close
  $('acceptSOS').onclick=()=>{if(complete(p,'beacon')){saveTrail(true);tone(530,.27,780)}p.wait=0;close()}
  return
 }
 event=k;center();resetInputs()
 $('outing').hidden=false;$('play').hidden=true
 $('missionTitle').textContent=(k==='cave'?'Echo cavern':'Ridge rescue')+' · '+p.n*20+' m'
 if(k==='cave'){
  cavern??=grotto()
  sequence=Array.from({length:3+Math.floor(a.stage/8)},(_,i)=>(a.stage+i*(a.stage%2+1)+Math.floor(i/3))%3)
  $('fieldTools').innerHTML='<div class="gemKeys"><button>1 · Ice</button><button>2 · Sun</button><button>3 · Rose</button></div><button class="pill" id="echo">Replay</button>'
  $('fieldTools').querySelectorAll('.gemKeys button').forEach((b,i)=>b.onclick=()=>selectGem(i))
  $('echo').onclick=demo
  demo()
 }else{
  $('missionText').textContent='Throw when the marker reaches the gold band.'
  $('fieldTools').innerHTML='<div id="ropeTrack"><b id="cursor"></b></div><button class="primary" id="throwLine">Throw line</button>'
  $('throwLine').onclick=()=>{
   if(Math.abs(needle-.5)>.17){$('missionText').textContent='Just missed. Try again in the gold band.';tone(170,.18,95);return}
   finishField()
  }
 }
}
function demo(){
 hits=0;showing=sequence.length*.88;delete $('missionText').dataset.lit
 $('missionText').dataset.demo='1'
 $('missionText').textContent='Watch the crystals light up in order.'
}
function selectGem(i){
 if(i<0||showing>0||event!=='cave')return
 if(i!==sequence[hits]){
  hits=0;tone(170,.22,93);$('missionText').textContent='Try from the beginning or tap Replay.';return
 }
 tone([392,523,659][i],.38)
 hits++
 if(hits===sequence.length)finishField()
 else $('missionText').textContent='Echo · '+hits+' / '+sequence.length
}
function finishField(){
 const cave=event==='cave',before={...p}
 if(!complete(p,event))return
 const name=newFind(before,p)
 leaveField();saveTrail(true);tone(512,.65,1024)
 popup('<small>'+p.n*20+' m · Trail journal</small><h2>'+(cave?'Echo restored':'IcyEuro is safe')+'</h2><p>'+(cave?'The cavern rings with your last note.':'“That was close. Hope someone clipped it.”')+' Your tea flask is full.</p>'+(name?'<small>Cabin find · '+name+'</small>':'')+discoveries()+'<button class="primary" id="onward">Continue</button>')
 $('onward').onclick=close
}
