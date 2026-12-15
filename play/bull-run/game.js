import * as T from '../three.js'
import {cars,route,clamp,mod,race,conditions,step} from './motor.js?v=br1'
import {car} from './cars.js?v=br1'
import {city,furniture} from './city.js?v=br1'
import {light,bulls,operator} from './actors.js?v=br1'

const $=id=>document.getElementById(id)
const read=k=>{try{return localStorage.getItem(k)}catch{return null}}
const save=(k,v)=>{try{localStorage.setItem(k,String(v))}catch{}}
const api='https://maxi-friends-beta.foolyonsol.workers.dev'
const label=m=>'BTC '+(m.value===null?'· Neutral':(m.value>0?'+':'')+m.value.toFixed(2)+'% · '+m.state)
const time=t=>Math.floor(Math.round(t*100)/6000)+':'+(Math.round(t*100)%6000/100).toFixed(2).padStart(5,'0')
let data,market=conditions(),stampede=read('bull.mode')!=='circuit'
let selected=cars[Number(read('bull.car'))]?Number(read('bull.car')):0
let screen='garage',run,remaining,previous,acc=0,reverse=false,remove
let driver,show=read('bull.pilot')!=='0',muted=read('bull.audio')!=='1'
const keys=new Set(),fingers=new Map()
let renderer
try{
 renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})
}catch(e){
 $('start').textContent='WebGL 2 unavailable'
 $('mode').textContent='Try a browser with hardware acceleration.'
 throw e
}
renderer.autoClear=false
const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.085,235)
const inset=new T.Scene(),opCam=new T.PerspectiveCamera(31,1,.02,8)
opCam.position.set(0,1.4,2.03);opCam.lookAt(0,1.39,0)
light(scene);light(inset);city(scene)
const arch=scene.getObjectByName('start')
const herd=bulls(scene)
// Build both tire trails into one dynamic line buffer.
const trail=new T.BufferGeometry(),points=new Float32Array(48*3)
trail.setAttribute('position',new T.BufferAttribute(points,3))
const streaks=new T.LineSegments(trail,new T.LineBasicMaterial({transparent:true,opacity:.88}))
streaks.frustumCulled=false;scene.add(streaks)
function trails(r,t){
 streaks.visible=!!r&&!r.air&&(r.turbo>0||r.style>.58||r.stun>0)
 if(!streaks.visible)return
 streaks.material.color.set(r.turbo?0x4dfcff:r.stun?0xff6326:0xffd122)
 for(let i=0;i<24;i++){
  const k=i%2?1:-1,life=(t*4+i*.135)%1
  const x=r.x+k*(.64+life*.31)+r.turn*.67
  for(let j=0;j<=1;j++){
   const p=route.at(r.s-1.58-life*2.72-j*(r.turbo?.65:.17),x+j*.04*k)
   points.set([p.x,.12+life*(.18+.2*Math.sin(i*30)),p.z],i*6+j*3)
  }
 }
 trail.attributes.position.needsUpdate=true
}
const vehicles=cars.map((_,i)=>{
 const v=car(i,true)
 scene.add(v.root)
 return v
})
let W,H,box,scale,budget=[]
function resize(){
 W=innerWidth;H=innerHeight;cam.aspect=W/H
 scale=Math.min(devicePixelRatio,1.75,Math.sqrt(1750000/(W*H)))
 renderer.setPixelRatio(scale);renderer.setSize(W,H,false)
 box=$('portrait').getBoundingClientRect()
 budget.length=0
}
addEventListener('resize',resize)
$('view').addEventListener('webglcontextlost',e=>{e.preventDefault();pause()})
$('view').addEventListener('webglcontextrestored',resize)

