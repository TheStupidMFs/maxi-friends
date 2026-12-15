import {seconds,place,lap} from './grand-prix.js?v=gp1'
import {grandPrix,badge} from './gp-view.js?v=gp1'
let gp=false
import {horizon} from './horizon.js?v=r2'
import {track,preview} from './race-view.js?v=r2'
let course,seed=0,racing=false,beat=-1,feedback=''
const leg=()=>round>=10?round-9:round>=7?round-6:round+1
const series=()=>round>=10?"Grand Prix "+leg()+" / 3":round>=7?'Race '+leg()+' / 3':'Arena '+leg()+' / 7'
import {rounds,startRound,advance} from './circuit.js?v=gp1'
import {arenas,art} from './arenas.js?v=r2'
import * as T from './three.js'
import {GLTFLoader} from './three.js'
const $=id=>document.getElementById(id),pi=Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),gold=0xffe442,pink=0xff537d,mint=0x57f6de
let w,h,tall,phase='home',duo=false,roster=[0,14,7,12],team=[],points=[0,0],wins=[0,0],round=0,remaining=20,countdown=0,users=[],xp=0,earned=0,sound=false,audio,activeTime=0,unlocked=false
let chosen=-1,local,elapsed=0,portrait=false,previousLocks=0
const burst=[false,false]
const prompts=[
 ['You get the first slot at the Club. What are you playing?','West Coast rap','House music'],
 ['You have one hour to make something together. Pick a project.','Shoot a video','Make a beat'],
 ['The Plaza has an empty storefront. What goes in?','Record shop','Sneaker store'],
 ['You’re hosting tonight. Pick the main event.','DJ battle','Gaming night'],
 ['You get one new skill overnight. What is it?','Animation','Music production'],
 ['Best time to build something together?','Early morning','After midnight']
]
let topics=[],matches=[]
try{xp=Math.max(0,parseInt(localStorage.getItem('maxi.linkup.local1'))||0)}catch{}
function scoreXP(){ $('xp').textContent=xp+' XP' }
scoreXP()
function tone(hz=.0,len=.09,end=hz,volume=.04){
 if(!sound||!audio)return
 let osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime
 osc.type='triangle';osc.frequency.setValueAtTime(hz,now);osc.frequency.exponentialRampToValueAtTime(end,now+len)
 gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.0001,now+len)
 osc.connect(gain).connect(audio.destination);osc.start();osc.stop(now+len)
}
$('audio').onclick=()=>{if(!audio)audio=new AudioContext();audio.resume();sound=!sound;$('audio').textContent=sound?'Sound on':'Sound off';tone(550,.16,880)}
function skyline(){
 const c=$('sky');c.width=w;c.height=h
 const g=c.getContext('2d'),bg=g.createLinearGradient(0,0,0,h)
 let seed=4589;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 ;['#110839','#342087','#9846bb','#ff6987','#ffb362','#301049','#0f0a2a'].forEach((s,i)=>bg.addColorStop([0,.17,.3,.41,.52,.63,1][i],s))
 g.fillStyle=bg;g.fillRect(0,0,w,h)
 for(let i=0;i<160;i++){
  g.fillStyle='rgba(255,255,245,'+rand()+')';g.fillRect(rand()*w,rand()*h*.38,1.5,1.5)
 }
 let cx=w*(tall?.5:.71),cy=h*.404,r=Math.min(w*.26,h*.235)
 let sun=g.createLinearGradient(0,cy-r,0,cy+r);sun.addColorStop(0,'#fff8ad');sun.addColorStop(.6,'#ffbd49');sun.addColorStop(1,'#ff4a85')
 g.save();g.beginPath();g.arc(cx,cy,r,0,2*pi);g.clip();g.fillStyle=sun
 g.fillRect(cx-r,cy-r,2*r,r*.88)
 for(let i=0;i<16;i++)g.fillRect(cx-r,cy-r*.12+i*r*.078,2*r,r*(.072-i*.004))
 g.restore()
 for(let j=0;j<3;j++){
  const color=['#803777','#3b245e','#1b1140'][j]
  for(let x=-20;x<w;){
   let bw=20+rand()*w*.055,base=h*(.58+j*.055),y=base-h*(.08+rand()*.31)*(Math.abs(x-cx)<r?.45:1)
   g.fillStyle=color;g.fillRect(x,y,bw,base-y)
   if(rand()<.5){g.fillRect(x+bw*.2,y-11,bw*.5,12);g.fillRect(x+bw*.5,y-33,2,30);g.fillStyle='#ffbf64';g.fillRect(x+bw*.5,y-34,3,3)}
   for(let k=x+4;k<x+bw-5;k+=8)for(let l=y+6;l<base;l+=10)if(rand()>.68){
    g.fillStyle=['#ffbe7788','#fc71da88','#8187fe99'][Math.floor(rand()*3)]
    g.fillRect(k,l,3,5)
   }
   x+=bw+rand()*6
  }
 }
 function palm(x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);g.fillStyle='#160f35'
  g.beginPath();g.moveTo(-6,0);g.quadraticCurveTo(-16,80,-8,260);g.lineTo(15,260);g.quadraticCurveTo(-10,90,4,0);g.fill()
  for(let i=0;i<9;i++){g.save();g.scale(i%2?1:-1,1);g.rotate(-1.24+Math.floor(i/2)*.55);let d=70+rand()*45;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(d*.65,-45,d,32);g.quadraticCurveTo(d*.63,4,0,0);g.fill();g.restore()}
  g.restore()
 }
 palm(.94*w,.295*h,h/640);palm(.48*w,.36*h,h/960);palm(.06*w,.26*h,h/680)
}
const renderer=(()=>{try{return new T.WebGLRenderer({alpha:true,antialias:true})}catch{ $('tools').hidden=true;$('account').onclick=()=>window.MF.login();document.querySelector('.choices').textContent='Enable hardware acceleration or try another browser to play in 3D.';throw Error('WebGL required')}})()
$('view').append(renderer.domElement)
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,160),board=new T.Group(),lobby=new T.Group()
scene.add(board,lobby,new T.HemisphereLight(0xfff8ff,0xf6aeff,1.9))
for(const [x,y,z,c,i] of [[4,7,5,0xfff3eb,1.7],[-3,3,-4,0xc182ff,2.7]]){
 const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l)
}
function mesh(parent,geometry,color,x=0,y=0,z=0){
 let o=new T.Mesh(geometry,new T.MeshBasicMaterial({color}));parent.add(o);o.position.set(x,y,z);return o
}
function disk(parent,r,y,col,h=.1){return mesh(parent,new T.CylinderGeometry(r,r,h,64),col,0,y)}
function ring(parent,r,width,col,y){
 let o=mesh(parent,new T.RingGeometry(r-width,r,64),col,0,y);o.rotation.x=-pi/2;return o
}
function box(parent,x,y,z,a,b,c,color){return mesh(parent,new T.BoxGeometry(a,b,c),color,x,y,z)}
let surface=mesh(board,new T.PlaneGeometry(14,10),0xffffff);surface.rotation.x=-pi/2;const arena=arenas({board,surface,box,disk,ring})
box(board,0,-.54,0,14.6,1,10.6,0x120c2e)
box(board,0,-.54,0,14.65,.08,10.65,0x9956ff)
for(let sign of [-1,1]){
 box(board,sign*7.1,.035,0,.16,.09,10.35,sign<0?gold:pink)
 box(board,0,.035,sign*5.1,14.35,.09,.16,0x9676ff)
 for(let j=-5;j<=5;j++)box(board,j*1.24,-.25,sign*5.31,1.12,.1,.04,j%2?0x7946ff:0x58e6ff)
 for(let e of [-1,1]){
  let x=e*7.2,z=sign*5.15
  box(board,x,.13,z,.54,.72,.54,0x170e3d);box(board,x,.51,z,.5,.07,.5,0xffffff)
 }
}
for(let [r,y,c] of [[3.85,-.6,0x160a35],[3.83,-.48,0xb23fff],[3.85,-.36,0x33127d],[3.84,-.25,0x5425b0],[3.84,-.15,0xff53bd],[3.84,-.054,0x241351]])disk(lobby,r,y,c)
ring(lobby,3.66,.048,mint,.002);ring(lobby,3.5,.025,0xb86afa,.002)
const loader=new GLTFLoader(),cache=new Map()
async function avatar(i){
 if(!cache.has(i))cache.set(i,(async()=>{
  let d=window.cast[i]
  let g=await loader.loadAsync(d.url),obj=g.scene
  obj.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(obj,true)
  obj.scale.multiplyScalar(1.85/(box.max.y-box.min.y))
  obj.traverse(o=>{if(o.isMesh)o.frustumCulled=false})
  const group=new T.Group(),mix=new T.AnimationMixer(obj)
  group.add(obj)
  const shade=disk(group,.53,.012,0x0e092b,.01);shade.scale.z=.68
  const halo=ring(group,.61,.085,gold,.035)
  const actions=['Walking','Running'].map(n=>mix.clipAction(g.animations.find(a=>a.name===n)))
  return {group,obj,mix,halo,d,actions,move:-1}
 })().catch(e=>{cache.delete(i);throw e}))
 return cache.get(i)
}
function animate(p,run,dt){
 let m=run?1:0
 if(p.move!==m){
  p.move=m;p.mix.stopAllAction()
  p.actions[m].play();p.mix.setTime((p.slot*.18+.15)*p.actions[m].getClip().duration)
  p.obj.position.y=.025+p.d.ground[run?'Running':'Walking']*p.obj.scale.y
 }
 p.mix.update(dt)
}
let loadID=0
async function loadTeam(){
 let id=++loadID,arr=await Promise.all(roster.map(avatar))
 if(id!==loadID)return
 team.forEach(p=>scene.remove(p.group));team=arr
 team.forEach((p,i)=>{p.slot=i;p.halo.material.color.set(i<2?gold:pink);scene.add(p.group)})
 layout()
}
function layout(){
 w=innerWidth;h=innerHeight;tall=w/h<.8
 renderer.setPixelRatio(Math.min(1.65,devicePixelRatio));renderer.setSize(w,h,false);skyline()
 let playing=!['home','setup'].includes(phase)
 board.visible=playing&&round<7;lobby.visible=!playing
 if(course)course.root.visible=playing&&round>=7
 $('labels').hidden=round>=7
 if(playing&&round>=7&&(duo||round>=10)){const c=$('sky').getContext('2d');const sky=c.createLinearGradient(0,0,0,h*.56)
  sky.addColorStop(0,'#191348');sky.addColorStop(.51,'#ed6354');sky.addColorStop(.79,'#ffbc5c');sky.addColorStop(1,'#251644')
  c.fillStyle=round===12?sky:'#110d29';c.fillRect(0,0,w,h)}
 if(board.visible)horizon($('sky').getContext('2d'),round,w,h)
 portrait=playing&&tall
 let a=w/h,view=playing?(portrait?Math.max(11.65/a,19.8):Math.max(15.6/a,h<550?14:13.2)):tall?Math.max(4.85/a,5.55):Math.max(4.4,9.6/a)
 cam.left=-view*a/2;cam.right=-cam.left;cam.top=view/2;cam.bottom=-view/2
 let cx=playing?0:tall?0:-view*a*.208,cy=playing?0:tall?1.08:.92
 let offset=playing?(tall?-.022:.035):tall?-.068:.038
 cam.top+=offset*view;cam.bottom+=offset*view
 cam.position.set(portrait?-14:cx,cy+(playing?22:4),portrait?0:playing?14:16);cam.lookAt(cx,cy,0);cam.updateProjectionMatrix();cam.updateMatrixWorld()
 if(!playing)team.forEach((p,i)=>{
  let [x,z,r,s]=[[-.74,.45,-.1,1.25],[.78,.4,.14,1.21],[2.13,-.65,-.26,1],[-2.13,-.65,.35,.97]][i]
  p.group.scale.setScalar(s*(tall?.85:1));p.group.position.set(x*(tall?.82:1),0,z);p.obj.rotation.y=r
 })
}
window.addEventListener('resize',layout)
const star=new T.Shape()
for(let j=0;j<10;j++){let a=pi/2+j*pi/5,r=j%2?.237:.45;star[j?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a))}
star.closePath()
let stars=Array.from({length:8},()=>{
 let s=new T.Group();board.add(s)
 mesh(s,new T.ExtrudeGeometry(star,{depth:.09,bevelThickness:.04,bevelSize:.04,bevelSegments:2}),gold,0,.45)
 s.children[0].rotation.x=-.75
 ring(s,.37,.045,0xffcf35,.05);return s
})
function zone(radius,color){
 let g=new T.Group();board.add(g)
 const m=disk(g,radius,.02,color,.015);m.material.transparent=true;m.material.opacity=.36
 ring(g,radius,.13,color,.04);ring(g,radius*.86,.035,0xffffff,.045)
 return g
}
const pads=[zone(1.23,mint),zone(1.23,mint)],spot=zone(2.16,mint)
const beam=mesh(spot,new T.CylinderGeometry(.25,2.16,6,48,1,true),mint,0,3)
beam.material.transparent=true;beam.material.opacity=.1;beam.material.depthWrite=false
const keys=new Set(),sticks=[null,null],labels=Array.from($('labels').children)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function reset(){
 remaining=seconds(round);elapsed=0;points=[0,0];activeTime=0
 course?.dispose();course=null;beat=-1;feedback=''
 if(round>=10)course=grandPrix(scene,round)
 else if(round>=7)course=track(scene,round)
 else arena.change(round)
 $('progressGP').hidden=round<10
 previousLocks=0
 $('plus0').hidden=$('plus1').hidden=true
 team.forEach((p,i)=>{
  p.driver=null;p.m=p.jump=0;p.group.scale.setScalar(round>=7?1:.85);p.group.position.set(i<2?-4.7:4.7,0,i%2?2:-2);p.obj.rotation.y=0
  p.x=p.group.position.x;p.z=p.group.position.z;p.vx=p.vz=0
 })
 stars.forEach((s,i)=>{
  s.visible=round===0||round===6
  s.scale.setScalar(!i&&!round?1.43:1)
  s.children[0].material.color.set(!i&&!round?0x50ecff:gold)
 })
 pads.forEach((s,i)=>{
  s.visible=round===1||round===3;s.scale.setScalar(1.18)
  for(const o of s.children.slice(0,2))o.material.color.set(round===3&&i?gold:mint)
 })
 spot.visible=[1,2,6].includes(round);spot.position.set(0,0,round===1?-3.65:0);spot.scale.setScalar(round===1?.65:1)
 $('info').textContent=rounds[round][0]+' · '+rounds[round][2]
 $('hint').textContent=duo?(round>=7?'P1 steers left half · P2 steers right half':'WASD + Space   /   Arrows + Enter'):round>=7?'Drag left or right · Tap Dash or press Space':'Drag to move · Tap Dash or press Space'
 $('p0').hidden=!navigator.maxTouchPoints||(online&&slot<0)
 $('p1').hidden=!duo||!navigator.maxTouchPoints
 $('dash0').hidden=online&&slot<0;$('dash1').hidden=!duo
 $('play').classList.toggle('duo',duo)
 labels.forEach((l,i)=>l.classList.toggle('me',online?i===slot:i===0))
 if(!online){
  local={round,players:[{ws:true},duo?{ws:true}:null,null,null]}
  startRound(local);showGame(local.game,1)
 }
 score()
}
function score(){
 $('score').firstElementChild.textContent='You '+points[0]
 $('score').lastElementChild.textContent=points[1]+' Pink'
 $('time').textContent=Math.ceil(remaining)+'s'
}
function human(i){
 let v=sticks[i];if(v)return v
 let x=0,z=0
 if(!i){x+=keys.has('d')-keys.has('a');z+=keys.has('s')-keys.has('w')}
 if(i||!duo){x+=keys.has('arrowright')-keys.has('arrowleft');z+=keys.has('arrowdown')-keys.has('arrowup')}
 return {x,z}
}
function steer(i){
 const {x,z}=human(i)
 if(round>=7)return {x,z:0}
 return portrait?{x:-z,z:x}:{x,z}
}
function game(dt){
 const now=performance.now()
 local.players.forEach((u,i)=>{
  if(!u)return
  u.input={...steer(i),at:now}
  if(burst[i])u.burst=now
  burst[i]=false
 })
 advance(local,dt,now)
 elapsed=local.game.time;remaining=seconds(round)-elapsed;activeTime=local.players[0].active
}
function dash(i){
 if(phase==='play'&&(!online||slot>=0))burst[i]=true
}
for(const i of [0,1])$('dash'+i).onpointerdown=e=>{e.stopPropagation();dash(i)}
function clear(){
 burst.fill(false)
 keys.clear();sticks.forEach((s,i)=>{sticks[i]=null;$('p'+i).firstElementChild.style.transform=''})
}
addEventListener('keydown',e=>{
 if(online){if($('social').open)return;if(e.key==='Escape'){leave();return}}
 if(e.key==='Escape'){if(phase==='play'||phase==='count')pause();else if(phase==='pause')resume();return}
 if(!['count','play'].includes(phase))return
 const k=e.key.toLowerCase()
 if(k===' '||k==='enter'&&duo){e.preventDefault();if(!e.repeat)dash(k===' '?0:1);return}
 if(['a','s','d','w','arrowleft','arrowright','arrowup','arrowdown'].includes(k)){e.preventDefault();keys.add(k)}
})
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
$('play').onpointerdown=e=>{
 if(e.target.closest('button'))return
 let i=duo&&e.clientX>w/2?1:0
 if(sticks[i])return
 sticks[i]={x:0,z:0,ox:e.clientX,oy:e.clientY,id:e.pointerId}
 $('play').setPointerCapture(e.pointerId);$('p'+i).hidden=false
}
$('play').onpointermove=e=>{
 let i=sticks.findIndex(s=>s?.id===e.pointerId);if(i<0)return
 let s=sticks[i],x=e.clientX-s.ox,z=round>=7?0:e.clientY-s.oy,d=Math.max(round>=7?26:36,Math.hypot(x,z))
 s.x=x/d;s.z=z/d;$('p'+i).firstElementChild.style.transform='translate('+s.x*24+'px,'+s.z*24+'px)'
}
$('play').onlostpointercapture=e=>{
 let i=sticks.findIndex(s=>s?.id===e.pointerId)
 if(i>=0){sticks[i]=null;$('p'+i).firstElementChild.style.transform=''}
}
let savedPhase
function pause(){
 if(online){clear();return}
 if(!['play','count'].includes(phase))return
 savedPhase=phase;phase='pause';clear()
 modal('<small>Timeout</small><h2>Game paused</h2><p>'+rounds[round][1]+'</p><button class="go" id="resume">Resume</button><button class="back" id="exit">Leave match</button>')
 $('resume').onclick=resume;$('exit').onclick=home
}
function resume(){phase=savedPhase;hide();previous=performance.now()}
$('pause').onclick=pause
addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function modal(content){
 $('tools').inert=$('top').inert=$('intro').inert=$('play').inert=true
 $('panel').innerHTML=content;$('overlay').hidden=false;$('overlay').scrollTop=0
}
function hide(){$('overlay').hidden=true;$('panel').replaceChildren();$('tools').inert=$('top').inert=$('intro').inert=$('play').inert=false}
function home(){
 if(location.search)history.replaceState(null,'','/play/?game=linkup')
 document.body.classList.remove('inside');phase='home';hide();clear();unlocked=false;users=[];matches=[]
 $('play').hidden=true;$('intro').hidden=$('top').hidden=false
 layout()
}
function localGame(){document.body.classList.add('inside');users=[];matches=[];round=chosen===-3?10:chosen===-2?7:chosen<0?0:chosen;wins=[0,0];earned=0;unlocked=false;topics=prompts.slice().sort(()=>Math.random()-.5);setup(0)}
const selectable=await window.availableSkins()
const savedSkin=()=>selectable.current()
function chooser(select){
 const stage=document.createElement('div')
 stage.className='turntable'
 stage.innerHTML='<button type="button" aria-label="Previous character">‹</button><canvas width="360" height="420" aria-label="Character preview. Drag to turn."></canvas><button type="button" aria-label="Next character">›</button><small>Drag to turn</small>'
 select.closest('label').before(stage)
 const canvas=stage.querySelector('canvas'),ctx=canvas.getContext('2d')
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-.9,.9,2,.0,.1,20)
 cam.position.z=5
 scene.add(new T.HemisphereLight(0xffffff,0xffe2ed,2.1))
 const key=new T.DirectionalLight(0xfffcf6,1.7);key.position.set(2,3,4);scene.add(key)
 let angle=-.18,active,last,rendered
 const draw=()=>{
  if(!active||!canvas.isConnected||rendered===angle)return
  const {obj,group}=active,old=obj.rotation.y
  scene.add(obj);obj.rotation.y=angle
  const side=Math.min(360,renderer.domElement.width,renderer.domElement.height)
  const pixels=side/renderer.getPixelRatio()
  renderer.setViewport(0,0,pixels,pixels)
  renderer.setScissor(0,0,pixels,pixels);renderer.setScissorTest(true)
  renderer.render(scene,cam)
  ctx.clearRect(0,0,360,420)
  ctx.drawImage(renderer.domElement,0,renderer.domElement.height-side,side,side,0,10,360,400)
  renderer.setScissorTest(false);renderer.setViewport(0,0,w,h)
  group.add(obj);obj.rotation.y=old;rendered=angle
 }
 const show=async()=>{
  const id=+select.value;active=null;rendered=null;angle=-.18
  ctx.clearRect(0,0,360,420)
  const tip=stage.querySelector('small')
  tip.textContent='Loading…'
  try{
   const p=await avatar(id)
   if(!canvas.isConnected||+select.value!==id)return
   active=p;animate(p,false,0)
   tip.textContent='Drag to turn'
   requestAnimationFrame(draw)
  }catch{tip.textContent='Preview unavailable'}
 }
 canvas.onpointerdown=e=>{last=e.clientX;canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return
  angle+=(e.clientX-last)*.028;last=e.clientX;requestAnimationFrame(draw)
 }
 stage.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
  select.selectedIndex=(select.selectedIndex+(i?1:-1)+select.length)%select.length
  show()
 })
 select.onchange=show
 show()
}
function studio(){
 const options=selectable.list()
 const selected=savedSkin()
 back('<small>MAXI World · Character studio</small><h2>Choose your MF.</h2><div id="showroom"><label><select aria-label="Choose character" id="studioPick">'+options.map(({d,i})=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+d.name+'</option>').join('')+'</select></label></div><button id="useLook" class="go">Use character →</button>')
 chooser($('studioPick'))
 const use=$('useLook')
 use.onclick=async()=>{
  const id=Number($('studioPick').value)
  use.disabled=true
  try{
   await avatar(id)
   if(!use.isConnected)return
   localStorage.setItem('world.skin',String(id))
   const idx=roster.indexOf(id)
   if(idx>=0)roster[idx]=roster[0]
   roster[0]=id
   home();await loadTeam()
  }catch{use.disabled=false;notice('Unable to load this MF. Try again.')}
 }
}
$('openStudio').onclick=studio
function setup(i){
 phase='setup'
 const choices=selectable.list().map(({d,i:k})=>k===roster[0]&&i?'':'<option value="'+k+'" '+(k===roster[i]?'selected':'')+'>'+d.name+'</option>').join('')
 modal('<small>Gold team · '+(duo?'Player '+(i+1)+' of 2':'Solo practice')+'</small><h2>Pick your MF.</h2><form id="join"><label>Character<select id="avatar">'+choices+'</select></label>'+
 (duo?'<label>Into<select id="interest">'+['Music','Gaming','Design','Streaming','Building','Sports','Markets'].map(x=>'<option>'+x+'</option>').join('')+'</select></label><label class="check"><input id="consent" type="checkbox">Swap public handles after the match</label><label id="handlebox" hidden>Public handle<input id="handle" autocomplete="off" placeholder="@username" maxlength="25" pattern="@?[A-Za-z][A-Za-z0-9_]{1,23}" title="Start with a letter. Use 2–24 letters, numbers or underscores."></label><p class="sub">Optional. Both players must opt in. Cards appear on this shared screen until you leave. No phone, email or password.</p>':'<p>Your teammate and both opponents are bots. Try two-player mode with a friend to trade profile cards.</p>')+
 '<button class="go" id="joinbtn">'+(duo&&!i?'Pass to player 2 →':'Ready up →')+'</button></form><button class="back" id="cancel">Back to lobby</button>')
 chooser($('avatar'))
 $('cancel').onclick=home
 if(duo)$('consent').onchange=()=>{let on=$('consent').checked;$('handlebox').hidden=!on;$('handle').required=on;$('handle').disabled=!on;if(!on)$('handle').value=''}
 $('join').onsubmit=async e=>{
  e.preventDefault()
  if(duo&&$('consent').checked&&!/^@?[A-Za-z][A-Za-z0-9_]{1,23}$/.test($('handle').value))return
  let k=+$('avatar').value,pos=roster.indexOf(k)
  if(pos>=0)roster[pos]=roster[i]
  roster[i]=k
  if(!i&&!duo)localStorage.setItem('world.skin',String(k))
  users[i]={name:window.cast[k].name,interest:duo?$('interest').value:'',handle:duo&&$('consent').checked?'@'+$('handle').value.replace(/^@/,''):''}
  if(duo&&!i){setup(1);return}
  $('joinbtn').disabled=true;$('joinbtn').textContent='Loading…'
  try{await loadTeam();if(phase==='setup')briefing()}catch{home();$('fine').textContent='Could not load this character. Try another.'}
 }
}
function briefing(){
 phase='brief';reset();layout();$('intro').hidden=$('top').hidden=true;$('play').hidden=false;$('big').textContent=''
 modal('<small>'+series()+(round>=10?' · 2 laps':' · 20 seconds')+'</small><h2>'+rounds[round][0]+'</h2><p>'+rounds[round][1]+(round>=10?' Places score 5 / 3 / 2 / 1 for your team.':'')+'</p><div class="card"><small>Gold team</small><h3>P1 · '+team[0].d.name+'</h3><h3>'+(duo?'P2':'Bot')+' · '+team[1].d.name+'</h3><p class="sub">'+(duo?'P1 drags on the left or uses WASD. P2 drags on the right or uses arrows.'+(round>=7?' P1 races on top, P2 below. Turn sideways for left and right views.':'')+'':'Drag to steer, or move with WASD or arrows. Press Space or tap Dash for a burst of speed.')+'</p></div><button class="go" id="ready">Start round →</button><button class="back" id="exit">Leave match</button>')
 $('ready').onclick=()=>{hide();phase='count';countdown=2.45;clear();previous=performance.now();tone(320)}
 $('exit').onclick=home
}
function standings(g){
 if(round<10||!g?.bodies?.[0]?.m)return ''
 const focus=online?slot:0
 const rows=g.bodies.map((p,i)=>({p,i})).sort((a,b)=>place(g,a.p)-place(g,b.p))
 return '<div class="gpResults">'+rows.map(({p,i})=>'<div class="'+(i<2?'gold':'pink')+'"><strong>'+place(g,p)+' · '+(i===focus?'YOU':duo&&i===1?'P2':esc(window.cast[roster[i]].name))+'</strong><span>'+(p.done?p.done.toFixed(2)+'s':Math.floor(p.m)+'m')+'</span></div>').join('')+'</div>'
}
function finish(){
 phase='break';clear();let win=points[0]>points[1],tie=points[0]===points[1]
 if(!tie)wins[win?0:1]++
 let bonus=activeTime>=1?10+(win?5:0):0
 xp+=bonus;earned+=bonus;scoreXP()
 try{localStorage.setItem('maxi.linkup.local1',String(xp))}catch{}
 tone(win?420:315,.4,win?840:210)
 let headline=tie?'Tie game':win?'Gold wins!':'Pink wins'
 let recap='<small>Round '+leg()+' · '+points[0]+' to '+points[1]+' · +'+bonus+' XP</small><h2>'+headline+'</h2>'
 if(!bonus)recap+='<p class="sub">Move for at least a second to earn round XP.</p>'
 if(round>=10){
  const g=local.game,p=g.bodies[0],key='gp.time.'+round
  let best=0
  try{best=Number(localStorage.getItem(key));if(p.done&&activeTime>=1&&(!best||p.done<best))localStorage.setItem(key,p.done)}catch{}
  recap+=standings(g)+(p.done&&activeTime>=1&&(!best||p.done<best)?'<small>Personal best!</small>':best?'<small>Best · '+best.toFixed(2)+'s</small>':'')
 }
 if(chosen>=0||round===6||round===9||round===12){finale(recap);return}
 if(!duo){
  modal(recap+'<p>Up next · '+rounds[round+1][0]+'</p><button class="go" id="next">Next arena →</button><button class="back" id="exit">Lobby</button>')
  $('next').onclick=next;$('exit').onclick=home;return
 }
 const q=topics[round%topics.length]
 function ask(i,first){
 modal((i?'<small>Player 2 · Pick your answer</small>':recap)+'<div class="tip"><small>'+(duo?'Player '+(i+1):'You')+' · Quick pick</small><strong>'+q[0]+'</strong></div><div class="flex"><button id="one">'+q[1]+'</button><button id="two">'+q[2]+'</button></div><button class="back" id="skip">Skip question</button>')
 $('one').onclick=()=>answer(1);$('two').onclick=()=>answer(2);$('skip').onclick=next
 function answer(n){
  if(duo&&!i)return ask(1,n)
  let a=i?first:n,b=i?n:Math.random()<.5?1:2
  if(a===b)matches.push(q[a])
  modal('<small>'+(duo?'Teammate picks':'Practice · Bot pick')+'</small><h2>'+(a===b?'In sync!':'Different tastes.')+'</h2><div class="card"><h3>P1 · '+q[a]+'</h3><h3>'+(duo?'P2':'Bot')+' · '+q[b]+'</h3></div><p>'+(duo?(a===b?'You both picked the same thing. Who got you into it?':'Give your teammate one reason to try your pick.'):'Try this question with a friend in two-player mode.')+'</p><button class="go" id="next">Next round →</button>')
  $('next').onclick=next
 }
 }
 ask(0)
}
function next(){round++;briefing()}
function finale(recap){
 phase='end'
 unlocked=duo&&users.length===2&&users.every(u=>u.handle)
 let cards=unlocked?'<div class="tip"><small>Mutual match · Cards exchanged</small>'+users.map((u,i)=>'<strong>P'+(i+1)+' · '+u.handle+'</strong>'+u.interest+' · '+u.name).join('')+'</div><p class="sub">Save the handles now. Leaving this screen clears both cards. No automatic follows.</p>':'<p class="sub">'+(duo?'No handles exchanged. Both players must opt in.':'Practice match. Bots have no contact cards.')+'</p>'
 users.forEach(u=>u.handle='')
 let title=wins[0]===wins[1]?'Match tied':wins[0]>wins[1]?'Gold takes it!':'Pink takes it!'
 modal(recap.replace(/<h2>.*<\/h2>/,'')+'<h2>'+title+'</h2><h3>Gold '+wins[0]+' – '+wins[1]+' Pink &nbsp; · &nbsp; +'+earned+' XP</h3>'+
 (matches.length&&duo?'<p>Both into '+matches.join(' and ')+'.</p>':'')+cards+'<button id="again" class="go">Play again</button><button id="exit" class="back">Back to lobby</button>')
 $('again').onclick=()=>{home();localGame()};$('exit').onclick=home
}
let previous=0,lastLobbyFrame=0,vec=new T.Vector3()
function frame(now){
 requestAnimationFrame(frame)
 let dt=Math.min(.1,(now-previous)/1000)
 if(document.hidden||!team.length)return
 if(phase!=='play'&&phase!=='count'&&now-lastLobbyFrame<40)return
 previous=lastLobbyFrame=now
 if(online&&phase==='play')renderOnline(dt)
 else if(phase==='count'){
  let n=Math.ceil(countdown);countdown-=dt
  if(n!==Math.ceil(countdown))tone(countdown>0?340:640)
  $('big').textContent=countdown>0?Math.ceil(countdown):'GO!'
  if(countdown<=0)phase='play'
 }else if(phase==='play'){
  if(elapsed>.43)$('big').textContent=''
  const steps=Math.max(1,Math.ceil(dt/.02))
  for(let i=0;i<steps&&phase==='play';i++)game(dt/steps)
  showGame(local.game,1);if(!remaining)finish()
 }
 if(['end','break','pause'].includes(phase)&&!online)return
 team.forEach((p,i)=>{
  let run=round<10&&phase==='play'&&Math.hypot(p.vx,p.vz)>1
  animate(p,run,course?.root.visible&&round>=10?0:run?dt*1.15:board.visible?0:dt*.66)
  if(board.visible){
   vec.copy(p.group.position);vec.y=p.group.position.y+1.8;vec.project(cam)
   labels[i].style.transform='translate('+((vec.x+1)*w*.5)+'px,'+((1-vec.y)*h*.5)+'px) translate(-50%,-100%)'
  }
 })
 if(course?.root.visible)course.draw(renderer,team,online?Math.max(slot,0):0,duo,w,h,round>=10?team[0].clock||0:seed)
 else renderer.render(scene,cam)
}

