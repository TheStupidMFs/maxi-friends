import {podium} from './podium.js?v=br5'
import {battleView,battleHUD,catalog} from './battle-view.js?v=br4'
import {items} from './battle.js?v=br4'
import {detours} from './detours.js?v=br4'
import {drivingControls} from './controls.js?v=br4'
import * as T from '../three.js'
import {cars,route as ny,hollywood,rcScale,clamp,mod,race,conditions,step} from './motor.js?v=br4'
import {plane,haze} from './model.js?v=br4'
import {raceMap} from './map.js?v=br4'
import {car} from './cars.js?v=br4'
import {city,furniture} from './city.js?v=br4'
import {light,bulls,operator} from './actors.js?v=br4'

const $=id=>document.getElementById(id)
const read=k=>{try{return localStorage.getItem(k)}catch{return null}}
const save=(k,v)=>{try{localStorage.setItem(k,String(v))}catch{}}
const stars=new Map([...ny.branches,...hollywood.branches].map(b=>[b,Number(read('bull.stars.'+b.id))&7]))
const collected=b=>stars.get(b)||0
const total=()=>route.branches.reduce((s,b)=>s+countStars(collected(b)),0)
const countStars=mask=>[1,2,4].filter(bit=>mask&bit).length
const api='https://maxi-friends-beta.foolyonsol.workers.dev'
const label=m=>'BTC '+(m.value===null?'· Neutral':(m.value>0?'+':'')+m.value.toFixed(2)+'% · '+m.state)
function time(seconds){
 const ticks=Math.round(seconds*100)
 return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0')
}
let celebration,startedAt=0
let data,market=conditions(),stampede=false,explore=false,armed=false
const modes={battle:'Battle Run',stampede:'Stampede',circuit:'Circuit',explore:'Explore'}
let selectedMode='battle',action=''
$('inventory').innerHTML=catalog()
let selected=cars[Number(read('bull.car'))]?Number(read('bull.car')):0
let route=read('bull.track')==='la'?hollywood:ny
let screen='garage',run,remaining,previous,acc=0,remove
let driver,show=read('bull.pilot')!=='0',muted=read('bull.audio')!=='1'
const keys=new Set()
function order(move){
 if(screen==='race'&&armed&&!remaining)action=move
}
const pads=drivingControls(()=>screen==='race',()=>{boostBuffer=.2},order)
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
opCam.position.set(0,1.305,2.03);opCam.lookAt(0,1.302,0)
light(scene);light(inset)
let world,arch,drawMap,animateStars,boostBuffer=0
function setTrack(track){
 if(world){
  world.removeFromParent()
  world.traverse(o=>{
   if(!o.isMesh)return
   o.geometry.dispose()
   if(!o.material.userData.shared){
    o.material.map?.dispose();o.material.dispose()
   }
  })
 }
 route=track;save('bull.track',route.key)
 world=new T.Group()
 city(world,route)
 animateStars=detours(world,route)
 scene.background=world.background;scene.fog=world.fog
 scene.add(world)
 arch=world.getObjectByName('start');arch.visible=false
 if(explore)$('mode').textContent='Solo · '+total()+' / 6 stars'
 $('venue').textContent=route.name+'  /  '+route.city+'   ›'
 $('venue').setAttribute('aria-label',route.name+'. Change track to '+(route.west?ny.name:hollywood.name))
}
$('venue').onclick=()=>setTrack(route.west?ny:hollywood)
setTrack(route)
const feet=plane(scene,haze,0,.024,12.25,4.8,2.3,0x060417,.95)
feet.rotation.x=-Math.PI/2
const herd=bulls(scene),paintBattle=battleView(scene)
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
  const x=r.x+k*(.3+life*.16)+r.turn*.32
  for(let j=0;j<=1;j++){
   const p=(r.branch||route).at(r.s-.72-life*1.66-j*(r.turbo?.65:.17),x+j*.04*k)
   points.set([p.x,(p.y||0)+.072+life*(.11+.11*Math.sin(i*30)),p.z],i*6+j*3)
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
  if(m.isMesh&&!m.material.userData.shared){resources.add(m.material);if(m.material.map)resources.add(m.material.map)}
 })
 resources.forEach(r=>r.dispose())
}
async function changeDriver(){
 const seq=++request,id=Number($('driver').value)
 if(id===2&&(!owner||owner!==token())){owner=null;return roster()}
 dispose(driver);driver=null
 if(!show&&screen!=="end")return
 try{
  const o=await operator(id)
  if(seq!==request)return dispose(o)
  driver=o;opCam.fov=o.userData.fov;opCam.updateProjectionMatrix()
 }catch{if(seq===request)$('pilot').firstElementChild.textContent='Model unavailable';return}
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
 selectedMode=Object.hasOwn(modes,value)?value:'battle'
 explore=selectedMode==='explore'
 stampede=selectedMode==='stampede'
 armed=stampede||selectedMode==='battle'
 save('bull.mode',selectedMode)
 for(const id of Object.keys(modes))$(id).setAttribute('aria-pressed',id===selectedMode)
 $('mode').textContent=explore?'Solo · '+total()+' / 6 stars':stampede?'Items + herd · 3 laps':armed?'Item crates · 3 laps':'Driving only · 3 laps'
 $('start').textContent=explore?'Explore →':selectedMode==='battle'?'Battle Run →':'Race →'
}
for(const id of Object.keys(modes))$(id).onclick=()=>mode(id)
const battleTip='<p><b>Battle Run</b> and <b>Stampede</b> have lightning crates. Carry two items. Tap the item or press E to use it. Swipe up or press Q to swap. Use two different items within 3 seconds for extra speed.</p>'
const repairs='<p>Three hard hits cause a spin and automatic repair. Drive cleanly to recover condition.</p>'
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
function modal(title,details,action,fn,caption=route.name+'   /   '+route.city){
 release();pads.lock(false)
 $('overlay').hidden=false
 $('garage').inert=true;$('hud').inert=true;$('portrait').inert=true
 $('heading').textContent=title;$('caption').textContent=caption
 $('details').innerHTML=details
 $('primary').textContent=action;$('primary').onclick=fn
 $('jump').hidden=!explore||screen!=='pause'
 $('manual').open=false
 $('manual').hidden=screen!=='help'&&!(armed&&screen==='pause')
 $('overlay').querySelector('section').scrollTop=0
 $('settings').hidden=screen==='end'
 $('back').hidden=screen==='help';$('primary').focus()
}
function close(){
 if($('overlay').classList.contains('finish')){
  celebration.stop(scene)
  $('overlay').classList.remove('finish')
  $('shade').hidden=false;$('portrait').hidden=!show
 }
 $('garage').inert=false;$('hud').inert=false;$('portrait').inert=false
 $('overlay').hidden=true;previous=performance.now();acc=0;unlock()
}
function help(){
 screen='help'
 modal('How to race',battleTip+repairs+'<p>Tap the track name to switch cities. Race five AI cars over three laps. The yellow dot is you, blue dots are rivals and red marks the herd.</p><p><b>Explore.</b> Steer through a gold gate to take a side route. Find its three stars across any number of races. Each star gives you speed. Choose Explore to drive solo, brake and retry routes from Pause.</p><p><b>Auto throttle.</b> Hold left or right to steer. Use the arrows or A / D on a keyboard.</p><p><b>Drift</b> through turns with the Drift button or Space. Fill the cyan bar, then tap <b>Boost</b> or Shift.</p><p>Hit cyan strips for speed. Aim for orange ramps to clear striped barriers.</p><p><b>Stampede</b> ends if the bulls catch you. Hold the gap indicator for a herd camera. Circuit skips the herd and battle items.</p><p>BTC’s 24-hour change is fixed at the start. At +2% you get extra boost strips, at −2% you face bear traps. Bigger moves speed up the herd. Missing or stale quotes use neutral rules.</p>','Got it',garage)
}
$('help').onclick=help
function garage(){
 screen='garage';arch.visible=false;close()
 if(explore)$('mode').textContent='Solo · '+total()+' / 6 stars'
 remove?.();remove=null
 pads.lock(false);document.body.classList.remove('racing')
 $('garage').hidden=false;$('hud').hidden=true
 herd(0,0,false);paintBattle(null);trails(null);choose(0);resize();refresh()
}
function start(){
 if(Number($('driver').value)===2&&(!owner||owner!==token())){dispose(driver);driver=null;owner=null;roster()}
 close();release();remove?.()
 for(const v of vehicles)v.root.scale.setScalar(rcScale)
 pads.lock(true);screen='race';arch.visible=true;remaining=explore?0:3;run=race(selected,conditions(data),stampede,route,explore,armed)
 $('gear').hidden=!armed
 $('call').classList.remove('small')
 $('hud').classList.toggle('solo',explore)
 $('found').hidden=!explore
 $('drift').textContent=explore?'Brake':'Drift'
 $('keys').textContent='A / D   Steer   ·   Space   '+(explore?'Brake':'Drift')+'   ·   Shift   Boost'+(armed?'   ·   E   Item   ·   Q   Swap':'')
 remove=furniture(scene,run.hazards,route)
 drawMap=raceMap($('radar'),route)
 $('garage').hidden=true;$('hud').hidden=false;document.body.classList.add('racing')
 $('market').textContent=label(run.market);$('dist').hidden=!stampede
 resize();note(410);updateHUD()
}
$('start').onclick=start
function resume(){pads.lock(true);screen='race';close()}
function pause(){
 if(gain)gain.gain.setTargetAtTime(0,audio.currentTime,.01)
 if(screen!=='race')return
 screen='pause'
 if(explore){
  $('jump').replaceChildren()
  for(const b of route.branches){
   const button=document.createElement('button')
   button.textContent=b.name+'  ·  '+countStars(collected(b))+'/3 ★'
   button.onclick=()=>{run.retry(b);resume();updateHUD()}
   $('jump').append(button)
  }
  modal('Explore','<p>Hold Brake or Space to stop. Follow the gold gates, or pick a route to start near its entrance.</p>','Resume',resume)
  return
 }
 const bag=armed?run.me.kit.bag.map(id=>items[id][0]).join(' / '):''
 const note=armed?(bag?'<p><b>Held</b> · '+bag+'</p>':'')+battleTip+repairs:''
 modal('Paused',note+'<p>'+cars[selected].name+' '+cars[selected].no+' · '+modes[selectedMode]+' · '+label(run.market)+'</p><p>Steer with ◀ ▶ or A / D. Hold Drift or Space while turning. Use Boost or Shift when charged.</p>','Resume',resume)
}
$('pause').onclick=pause;$('back').onclick=garage
function finish(){
 screen='end'
 rememberStars()
 const win=run.place===1&&!run.me.out
 const k='bull.pb.3.'+route.key+'.'+(armed?selectedMode:'0')+'.'+run.market.state
 let best=Number(read(k))||Infinity
 const record=!run.me.out&&run.time<best
 if(record)save(k,best=run.time)
 note(win?620:270,.75,win?1450:75)
 celebration??=podium()
 startedAt=performance.now()
 $('overlay').classList.add('finish')
 $('shade').hidden=$('hud').hidden=$('portrait').hidden=true
 if(!driver)changeDriver()
 const pilot=window.cast[Number($('driver').value)].name
 const vehicle=cars[selected].name+' '+cars[selected].no
 modal(run.me.out?'Liquidated':win?'Victory!':'P'+run.place+' finish',
  '<div id="podium" aria-hidden="true"></div><div class="team"><span>'+pilot+'</span><i> × </i>'+vehicle+'</div>'+
  '<div class="raceTime"><strong>'+time(run.time)+'</strong><span>'+(run.me.out?'Caught on lap '+run.me.lap:record?'New local best':'Best '+time(best))+'</span></div>'+
  '<details id="report"><summary>Race report</summary><div><b>'+modes[selectedMode]+'</b> · '+label(run.market)+
  run.splits.map((s,i)=>'<p>Lap '+(i+1)+' &nbsp; '+time(s)+'</p>').join('')+
  route.branches.map(b=>'<p>'+b.name+'　'+countStars(collected(b)|run.discoveries[b.id])+' / 3 ★</p>').join('')+
  (armed?'<p>'+run.me.kit.hits+' hits landed · '+run.me.kit.blocks+' blocked · '+run.me.kit.combos+' combos</p>':'')+
  '<p>'+run.me.boosts+' manual boosts · '+run.me.hits+' impact'+(run.me.hits===1?'':'s')+'</p></div></details>','Race again',start)
 $('report').ontoggle=()=>{if($('report').open)$('report').scrollIntoView({block:'nearest'})}
}
function release(){
 pads.reset();keys.clear();boostBuffer=0;action=''
}
addEventListener('keydown',e=>{
 if(e.target.tagName==='SELECT'||e.ctrlKey||e.altKey||e.metaKey)return
 const k=e.code
 if(screen==='garage'&&k==='Enter'&&e.target===document.body&&!e.repeat)return start()
 if(screen==='garage'&&['ArrowLeft','ArrowRight'].includes(k)){choose(k==='ArrowLeft'?-1:1);return}
 if(k==='Escape'&&!e.repeat)return screen==='pause'?resume():screen==='help'?garage():pause()
 if(screen!=='race')return
 if(armed&&!e.repeat&&(k==='KeyE'||k==='KeyQ')){e.preventDefault();order(k==='KeyE'?'item':'swap')}
 if(k.startsWith('Shift')&&!e.repeat)boostBuffer=.2
 if(['ArrowLeft','ArrowRight','Space','KeyA','KeyD','ShiftLeft','ShiftRight'].includes(k)){e.preventDefault();keys.add(k)}
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>document.hidden?pause():refresh())
function input(){
 const held=(...c)=>c.some(k=>keys.has(k))
 return {item:action==='item',swap:action==='swap',steer:pads.steer||(Number(held('KeyD','ArrowRight'))-Number(held('ArrowLeft','KeyA'))),
 drift:held('Space')||pads.held('drift'),boost:boostBuffer>0||held('ShiftLeft','ShiftRight')||pads.held('boost')}
}
function rememberStars(){
 for(const b of route.branches){
  const mask=collected(b)|run.discoveries[b.id]
  if(mask===collected(b))continue
  stars.set(b,mask)
  save('bull.stars.'+b.id,mask)
  if(total()===6){run.flash='City complete!';run.notice=1.6}
 }
}
function updateHUD(){
 drawMap(run)
 const r=run.me,gap=Math.max(0,Math.floor(r.s-run.herd))
 if(explore)$('total').textContent=total()
 const progress=mod(r.s,route.length)
 const ahead=route.branches.find(b=>b.start>progress&&b.start-progress<56)
 const guide=$('guide')
 guide.hidden=!(r.branch||ahead)
 if(r.branch){
  const mask=collected(r.branch)|r.stars
  guide.textContent=r.branch.name+'  '+[1,2,4].map(n=>n&mask?'★':'☆').join('')
 }else if(ahead){
  guide.textContent=(ahead.side<0?'◀  ':'')+ahead.name+(ahead.side>0?'  ▶':'')+'   '+Math.ceil(ahead.start-progress)+' m'
 }
 $('gap').textContent='Bulls  /  '+gap+' m';$('gap').classList.toggle('danger',gap<15)
 $('clock').textContent=explore?route.name:time(run.time);$('place').textContent=run.place;$('lap').textContent=r.lap
 $('speed').textContent=Math.round(r.v*3.6)
 $('bar').firstElementChild.style.width=r.charge*100+'%'
 $('boost').classList.toggle('ready',r.charge>=.999)
 $('status').textContent=r.turbo?'Overdrive':r.charge>=.999?'Boost ready':r.style>.3?'Drifting':'Boost'
 $('call').classList.toggle('count',remaining>0||run.time<.5)
 $('call').textContent=remaining>0?Math.ceil(remaining):run.time<.5?'GO!':run.notice?run.flash:''
 if(armed)battleHUD(run)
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
  while(acc>=step&&!run.result){
   run.tick(controls);acc-=step;boostBuffer=Math.max(0,boostBuffer-step)
   action='';controls.item=controls.swap=false
  }
  if(run.battle?.sound){
   const [a,b]={pickup:[655,1180],item:[390,750],deny:[160,120],guard:[830,585],impact:[170,42],score:[570,1410]}[run.battle.sound]
   note(a,.21,b);run.battle.sound=''
  }
  if(run.sound){
   if(run.me.branch&&run.me.stars)rememberStars()
   const [a,b]={hit:[126,28],jump:[250,670],land:[160,78],boost:[380,980],lap:[670,990]}[run.sound]
   note(a,.28,b);run.sound=''
  }
  if(run.result)finish()
 }
 updateHUD()
}
function garageView(t){
 const v=vehicles[selected],r={turn:0,v:0,lift:0,air:0,s:0,turbo:0}
 const portrait=W<H,compact=H<540&&!portrait
 const pilot=driver&&show
 const span=Math.max(5.65,5.15/cam.aspect)
 v.root.position.set(pilot?(portrait?.57:.86):0,0,16.27)
 v.root.scale.setScalar(portrait?.65:compact?.74:.69)
 v.root.rotation.x=0
 v.root.rotation.y=Math.PI-.86+.12*Math.sin(t*.55)
 v.animate(r,t)
 feet.visible=!!pilot
 if(pilot){
  if(driver.parent!==scene)scene.add(driver)
  const size=Math.min(2.91,span*(portrait?(H<720?.23:.285):compact?.385:cam.aspect<1.45?.249:.311))
  driver.scale.setScalar(size)
  driver.position.set(portrait?-2.05:Math.max(-4.25,-span*cam.aspect*.417),0,12.25)
  feet.position.x=driver.position.x
  driver.rotation.set(0,.32+Math.sin(t*1.4)*.036,0)
 }
 cam.fov=360/Math.PI*Math.atan(span/(2*4.55))
 cam.position.set(0,portrait?1.08:1.43,20.55)
 cam.lookAt(0,.69+span*(compact?.065:portrait?(H<720?-.015:.024):H<680?-.016:.006),16)
}
function chase(t){
 feet.visible=false
 if(driver&&driver.parent===scene)driver.removeFromParent()
 for(const r of run.grid){
  const v=vehicles[r.id],p=(r.branch||route).at(r.s,r.x)
  const behind=run.me.s-r.s
  const blocksView=r.branch===run.me.branch&&behind>3.2&&behind<11&&Math.abs(r.x-run.me.x)<.84
  v.root.visible=r===run.me||!r.out&&!r.done&&!blocksView
  if(!v.root.visible)continue
  let rise=0
  if(!r.branch&&!r.air&&!r.lift)for(const h of run.hazards){
   if(h.kind!=='ramp'||Math.abs(r.x-h.x)>h.w)continue
   const d=h.s-mod(r.s,route.length)
   if(d>=0&&d<=4)rise=.65*(1-d/4)
  }
  v.root.position.set(p.x,(p.y||0)+r.air+rise,p.z)
  v.root.rotation.order="YXZ";v.root.rotation.x=rise*.22+(p.pitch||0)
  v.root.rotation.y=(r.kit?.spin||0)/.54*Math.PI*2-p.a-r.turn*(.16+r.style*.39)-r.side*.015
  v.animate(rise?{...r,air:rise}:r,t)
 }
 const r=run.me
 if(armed)paintBattle(run)
 herd(run.herd,t,stampede,route);trails(r,t)
 if(stampede&&(remaining>1.84||pads.held('dist'))){
  const p=route.at(run.herd+8,0),q=route.at(run.herd-4)
  cam.position.set(p.x,1.34,p.z);cam.lookAt(q.x,1.52,q.z);cam.fov=W<H?85:54
  return
 }
 const d=W<H?7.18:4.94
 const line=r.branch||route,ratio=r.branch?(r.branch.end-r.branch.start)/r.branch.length:1
 const back=line.at(r.s-d*ratio,r.x*.945),front=line.at(r.s+6.5*ratio,r.x*.86+r.turn*.26)
 // A tight bend at a fork can put the car at the screen edge. Aim through
 // its center with a little look-ahead so a thumb never hides it.
 if(r.branch){
  const p=line.at(r.s,r.x),t=6.5/d
  front.x=front.x*.36+(p.x+(p.x-back.x)*t)*.64
  front.z=front.z*.36+(p.z+(p.z-back.z)*t)*.64
 }
 cam.position.set(back.x,(back.y||0)+(W<H?2.36:1.63)+r.air*.73+run.bump*Math.sin(t*103),back.z)
 cam.lookAt(front.x,(front.y||0)+(W<H?1.38:1.02)+r.air*.48,front.z)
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
 if(screen==='end'){
  if(now-lastPaint<30)return
  lastPaint=now
  celebration.render(renderer,$('podium').getBoundingClientRect(),H,vehicles[selected],driver,(now-startedAt)/1000,run.place===1&&!run.me.out)
  return
 }
 if(screen==='race'||screen==='garage')elapsed+=dt
 if(screen!=='race'&&now-lastPaint<(screen==='garage'?33:120))return
 lastPaint=now
 if(screen==='garage'||screen==='help')garageView(elapsed)
 else chase(elapsed)
 animateStars(screen==='race'?run.me:null,elapsed)
 if(driver)driver.visible=show
 cam.updateProjectionMatrix()
 renderer.setViewport(0,0,W,H);renderer.clear();renderer.render(scene,cam)
 if(show&&driver&&screen!=='garage'&&screen!=='help'&&box.width){
  if(driver.parent!==inset){inset.add(driver);driver.scale.setScalar(1);driver.position.set(0,0,0)}
  driver.rotation.y=.03+run.me.turn*.135
  const b=run.battle
  const mood=b&&b.reactUntil>run.time?b.mood:''
  const bounce=mood?Math.sin((b.reactUntil-run.time)/.7*Math.PI):0
  driver.position.y=bounce*(mood==='cheer'?.101:mood==='ouch'?-.062:.035)
  driver.rotation.x=bounce*(mood==='ouch'?.15:-.065)
  driver.rotation.z=-run.me.turn*.055+(mood==='ouch'?.13*Math.sin(elapsed*27):0)*bounce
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
settings();mode(read('bull.mode'));roster();garage()
$('start').disabled=false
requestAnimationFrame(frame)