const token=()=>read('maxi.employee.session.v1')
let owner=null,request=0
async function roster(){
 const who=token()
 if(who){
  try{
   const r=await fetch(api+'/world/wardrobe',{headers:{Authorization:'Bearer '+who},signal:AbortSignal.timeout(6500)})
   if(r.ok&&(await r.json()).maxi===true&&token()===who)owner=who
  }catch{}
 }
 const id=window.originalSkin(Number(read('bull.driver')??read('world.skin')))
 if(who!==token())return roster()
 $('driver').replaceChildren()
 window.cast.forEach((v,i)=>{
  if(i!==2||owner&&owner===token())$('driver').add(new Option(v.name,i,false,id===i))
 })
 changeDriver()
}
function dispose(o){
 if(!o)return
 o.removeFromParent()
 const resources=new Set()
 o.traverse(m=>{
  if(m.geometry)resources.add(m.geometry)
  if(m.isSkinnedMesh)resources.add(m.skeleton)
  if(m.isMesh&&m.material.map){resources.add(m.material);resources.add(m.material.map)}
 })
 resources.forEach(r=>r.dispose())
}
async function changeDriver(){
 const seq=++request,id=Number($('driver').value)
 if(id===2&&(!owner||owner!==token())){owner=null;return roster()}
 dispose(driver);driver=null
 if(!show)return
 try{
  const o=await operator(id)
  if(seq!==request)return dispose(o)
  driver=o;inset.add(o)
 }catch{$('pilot').firstElementChild.textContent='Model unavailable';return}
 $('pilot').firstElementChild.textContent='Operator'
}
$('driver').onchange=()=>{save('bull.driver',$('driver').value);show=true;settings();changeDriver()}
function settings(){
 $('audio').textContent=$('sound').textContent=muted?'Sound off':'Sound on'
 $('toggle').textContent=show?'Hide operator':'Show operator'
 $('portrait').hidden=!show;box=$('portrait').getBoundingClientRect()
 save('bull.pilot',+show);save('bull.audio',+!muted)
}
$('portrait').onclick=$('toggle').onclick=()=>{show=!show;settings();if(show&&!driver)changeDriver()}
let audio,engine,gain
function unlock(){
 if(muted||!window.AudioContext)return
 if(!audio){
  audio=new AudioContext();engine=audio.createOscillator();gain=audio.createGain()
  engine.type='triangle';gain.gain.value=0;engine.connect(gain).connect(audio.destination);engine.start()
 }
 audio.resume().catch(()=>{})
}
function note(freq,length=.13,end=freq){
 if(muted||!audio)return
 const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
 o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(end,t+length)
 g.gain.value=.085;g.gain.exponentialRampToValueAtTime(.0001,t+length)
 o.connect(g).connect(audio.destination);o.start();o.stop(t+length)
}
$('sound').onclick=$('audio').onclick=()=>{muted=!muted;unlock();note(560);settings()}
function choose(diff){
 selected=mod(selected+diff,cars.length);save('bull.car',selected)
 const v=cars[selected]
 $('model').textContent=v.name;$('number').textContent=v.no
 $('type').textContent='0'+(selected+1)+' / 06   •   '+v.type
 $('colors').innerHTML=cars.map((c,i)=>'<span class="'+(i===selected?'chosen':'')+'" style="background:'+c.color+';color:'+c.color+'"></span>').join('')
 $('stats').innerHTML=['Speed','Launch','Steering','Grip'].map((name,i)=>{
  const pc=Math.round(100*(v.spec[i]-[20,5,6,3][i])/[12,11,9,6][i])
  return '<span>'+name+'<b><i style="width:'+pc+'%"></i></b></span>'
 }).join('')
 vehicles.forEach((v,i)=>{v.root.visible=i===selected})
 note(320,.08,460)
}
$('prev').onclick=()=>choose(-1);$('next').onclick=()=>choose(1)
function mode(value){
 stampede=value;save('bull.mode',value?'stampede':'circuit')
 $('stampede').setAttribute('aria-pressed',value)
 $('circuit').setAttribute('aria-pressed',!value)
 $('mode').textContent=value?'Outrun the herd · 5 AI rivals':'No herd · 5 AI rivals'
}
$('stampede').onclick=()=>mode(true);$('circuit').onclick=()=>mode(false)
async function refresh(){
 if(screen!=='garage'||document.hidden)return
 try{
  const r=await fetch(api+'/market/overview',{signal:AbortSignal.timeout(8500)})
  if(r.ok)data=await r.json()
 }catch{}
 market=conditions(data)
 $('btc').textContent=label(market)
}
setInterval(refresh,60000)
function modal(title,details,action,fn,caption='Times Square   /   NYC'){
 release()
 $('overlay').hidden=false
 $('heading').textContent=title;$('caption').textContent=caption
 $('details').innerHTML=details
 $('primary').textContent=action;$('primary').onclick=fn
 $('settings').hidden=screen==='end'
 $('back').hidden=screen==='help';$('primary').focus()
}
function close(){
 $('overlay').hidden=true;previous=performance.now();acc=0;unlock()
}
function help(){
 screen='help'
 modal('How to race','<p><b>Auto throttle.</b> Hold left or right to steer. Use the arrows or A / D on a keyboard.</p><p><b>Drift</b> through turns with the Drift button or Space. Fill the cyan bar, then tap <b>Boost</b> or Shift.</p><p>Hit cyan strips for speed. Aim for orange ramps to clear striped barriers.</p><p><b>Stampede</b> ends if the bulls catch you. Hold the gap indicator for a herd camera. Circuit skips the herd.</p><p>BTC’s 24-hour change is fixed at the start. At +2% you get extra boost strips, at −2% you face bear traps. Bigger moves speed up the herd. Missing or stale quotes use neutral rules.</p>','Got it',garage)
}
$('help').onclick=help
function garage(){
 screen='garage';arch.visible=false;close();remove?.();remove=null
 document.body.classList.remove('racing')
 $('garage').hidden=false;$('hud').hidden=true
 herd(0,0,false);trails(null);choose(0);resize();refresh()
}
function start(){
 if(Number($('driver').value)===2&&(!owner||owner!==token())){dispose(driver);driver=null;owner=null;roster()}
 close();release();remove?.()
 screen='race';arch.visible=true;remaining=3;run=race(selected,conditions(data),stampede)
 remove=furniture(scene,run.hazards)
 $('garage').hidden=true;$('hud').hidden=false;document.body.classList.add('racing')
 $('market').textContent=label(run.market);$('dist').hidden=!stampede
 resize();note(410);updateHUD()
}
$('start').onclick=start
function resume(){screen='race';close()}
function pause(){
 if(gain)gain.gain.setTargetAtTime(0,audio.currentTime,.01)
 if(screen!=='race')return
 screen='pause'
 modal('Paused','<p>'+cars[selected].name+' '+cars[selected].no+' · '+(stampede?'Stampede':'Circuit')+' · '+label(run.market)+'</p><p>Steer with ◀ ▶ or A / D. Hold Drift or Space while turning. Use Boost or Shift when charged.</p>','Resume',resume)
}
$('pause').onclick=pause;$('back').onclick=garage
function finish(){
 screen='end'
 const win=run.place===1&&!run.me.out
 const k='bull.pb.1.'+Number(stampede)+'.'+run.market.state
 let best=Number(read(k))||Infinity
 const record=!run.me.out&&run.time<best
 if(record)save(k,best=run.time)
 note(win?620:270,.75,win?1450:75)
 modal(run.me.out?'Liquidated':win?'Victory!':'P'+run.place+' finish',
  '<p><b>'+cars[selected].name+' '+cars[selected].no+'</b> · '+(stampede?'Stampede':'Circuit')+' · '+label(run.market)+'</p>'+
  (run.me.out?'<p>The bulls caught you on lap '+run.me.lap+'. Try Circuit to practice the racing line.</p>':'<p><b>'+time(run.time)+'</b> · '+(record?'New local best':'Local best '+time(best))+'</p>')+
  run.splits.map((s,i)=>'<p>Lap '+(i+1)+' &nbsp; '+time(s)+'</p>').join('')+
  '<p>'+run.me.boosts+' manual boosts · '+run.me.hits+' impacts</p>','Race again',start)
}
function release(){
 fingers.clear();keys.clear();reverse=false
 document.querySelectorAll('.on').forEach(o=>o.classList.remove('on'))
}
function touch(id){
 const el=$(id)
 const apply=e=>{
  if(id==='steer'){
   const b=el.getBoundingClientRect()
   const side=e.clientX<b.x+b.width/2?-1:1
   fingers.set(e.pointerId,side)
   for(let i=0;i<2;i++)el.children[i].classList.toggle('on',i===(side>0?1:0))
  }else if(id==='dist')reverse=true
  else{fingers.set(e.pointerId,id);el.classList.add('on')}
 }
 el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);apply(e)}
 el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))apply(e)}
 el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{
  fingers.delete(e.pointerId);el.classList.remove('on')
  if(id==='dist')reverse=false
  if(id==='steer')for(const span of el.children)span.classList.remove('on')
 }
}
for(const k of ['drift','boost','steer','dist'])touch(k)
addEventListener('keydown',e=>{
 if(e.target.tagName==='SELECT'||e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.code
 if(screen==='garage'&&k==='Enter'&&e.target===document.body)return start()
 if(screen==='garage'&&['ArrowLeft','ArrowRight'].includes(k)){choose(k==='ArrowLeft'?-1:1);return}
 if(k==='Escape'&&!e.repeat)return screen==='pause'?resume():screen==='help'?garage():pause()
 if(screen!=='race')return
 if(['ArrowLeft','ArrowRight','Space','KeyA','KeyD','ShiftLeft','ShiftRight'].includes(k)){e.preventDefault();keys.add(k)}
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>document.hidden?pause():refresh())
function input(){
 const f=[...fingers.values()],held=(...c)=>c.some(k=>keys.has(k))
 return {steer:f.find(Number.isFinite)??(Number(held('KeyD','ArrowRight'))-Number(held('ArrowLeft','KeyA'))),
 drift:held('Space')||f.includes('drift'),boost:held('ShiftLeft','ShiftRight')||f.includes('boost')}
}
function updateHUD(){
 const r=run.me,gap=Math.max(0,Math.floor(r.s-run.herd))
 $('gap').textContent='Bulls  /  '+gap+' m';$('gap').classList.toggle('danger',gap<15)
 $('clock').textContent=time(run.time);$('place').textContent=run.place;$('lap').textContent=r.lap
 $('speed').textContent=Math.round(r.v*3.6)
 $('bar').firstElementChild.style.width=r.charge*100+'%'
 $('boost').classList.toggle('ready',r.charge>=.999)
 $('status').textContent=r.turbo?'Overdrive':r.charge>=.999?'Boost ready':r.style>.3?'Drifting':'Boost'
 $('call').classList.toggle('count',remaining>0||run.time<.5)
 $('call').textContent=remaining>0?Math.ceil(remaining):run.time<.5?'GO!':run.notice?run.flash:''
}
function tick(dt){
 if(screen!=='race')return
 if(remaining>0){
  const n=Math.ceil(remaining)
  remaining=Math.max(0,remaining-dt)
  if(Math.ceil(remaining)!==n)note(remaining?410:810,.24)
 }else{
  const controls=input()
  acc+=dt
  while(acc>=step&&!run.result){run.tick(controls);acc-=step}
  if(run.sound){
   const [a,b]={hit:[126,28],jump:[250,670],land:[160,78],boost:[380,980],lap:[670,990]}[run.sound]
   note(a,.28,b);run.sound=''
  }
  if(run.result)finish()
 }
 updateHUD()
}
function garageView(t){
 const v=vehicles[selected],r={turn:0,v:0,lift:0,air:0,s:0,turbo:0}
 v.root.position.set(0,0,16);v.root.rotation.x=0
 v.root.rotation.y=Math.PI-.86+.14*Math.sin(t*.55)
 v.animate(r,t)
 const portrait=W<H
 const distance=4.55,span=Math.max(portrait?4.7:4.62,(portrait?4.75:5.7)/cam.aspect)
 cam.fov=360/Math.PI*Math.atan(span/(2*distance))
 cam.position.set(0,1.42,16+distance)
 cam.lookAt(0,.58-span*(portrait?(H<680?.079:.02):H<540?.056:.065),16)
}
function chase(t){
 for(const r of run.grid){
  const v=vehicles[r.id],p=route.at(r.s,r.x)
  const behind=run.me.s-r.s
  const blocksView=behind>2.7&&behind<11&&Math.abs(r.x-run.me.x)<1.65
  v.root.visible=r===run.me||!r.out&&!r.done&&!blocksView
  if(!v.root.visible)continue
  let rise=0
  if(!r.air&&!r.lift)for(const h of run.hazards){
   if(h.kind!=='ramp'||Math.abs(r.x-h.x)>h.w)continue
   const d=h.s-mod(r.s,route.length)
   if(d>=0&&d<=4)rise=.65*(1-d/4)
  }
  v.root.position.set(p.x,r.air+rise,p.z)
  v.root.rotation.x=rise*.22
  v.root.rotation.y=-p.a-r.turn*(.16+r.style*.39)-r.side*.015
  v.animate(r,t)
 }
 const r=run.me
 herd(run.herd,t,stampede);trails(r,t)
 if(stampede&&(remaining>1.84||reverse)){
  const p=route.at(run.herd+8,0),q=route.at(run.herd-4)
  cam.position.set(p.x,1.34,p.z);cam.lookAt(q.x,1.52,q.z);cam.fov=W<H?85:54
  return
 }
 const d=W<H?8.45:6.08
 const back=route.at(r.s-d,r.x*.88),front=route.at(r.s+6.5,r.x*.73+r.turn*.39)
 cam.position.set(back.x,(W<H?3.12:2.67)+r.air*.62+run.bump*Math.sin(t*103),back.z)
 cam.lookAt(front.x,(W<H?1.42:1.05)+r.air*.52,front.z)
 cam.fov=(W<H?69:57)+r.v*.18+(r.turbo?5:0)
}
let lastPaint=0,elapsed=0
function frame(now){
 requestAnimationFrame(frame)
 if(document.hidden)return
 const delta=(now-(previous||now))/1000;previous=now
 const dt=clamp(delta,0,.125)
 tick(dt)
 if(gain){
  gain.gain.setTargetAtTime(screen==='race'&&!muted&&!remaining?.029:0,audio.currentTime,.05)
  engine.frequency.setTargetAtTime(92+(run?.me.v||0)*7,audio.currentTime,.05)
 }
 if(screen==='race'||screen==='garage')elapsed+=dt
 if(screen!=='race'&&now-lastPaint<(screen==='garage'?33:120))return
 lastPaint=now
 if(screen==='garage'||screen==='help')garageView(elapsed)
 else chase(elapsed)
 cam.updateProjectionMatrix()
 renderer.setViewport(0,0,W,H);renderer.clear();renderer.render(scene,cam)
 if(show&&driver&&box.width){
  driver.rotation.y=.15+(screen==='race'?run.me.turn*.24:Math.sin(elapsed*1.5)*.075)
  driver.rotation.z=(screen==='race'?-run.me.turn*.055:0)
  renderer.setViewport(box.x,H-box.bottom,box.width,box.height)
  renderer.clearDepth();renderer.render(inset,opCam)
 }
 if(screen==='race'&&remaining===0&&scale>.78){
  budget.push(delta)
  if(budget.length>=60){
   if(budget.reduce((a,b)=>a+b,0)>1.82){
    scale=Math.max(.75,scale*.8);renderer.setPixelRatio(scale)
   }
   budget.length=0
  }
 }
}
settings();mode(stampede);roster();garage()
$('start').disabled=false;$('start').textContent='Race  →'
requestAnimationFrame(frame)