// Shared Maxi Friends account, online lobby and match client
const {api,token,login,esc}=window.MF
const endpoint='wss://maxi-friends-beta.foolyonsol.workers.dev/world/socket'
let online=false,slot=-1,ws,room,snapshot,version=0,loaded='',expires=0,toastTimer,nextMove=0
const muted=new Set()
const notice=(text)=>{clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3300)}
const send=msg=>{if(ws?.readyState===1)ws.send(JSON.stringify(msg))}
const back=content=>{modal(content+'<button class="back" id="return">Back to Play</button>');$('return').onclick=home}
const openProfile=id=>'/people/'+Number(id)
function auth(){
 if(token())return true
 back('<small>Maxi Friends</small><h2>Join the crew.</h2><p>Sign in with your Maxi Friends account to play online, earn World XP and reconnect after the game.</p><button class="go" id="signin">Sign in →</button><button class="back" id="try">Practice as a guest</button>')
 $('signin').onclick=login;$('try').onclick=practice
 return false
}
$('account').onclick=()=>token()?location.assign('/profile'):login()
function stats(){
 if(!token())return
 $('account').textContent='Profile'
 api('/world/me').then(d=>$('account').textContent=d.xp+' XP · Profile').catch(()=>{})
}
function practice(){
 back('<small>Local play · '+xp+' XP</small><h2>Choose your game</h2><p class="sub">Pick a series or one track. Local XP stays here.</p><div class="leagues"><button data-map="-1" aria-pressed="true">Party</button><button data-map="-2">Sprints</button><button data-map="-3">Grand Prix</button></div><div class="courts">'+rounds.map((r,i)=>'<button data-map="'+i+'"><canvas width="280" height="200"></canvas>'+r[0]+'</button>').join('')+'</div><p class="sub" id="rule">20 seconds per arena. Gold team vs. pink.</p><div class="flex"><button id="solo" class="go">Play solo</button><button id="duo">Two players</button></div>')
 chosen=-1
 for(const b of document.querySelectorAll('[data-map]')){
  const k=Number(b.dataset.map),c=b.querySelector('canvas')
  if(c){const g=c.getContext('2d');g.scale(.2,.2);if(k>=10)badge(k,g);else if(k>=7)preview(k,g);else art(k,g,{safe:[1,8,10],paint:Array.from({length:70},(_,i)=>i%10<3?1:i%10>6?2:0)})}
  b.onclick=()=>{
   chosen=k
   if(k<0)for(const tile of document.querySelectorAll('.courts button')){
    const n=+tile.dataset.map
    tile.hidden=k!==(n<7?-1:n<10?-2:-3)
   }
   for(const a of document.querySelectorAll('[data-map]'))a.setAttribute('aria-pressed',String(a===b))
   $('rule').textContent=k===-3?'Maxi Mart → STUCK → Bitcoin Mountain. Two laps each. Finishers earn 5, 3, 2 or 1 point for their team.':k===-2?'Three 20s sprints. Drag left or right. Team distance wins.':rounds[k]?.[1]||'20 seconds per arena. Gold team vs. pink.'
  }
 }
 document.querySelector('[data-map="-1"]').click()
 for(const id of ['solo','duo'])$(id).onclick=()=>{duo=id==='duo';localGame()}
}
$('practice').onclick=practice
$('gp').onclick=()=>{practice();document.querySelector('[data-map="-3"]').click()}
function openSprints(){practice();document.querySelector('[data-map="-2"]').click()}
$('help').onclick=()=>back('<small>Link Up · How to play</small><h2>Gold vs. pink</h2><p>Drag anywhere, use WASD or the arrow keys. Dash with Space, or Enter for player two. Win the most rounds to take the series. Grand Prix runs two laps per circuit. Auto-accelerate, steer into a bend and release to boost. Finishers score 5, 3, 2 or 1 point for their team.</p><p>Ready up with 2–4 players. The first two team up. Bots fill empty spots. Choose a quick answer between games to break the ice.</p><p class="sub">Move for at least 1.5 seconds per round to earn 10 World XP, plus 5 for a win. Two players must each complete three active rounds and stay through the finish. Only full public seven-round matches count for weekly ranks. World XP is separate from holder rewards.</p><p class="sub">Public games allow spectators to watch gameplay only. Team voice is optional. Chat includes all players. Use Chat to mute, report or block.</p><p><a href="/play/reach-the-maxi/">Reach the Maxi ↗</a> · <a href="/district/#events">Weekly Cup ↗</a></p>')
function peerButtons(container,peers){
 container.innerHTML=peers.map(p=>'<div class="member"><span>'+(p.public?'<a href="'+openProfile(p.id)+'">'+esc(p.name)+'</a>':esc(p.name))+'</span><button data-peer="'+p.id+'" '+(p.sent&&!p.invited?'disabled':'')+'>'+(p.sent&&p.invited?'Open Inbox':p.sent?'Requested':p.invited?'Accept':'Connect')+'</button></div>').join('')
 container.querySelectorAll('button').forEach(b=>b.onclick=async()=>{
  const pConnected=b.textContent==='Open Inbox';b.disabled=true
  try{
   const d=await api('/world/link',{peer:+b.dataset.peer})
   if(d.chat){b.textContent='Open Inbox';b.disabled=false;b.onclick=()=>{if(online)quit();location.assign('/inbox/'+d.chat)};if(!online||pConnected) b.click()}
   else b.textContent='Requested'
  }catch(e){notice(e.message);b.disabled=false}
 })
}
async function directory(kind){
 if(kind==='me'&&!auth())return
 back('<small>MAXI World</small><h2>'+(kind==='me'?'Recently played':'Weekly ranks')+'</h2><div id="results">Loading…</div>')
 const target=$('results')
 try{
  const d=await api('/world/'+kind)
  if(kind==='me'){
   target.innerHTML='<p>'+d.xp+' World XP · '+d.games+' matches</p><p class="sub">Both players must connect to open Inbox. Personal contact info stays private.</p><div id="peers"></div>'
   if(d.peers.length)peerButtons(target.lastElementChild,d.peers)
   else target.lastElementChild.textContent='Finish an online match to meet your first crew.'
  }else target.innerHTML='<p class="sub">Public profiles · Four active players in a public match · Resets Monday UTC</p>'+(d.board.map((p,i)=>'<div class="member"><strong>#'+(i+1)+'</strong><span><a href="'+openProfile(p.id)+'">'+esc(p.name)+'</a></span>'+p.wins+' wins · '+p.xp+' XP</div>').join('')||'<p>The first qualifying match will open this week’s board.</p>')
 }catch(e){target.textContent=e.message}
}
$('weekly').onclick=()=>directory('board')
$('recent').onclick=()=>directory('me')
function browse(){
 back('<small>Party circuit</small><h2>Active rooms</h2><div id="listing">Checking rooms…</div><form id="find"><label>Have an invite?<input id="code" required placeholder="Room code" maxlength="6" pattern="[a-zA-Z0-9]{6}"></label><div class="flex"><button>Join by code</button><button type="button" id="public">Host public</button></div></form>')
 $('public').onclick=()=>pick('public')
 $('find').onsubmit=e=>{e.preventDefault();pick('join',$('code').value.toUpperCase())}
 const target=$('listing')
 async function refresh(){
  try{
   const d=await api('/world/list')
   if(!target.isConnected)return
   target.innerHTML=d.rooms.map(r=>'<div class="member"><span><b>'+r.code+' · '+r.count+'/'+(r.capacity||4)+'</b><br>'+(r.says?'MAXI Says':r.phase==='lobby'?(r.gp?'Grand Prix':r.racing?'Race Cup':'Party circuit'):rounds[r.round][0]+' · '+r.watchers+' watching')+'</span><button data-code="'+r.code+'" '+(r.join?'data-join':r.phase==='lobby'?'disabled':'')+'>'+(r.join?'Join':r.phase==='lobby'?'Full':'Watch')+'</button></div>').join('')||'<p>No public games yet. Start a room or practice while you wait.</p>'
   target.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const join=b.hasAttribute('data-join'),code=b.dataset.code
    if(d.rooms.find(r=>r.code===code)?.says)return location.assign('/play/says/?'+(join?'room':'watch')+'='+code)
    if(join)pick('join',code)
    else connect('watch',code)
   })
  }catch{target.textContent='Rooms unavailable. Retrying…'}
  if(target.isConnected)setTimeout(()=>target.isConnected&&refresh(),6000)
 }
 refresh()
}
$('rooms').onclick=browse
$('online').onclick=()=>pick('quick')
$('host').onclick=()=>pick('private')
function pick(mode,code=''){
 if(code)history.replaceState(null,'','?room='+code)
 if(!auth())return
 const label=mode==='quick'?'Quick play':code?'Room '+code:mode==='private'?'Invite only':'Public room'
 back('<small>'+label+'</small><h2>Pick your MF.</h2>'+(code?'':'<label>Game<select id="series"><option>Party circuit · 7 arenas</option><option value="race">Sprints · Unranked</option><option value="gp">Grand Prix · 3 circuits · Unranked</option></select></label>')+'<label>Character<select id="skin">'+selectable.list().map(({d:c,i})=>'<option value="'+i+'" '+(i===savedSkin()?'selected':'')+'>'+c.name+'</option>').join('')+'</select></label><p class="sub">'+(mode==='private'?'Only people with your code can join.':'If your character is taken, you’ll get another one.')+' Your public profile name appears to players. Microphone starts off.</p><button class="go" id="enter">'+(mode==='private'?'Create private room':mode==='public'?'Start a room':'Join room')+' →</button>')
 chooser($('skin'))
 $('enter').onclick=()=>{gp=$('series')?.value==='gp';racing=gp||$('series')?.value==='race';localStorage.setItem('world.skin',$('skin').value);connect(mode,code)}
}
function quit(){
 version++;online=false
 send({type:'leave'});ws?.close();ws=null
 stopVoice();$('social').close();$('controls').hidden=true;$('pause').hidden=false
 $('log').replaceChildren();$('talk').textContent='Chat';muted.clear()
 labels.forEach(l=>l.classList.remove('me'))
 room=snapshot=null;slot=-1;loaded=''
 history.replaceState(null,'','/play/?game=linkup')
 home();stats()
}
function leave(){if(online&&confirm('Leave this room?'))quit()}
$('out').onclick=leave
addEventListener('pagehide',()=>{if(online)quit()})
async function connect(mode,code='',retry=0){
 const v=++version
 online=true;duo=false;phase='setup';document.body.classList.add('inside');clear()
 $('controls').hidden=true
 modal('<small>MAXI World</small><h2>'+(retry?'Reconnecting…':'Joining…')+'</h2><button id="cancel" class="back">Cancel</button>')
 $('cancel').onclick=quit
 try{
  const {key}=await api('/world/enter',{mode,code,racing,gp,avatar:savedSkin()})
  if(version!==v)return
  const socket=ws=new WebSocket(endpoint,['maxi',key])
  const timeout=setTimeout(()=>{if(socket.readyState===0)socket.close()},7000)
  socket.onopen=()=>clearTimeout(timeout)
  socket.onmessage=e=>{
   if(v!==version)return
   const msg=JSON.parse(e.data)
   if(msg.type==='routeSays')return location.assign('/play/says/?'+(msg.watch?'watch':'room')+'='+msg.code)
   if(msg.type==='seat'){slot=msg.slot;code=msg.code;retry=0}
   if(msg.type==='room')showRoom(msg,v)
   if(msg.type==='frame')snapshot=msg
   if(msg.type==='chat')receive(msg)
   if(msg.type==='signal'&&msg.from===(slot^1))signal(msg.data)
  }
  socket.onclose=e=>{
   clearTimeout(timeout)
   if(v!==version)return
   stopVoice();$('social').close()
   if(e.code!==4000&&code&&slot>=0&&retry<4){
    loaded='';room=snapshot=null;phase='setup';clear();$('play').hidden=true;layout()
    setTimeout(()=>{if(v===version)connect('resume',code,retry+1)},900+retry*550)
   }else{quit();notice(e.reason||'Connection lost. Rejoin from Browse rooms.')}
  }
 }catch(e){if(version===v){quit();notice(e.message)}}
}
setInterval(()=>{if(online)send({type:'ping'})},10000)
function seats(){
 return room.players.map((p,i)=>'<div class="member '+(i>1?'pink':'')+'"><strong>'+(i>1?'Pink':'Gold')+'</strong><span>'+(p?esc(p.name)+(i===slot?' (you)':'')+' · '+window.cast[roster[i]].name:'Open')+'</span>'+(p?!p.online?'Rejoining…':p.ready?'Ready ✓':'Waiting':'')+'</div>').join('')
}
let readyFromHQ=''
function confirmLoaded(){
 const b=$('ready')
 if(!b)return
 b.disabled=false
 // Party members already confirmed this private series in HQ. Only signal
 // readiness after the actual room and the avatars have finished loading.
 if(readyFromHQ&&room?.code===readyFromHQ&&room.private&&room.phase==='lobby'&&slot>=0){
  readyFromHQ=''
  if(!room.players[slot]?.ready){send({type:'ready'});b.disabled=true}
 }
}
function readyButton(){
 const b=$('ready')
 if(!b)return
 b.onclick=()=>{send({type:'ready'});b.disabled=true;setTimeout(()=>b.disabled=false,500)}
}
function showRoom(r,v){
 const changed=room?.phase!==r.phase||room?.round!==r.round
 room=r;expires=performance.now()+r.left;round=r.round;wins=r.wins
 $('controls').hidden=false;$('mic').hidden=$('talk').hidden=slot<0
 $('pause').hidden=true
 syncVoice();renderPeople()
 if(loaded!==r.roster.join()){
  loaded=r.roster.join();roster=[]
  for(const old of r.roster){
   let id=window.originalSkin(old)
   while(roster.includes(id)||id===2&&old!==2)id=(id+1)%window.cast.length
   roster.push(id)
  }
  const requested=loaded
  loadTeam().then(()=>{if(online&&v===version&&loaded===requested){if(phase==='play')positionTeam();confirmLoaded()}}).catch(()=>{if(version===v){quit();notice('Could not load character. Try again.')}})
 }
 const self=r.players[slot]
 if(r.phase==='lobby'){
  phase='setup';layout()
  modal('<small>'+(r.private?'Invite only':'Public')+' · '+(r.gp?'Grand Prix':r.racing?'Race Cup':'Party circuit')+'</small><div class="member"><span><h2>'+r.code+'</h2></span><button id="invite">Copy invite</button></div><div class="card" id="roster">'+seats()+'</div><p class="sub">Everyone ready starts the match with 2–4 players. Bots fill empty spots. The first two players team up.</p><button class="go" id="ready">'+(self.ready?'Ready ✓ · Undo':'Ready up →')+'</button>')
  $('ready').disabled=team.some((p,i)=>p.d!==window.cast[roster[i]])||!team.length
  $('invite').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/play/?room='+r.code);notice('Invite copied')}catch{notice('Share the code '+r.code)}}
  readyButton()
  return
 }
 if(!changed&&r.phase!=='end')return
 clear()
 if(r.phase==='play'){
  phase='play';hide();$('intro').hidden=true;$('play').hidden=false;$('big').textContent=''
  positionTeam();layout();tone(640);return
 }
 phase='setup';$('play').hidden=true;$('intro').hidden=true;layout()
 const timer='<span id="remaining"></span>'
 if(r.phase==='count'){
  snapshot=null
  modal('<small>'+series()+' · '+(slot<0?'Watching':slot<2?'Gold team':'Pink team')+'</small><h2>'+rounds[round][0]+'</h2><p>'+rounds[round][1]+'</p><div class="tip">'+(slot<0?'Spectator view':round>=10?'Two laps · Steer into turns, release to boost · 5/3/2/1 pts':'Move · Drag or WASD / Dash · Tap or Space')+'<strong>Starts in '+timer+'</strong></div>')
 }else if(r.phase==='break'){
  const q=prompts[round%prompts.length],s=r.scores
  modal('<small>Round '+leg()+' · '+s[0]+' – '+s[1]+'</small><h2>'+(s[0]===s[1]?'Tie game':s[0]>s[1]?'Gold wins!':'Pink wins!')+'</h2>'+standings(snapshot)+(slot<0?'':'<div class="tip"><small>Quick pick · Share in chat</small><strong>'+q[0]+'</strong><div class="flex"><button id="a">'+q[1]+'</button><button id="b">'+q[2]+'</button></div></div>')+'<p>Next up · '+rounds[round+1][0]+' in '+timer+'</p>')
  if(slot>=0)for(const id of ['a','b'])$(id).onclick=()=>{send({type:'chat',text:'My pick · '+$(id).textContent});$('a').disabled=$('b').disabled=true}
 }else if(r.phase==='end'&&self){
  modal('<small>Final · Gold '+wins[0]+' – '+wins[1]+' Pink</small><h2>'+(wins[0]===wins[1]?'Match tied':wins[0]>wins[1]?'Gold takes it!':'Pink takes it!')+'</h2>'+standings(snapshot)+'<p>'+(r.saving?'Saving…':r.failed?'Could not save this match.':self.saved?'+'+self.xp+' World XP':'No XP · Two players must finish three active rounds each.')+'</p><div id="contacts"></div><p class="sub">Mutual connections open in Inbox. Room closes in '+timer+'</p><button class="go" id="ready" '+(r.saving?'disabled':'')+'>'+(self.ready?'Ready ✓ · Undo':'Rematch')+'</button>')
  const target=$('contacts')
  if(self.saved)api('/world/me').then(d=>{if(target.isConnected)peerButtons(target,d.peers.filter(p=>r.players.some(o=>o?.id===p.id))) }).catch(()=>target.textContent='Find your crew under Recent.')
  readyButton()
 }
 updateTimer()
}
function updateTimer(){
 if(online&&$('remaining'))$('remaining').textContent=Math.max(0,Math.ceil((expires-performance.now())/1000))+'s'
}
setInterval(updateTimer,250)
function positionTeam(){
 if(!team.length)return
 reset()
 $('hint').textContent=slot<0?'Spectating':(slot<2?'Gold':'Pink')+' · Drag to move · Dash with Space'
 if(snapshot)showGame(snapshot,1)
}
function renderOnline(dt){
 const now=performance.now()
 if(!room||!snapshot||snapshot.bodies.length!==team.length)return
 if(slot>=0&&(burst[0]||now>=nextMove)){
  send({type:'move',...steer(0),dash:burst[0]});burst[0]=false;nextMove=now+60
 }
 showGame(snapshot,1-Math.exp(-dt*20))
}
function showGame(g,ease){
 const tick=Math.floor(g.time*[3,4,4,3.5,4.8,5,4.5,5,5.5,3.6,4.4,5.3,4.7][round])
 if(tick!==beat&&phase==='play'){
  beat=tick
  const key=[196,110,147,165,98,131,123,82,110,196,165,98,147][round]
  const step=[0,7,12,3,0,10,7,15][(tick+round)%8]
  tone(key*2**(step/12),.14,key*2**(step/12),.026)
  if(!(tick%4))tone(155,.15,47,.05)
 }
 if(round>=7){
  seed=g.seed
  team.forEach((p,i)=>{
   const b=g.bodies[i]
   p.m+=(b.m-p.m)*ease;p.x+=(b.x-p.x)*ease
   p.vx=b.v;p.vz=-10;p.obj.rotation.y=round>=10?pi:pi-b.v*.035
   p.driver=b;p.clock=g.time
   p.jump=round>=10?1.52*Math.sin(b.jump*pi/.91):b.dash?.45*Math.sin(b.dash*8.26):0
   p.halo.scale.setScalar(b.boost||b.dash?1.5:1)
  })
  const driver=i=>{
   const b=g.bodies[i],rank=place(g,b)
   if(round>=10)return rank+['','st','nd','rd','th'][rank]+' · '+(b.done?b.done.toFixed(2)+'s':'Lap '+(b.m>=lap?2:1)+'/2')
   return rank+['','st','nd','rd','th'][rank]+' · '+Math.floor(b.m)+'m'
  }
  const i=online?Math.max(slot,0):0,b=g.bodies[i]
  if(round>=10)g.bodies.forEach((body,n)=>{
   const dot=$('progressGP').children[n]
   dot.style.left=body.m/(lap*2)*100+'%'
   dot.classList.toggle('driver',n===i)
  })
  const msg=round>=10?(b.done?'FINISH':b.flash?b.notice:b.drift>.47?'RELEASE':''):b.hit?'STALLED':b.dash?'DASH':b.boost?'BOOST'+(round===7?' ×'+b.chain:''):''
  if(msg!==feedback){feedback=msg;if(msg)tone(b.hit?180:455,.18,b.hit?65:890)}
  $('info').textContent=duo?'P1 '+driver(0)+' / P2 '+driver(1):rounds[round][0]+' · '+driver(i)+(msg?' · '+msg:'')
 }else{
 arena.update(g,online&&slot>=2?1:0)
 const t=g.time
 team.forEach((p,i)=>{
  const b=g.bodies[i]
  p.vx=(b.x-p.x)*30;p.vz=(b.z-p.z)*30
  p.x+=(b.x-p.x)*ease;p.z+=(b.z-p.z)*ease
  if(Math.hypot(p.vx,p.vz)>.2)p.obj.rotation.y=Math.atan2(p.vx,p.vz)
  p.group.position.set(p.x,b.dash ? .36*Math.sin(b.dash*15.7) : b.hit>.19 ? .25 : 0,p.z)
  p.halo.scale.setScalar(b.dash?1.55:1)
  const name=online?(i===slot?'YOU':room.players[i]?.online?(room.players[i].name||'P'+(i+1)).slice(0,9):'BOT'):(i===0?'P1':i===1?(duo?'P2':'ALLY'):'BOT '+(i-1))
  const caption=name+(b.load?' +':b.hit>.19?' !':'')
  if(labels[i].textContent!==caption)labels[i].textContent=caption
 })
 if(round===0||round===6)stars.forEach((s,i)=>{
  const o=g.goals[i];s.visible=!(o.sleep>t);s.position.set(o.x,0,o.z)
  s.children[0].rotation.z=t*1.8+i;s.children[0].position.y=.51+.11*Math.sin(t*4+i)
 })
 if(round===2)spot.position.set(g.goals[0].x,0,g.goals[0].z)
 if(round===1||round===3)pads.forEach((s,i)=>{
  const o=g.goals[i];s.position.set(o.x,0,o.z)
  const here=g.bodies.findIndex(p=>distance(p,o)<1.48)
  s.children[0].material.opacity=here>=0?.65:.33
 })
 const side=online&&slot>=2?1:0
 if(round===1){
  const mask=g.locks[side]
  if(mask!==previousLocks){
   const message=mask===3?'DOOR OPEN':!mask?'ESCAPED!':'LOCK OPEN'
   if(!online||slot>=0){
    const call=$('callout')
    call.textContent=message;call.hidden=false
    clearTimeout(call.timer);call.timer=setTimeout(()=>call.hidden=true,680)
    tone(mask===3?520:380,.2,980)
   }
   previousLocks=mask
  }
  pads.forEach((s,j)=>s.children.slice(0,2).forEach(o=>o.material.color.set(mask&(1<<j)?0x776b92:mint)))
  spot.children.slice(0,2).forEach(o=>o.material.color.set(mask===3?gold:0xff364c))
 }
 const sub=round===1?(g.locks[side]===3?'ESCAPE → Gold door':(g.locks[side]?1:0)+'/2 locks · Hit green'):round===4?'Blue in '+(2.5-t%2.5).toFixed(1)+'s':round===5?'Gold '+g.paint.filter(n=>n===1).length+' · '+g.paint.filter(n=>n===2).length+' Pink':rounds[round][2]
 $('info').textContent=rounds[round][0]+' · '+sub
 }
 const t=g.time
 for(let i=0;i<(duo?2:1);i++){
  const b=$('dash'+i),cd=g.bodies[online?Math.max(slot,0):i].cd||0
  b.textContent=cd?cd.toFixed(1):duo?'P'+(i+1)+' Dash':'Dash'
  b.style.setProperty('--ready',100*(1-cd/2.4)+'%')
 }
 g.scores.forEach((n,i)=>{
  if(round>=7||n<=points[i])return
  const pop=$('plus'+i)
  pop.textContent='+'+(n-points[i])
  pop.hidden=false
  clearTimeout(pop.timeout);pop.timeout=setTimeout(()=>pop.hidden=true,460)
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('score').querySelectorAll('b')[i].animate([{scale:1.24},{scale:1}],{duration:235})
  tone(i?230:580,.1,i?130:1050)
 })
 points=g.scores.slice();remaining=Math.max(0,seconds(round)-t);score()
 $('score').firstElementChild.textContent='Gold '+points[0]
 $('time').classList.toggle('urgent',remaining<=5)
}
function receive(m){
 const p=room?.players[m.slot]
 if(!p||muted.has(p.id))return
 const row=document.createElement('div')
 row.textContent=(m.slot===slot?'You':p.name)+' · '+m.text
 const log=$('log')
 log.append(row);if(log.children.length>50)log.firstChild.remove()
 log.scrollTop=log.scrollHeight
 if(!$('social').open){notice(row.textContent);$('talk').textContent='Chat •'}
}
function renderPeople(){
 if(!room||slot<0)return
 const el=$('people');el.replaceChildren()
 room.players.forEach((p,i)=>{
  if(!p||i===slot)return
  const row=document.createElement('div')
  row.className='member'
  row.innerHTML='<span>'+esc(p.name)+'</span>'
  for(const action of [muted.has(p.id)?'Unmute':'Mute','Report','Block']){
   const b=document.createElement('button');b.textContent=action
   b.onclick=async()=>{
    if(action==='Mute'||action==='Unmute'){
     muted.has(p.id)?muted.delete(p.id):muted.add(p.id)
     syncVoice();renderPeople();return
    }
    const reason=action==='Report'?prompt('What happened in this room?')?.trim():''
    if(action==='Report'&&!reason)return
    if(action==='Block'&&!confirm('Leave and block this player in MAXI World?'))return
    try{
     await api('/world/'+action.toLowerCase(),{peer:p.id,code:room.code,reason})
     if(action==='Block'){quit();notice('Blocked in World.')}
     else b.textContent='Reported'
    }catch(e){alert(e.message)}
   }
   row.append(b)
  }
  el.append(row)
 })
}
$('talk').onclick=()=>{clear();$('talk').textContent='Chat';$('social').showModal();$('log').scrollTop=$('log').scrollHeight}
$('done').onclick=()=>$('social').close()
$('say').onsubmit=e=>{e.preventDefault();const f=e.target.elements.message;send({type:'chat',text:f.value});f.value=''}
$('emotes').onclick=e=>{if(e.target.tagName==='BUTTON')send({type:'chat',text:e.target.textContent})}

// Direct audio only between two consenting teammates. The server pairs slots.
let mic,pc,micPartner,voiceEpoch=0
function disconnectAudio(){
 if(pc){pc.onconnectionstatechange=null;pc.close();pc=null}
 $('speaker').srcObject=null
}
function stopVoice(){
 voiceEpoch++;disconnectAudio()
 mic?.getTracks().forEach(t=>t.stop());mic=null
 $('mic').textContent='Team voice';$('mic').classList.remove('on')
 send({type:'voice',on:false})
}
$('mic').onclick=async()=>{
 if(mic){stopVoice();return}
 if(!room?.players[slot^1]?.online){notice('Waiting for a human teammate.');return}
 if(!confirm('Enable direct team audio? Your teammate may see your network address. Tap the mic button again to disconnect.'))return
 const epoch=++voiceEpoch,partner=room.players[slot^1].id
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:false})
  if(epoch!==voiceEpoch||!online||room?.players[slot^1]?.id!==partner){stream.getTracks().forEach(t=>t.stop());return}
  micPartner=partner;mic=stream;$('mic').classList.add('on');$('mic').textContent='Mic on · Waiting'
  send({type:'voice',on:true})
 }catch{notice('Microphone unavailable. Chat still works.')}
}
function syncVoice(){
 if(!mic||!room)return
 const ally=room.players[slot^1]
 if(!ally?.online||ally.id!==micPartner){stopVoice();return}
 $('speaker').muted=muted.has(ally.id)
 if(!ally.voice){disconnectAudio();$('mic').textContent='Mic on · Waiting';return}
 if(pc||!room.players[slot]?.voice)return
 try{
  const peer=pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
  peer.ontrack=e=>{if(pc===peer){$('speaker').srcObject=e.streams[0];$('speaker').play().catch(()=>notice('Tap Chat to allow audio.'))}}
  peer.onconnectionstatechange=()=>{
   if(peer.connectionState==='connected')$('mic').textContent='Mic on · Leave'
   if(peer.connectionState==='failed'){stopVoice();notice('Could not connect audio on this network.')}
  }
  $('mic').textContent='Mic on · Connecting'
  setTimeout(()=>{
   if(pc===peer&&peer.connectionState!=='connected'){
    stopVoice();notice('Audio unavailable on this network. Use room chat.')
   }
  },16000)
  peer.pending=[]
  peer.onicecandidate=e=>{
   if(e.candidate&&pc===peer)send({type:'signal',data:{ice:e.candidate.toJSON()}})
  }
  mic.getTracks().forEach(t=>peer.addTrack(t,mic))
  if(!(slot%2))describe(peer).catch(()=>{if(pc===peer)stopVoice()})
 }catch{stopVoice();notice('Audio unavailable on this device.')}
}
async function describe(peer){
 await peer.setLocalDescription()
 if(pc===peer)send({type:'signal',data:peer.localDescription.toJSON()})
}
async function signal(data){
 const peer=pc
 if(!peer)return
 if(typeof data?.ice?.candidate==='string'){
  if(!peer.remoteDescription){if(peer.pending.length<24)peer.pending.push(data.ice)}
  else await peer.addIceCandidate(data.ice).catch(()=>{})
  return
 }
 if(data?.type!==(slot%2?'offer':'answer')||typeof data.sdp!=='string'||!/^m=audio /m.test(data.sdp)||/^m=(?!audio )/m.test(data.sdp))return
 try{
  await peer.setRemoteDescription(data)
  for(const ice of peer.pending.splice(0))await peer.addIceCandidate(ice).catch(()=>{})
  if(data.type==='offer'&&peer===pc)await describe(peer)
 }catch{if(peer===pc)stopVoice()}
}
$('talk').addEventListener('click',()=>{if($('speaker').srcObject)$('speaker').play().catch(()=>{})})
layout();stats()
requestAnimationFrame(frame)
const initial=savedSkin()
if(window.cast[initial]){
 const idx=roster.indexOf(initial)
 if(idx>=0)roster[idx]=roster[0]
 roster[0]=initial
}
loadTeam().catch(()=>notice('Crew failed to load. Refresh to retry.'))
const invite=new URLSearchParams(location.search).get('room')
const party=new URLSearchParams(location.search).get('party')
if(/^[A-Z0-9]{6}$/.test(party||'')&&sessionStorage.getItem('plaza.party')===party&&token()){
 if(sessionStorage.getItem('hq.ready')===party)readyFromHQ=party
 sessionStorage.removeItem('hq.ready')
 sessionStorage.removeItem('plaza.party');history.replaceState(null,'','/play/?game=linkup');connect('join',party)
}else if(/^[A-Z0-9]{6}$/.test(invite||party||''))pick('join',invite||party)
else if(new URLSearchParams(location.search).has('studio'))studio()
else if(new URLSearchParams(location.search).get('arena')==='gp')$('gp').click()
else if(new URLSearchParams(location.search).get('arena')==='race')openSprints()
else if(new URLSearchParams(location.search).get('arena')==='24'){
 practice()
 document.querySelector('[data-map="1"]').click()
}

else if(new URLSearchParams(location.search).has('lobby')){
 const query=new URLSearchParams(location.search),action=query.get('lobby')
 if(['rooms','recent','weekly','practice'].includes(action))$(action).click()
 if(['quick','private','public'].includes(action)){
  pick(action)
  if($('series')&&['gp','race'].includes(query.get('game')))$('series').value=query.get('game')
 }
}
