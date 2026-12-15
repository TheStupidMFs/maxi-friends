import * as T from '../three.js'
import {batch,texture,group,unlit,TAU} from './model.js?v=br4'
import {items} from './battle.js?v=br4'

const paths={
 rug:'M3 6h18l-3 12H1z M5 10l5 4 5-5 3 3 M3 18v3m4-3v3m4-3v3m4-3v3',
 shield:'M2 9l5-6h10l5 6-10 12z M2 9h20 M7 3l5 18 5-18',
 wave:'M5 11v11 M3 14h4v5H3z M12 5v14 M10 9h4v6h-4z M19 1v12 M17 4h4v6h-4z',
 whale:'M3 12c2-5 8-5 11-1 2 2 4 3 6 0l-2-3 4-1-1 5c-1 9-16 11-18 0z M7 12h.5 M8 6Q7 2 4 3 M9 6q1-5 5-4',
 drain:'M4 4h4v7h4V4h4v7h4l-8 10-9-10h1z',
 outage:'M4 17a8 8 0 0 1 0-10 M20 7a8 8 0 0 1 0 10 M8 14a4 4 0 0 1 0-5 M16 9a4 4 0 0 1 0 5 M12 12h.1 M3 21L21 3',
 inside:'M2 12Q12-2 22 12 12 26 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 rocket:'M14 2L4 14h7l-1 8 10-13h-7z',
 repair:'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
 empty:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 5l9 5'
}
function icon(id){
 return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2"><path d="'+paths[id]+'"/></svg>'
}
export const catalog=()=>Object.entries(items).map(([id,[name,desc,color]])=>
 '<p class="spec"><span style="color:'+color+'">'+icon(id)+'</span><span><b>'+name+'</b> '+desc+'</span></p>').join('')
const $=id=>document.getElementById(id)
let last=''
export function battleHUD(run){
 const {battle:b,me:r,time,track}=run
 const k=r.kit,[first,second]=k.bag
 const hash=[first,second,!!k.locked].join('/')
 if(hash!==last){
  last=hash
  const button=$('use'),reserve=$('reserve')
  button.style.setProperty('--item',items[first]?.[2]||'#e0dffb')
  button.innerHTML=icon(k.locked?'outage':first||'empty')+'<span>'+(k.locked?'Offline':first?items[first][0]:'Item')+'</span>'
  button.setAttribute('aria-label',first?'Use '+items[first][0]:'Item slot empty')
  reserve.hidden=!second
  if(second){
   reserve.innerHTML=icon(second);reserve.style.color=items[second][2]
   reserve.title=items[second][0]
  }
 }
 $('use').classList.toggle('charged',!!first&&!k.locked&&!k.cooldown)
 $('use').classList.toggle('combo',!!first&&k.chain>0&&k.last!==first)
 $('integrity').style.setProperty('--health',(3-k.wear)*100/3+'%')
 const status=[]
 if(k.locked)status.push('Offline '+Math.ceil(k.locked)+'s')
 if(k.shield)status.push('Shield '+Math.ceil(k.shield)+'s')
 if(k.scan){
  const d=((r.s%track.length)+track.length)%track.length
  const gate=track.branches.find(p=>p.start>d&&p.start<d+145)
  const hazard=!r.branch&&run.hazards.find(p=>p.s>d+2&&p.s<d+120)
  if(gate&&!r.branch&&(!hazard||gate.start<hazard.s))status.push('Gate '+(gate.side>0?'right':'left'))
  else if(hazard)status.push(({pad:'Speed',ramp:'Jump',block:'Barrier',gate:'Barrier',bear:'Bear'})[hazard.kind]+' '+(hazard.x>1?'right':hazard.x<-1?'left':'center')+' '+Math.ceil(hazard.s-d)+'m')
  else status.push('Scan '+Math.ceil(k.scan)+'s')
 }
 const whale=b.effects.find(e=>e.owner!==r&&e.type==='whale'&&e.branch===r.branch&&e.s>r.s-3&&e.s<r.s+39&&Math.abs(e.x-r.x)<3.7)
 if(whale)status.unshift('Dodge splash!')
 $('effects').textContent=status.join(' · ')
 $('effects').classList.toggle('danger',!!whale)
 $('effects').hidden=!status.length
 $('call').classList.toggle('small',time>.5)
 if(b.until>time&&time>.5)$('call').textContent=b.message
}

function crate(){
 const art=texture(128,128,c=>{
  const bg=c.createLinearGradient(0,0,128,128)
  bg.addColorStop(0,'#0cf9ed');bg.addColorStop(.42,'#825aff');bg.addColorStop(1,'#ff40b4')
  c.fillStyle=bg;c.fillRect(0,0,128,128);c.fillStyle='#141131';c.fillRect(10,10,108,108)
  c.fillStyle='#463d89';c.fillRect(16,16,96,96)
  c.fillStyle='#ffe333';c.fill(new Path2D('M71 18 L26 73 H56 L46 111 L103 49 H72 L85 18 Z'))
  c.fillStyle='white'
  for(let x of [8,110])for(let y of [8,110])c.fillRect(x,y,10,10)
 })
 return new T.Mesh(new T.BoxGeometry(1.13,1.13,1.13),new T.MeshBasicMaterial({map:art}))
}
function whale(){
 const b=batch(),o=group(),blue=0x3683d9
 b.ball(blue,0,0,0,2.13,1.36,1.36)
 b.ball(0xe7fbff,-.18,-.58,.02,1.92,.8,1.24)
 b.rod(blue,[1,0,0],[2.94,.9,0],.99,.26)
 for(const k of [1,-1]){
  b.ball(blue,3.04,1.09,.52*k,.62,.24,.94,.25*k)
  b.ball(0x121739,-1.24,.02,k*1.065,.19,.2,.12)
  b.ball(0xffffff,-1.29,.075,k*1.17,.051,.07,.04)
  b.ball(0x2966af,.33,-.51,k*1.37,.72,.2,.5,.4*k)
 }
 b.mesh(o)
 return o
}
function ring(c){
 const o=new T.Mesh(new T.RingGeometry(.88,1,36),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}))
 o.rotation.x=-Math.PI/2;return o
}
function effectShape(type){
 const o=group(),b=batch()
 if(type==='rug'){
  b.box(0xff214b,0,0,0,3.13,.07,3.04)
  for(const k of [-1,1]){
   b.box(0xffdf53,k*1.36,.04,0,.09,.02,3)
   b.rod(0xffffff,[k*1,.06,-.63],[0,.06,.4],.069)
   b.rod(0xff3763,[-1.62,0,k*1.49],[1.62,0,k*1.49],.122)
  }
 }else if(type==='wave'){
  for(let i=-3;i<=3;i++){
   const h=.54+(i+3)*.19
   b.box(0x30ff94,i*.62,h*.6,0,.43,h,.42);b.box(0xa5ffe2,i*.62,h*.69,0,.071,h*1.38,.09)
  }
 }else if(type==='whale'){
  o.add(ring(0x3df1ff),whale())
  for(let i=0;i<12;i++){
   const a=i*TAU/12
   b.ball(0x53caff,Math.cos(a),.1,Math.sin(a),.17,.37,.17)
  }
 }else if(type==='drain'){
  b.box(0xff8165,0,0,0,.14,.14,1)
 }else{
  o.add(ring(({outage:0xdb6eff,guard:0x2dfdff,jam:0xed66ff,impact:0xff8142})[type]))
  return o
 }
 b.mesh(o,unlit)
 return o
}
// Reuse a small set of meshes for transient effects and draw nearby crates
// as one instanced mesh. No new textures or geometries per race.
export function battleView(scene){
 const root=group(scene),base=crate(),dummy=new T.Object3D()
 const boxes=new T.InstancedMesh(base.geometry,base.material,48)
 boxes.frustumCulled=false;root.add(boxes)
 const pool=new Map(),counts={}
 function take(type){
  if(!pool.has(type))pool.set(type,[])
  const list=pool.get(type),n=counts[type]||0
  if(!list[n]){
   const o=effectShape(type)
   list.push(o);root.add(o)
  }
  counts[type]=n+1
  list[n].visible=true
  return list[n]
 }
 const shields=Array.from({length:6},()=>{
  const o=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0x43ecff,transparent:true,opacity:.27,depthWrite:false}))
  o.add(ring(0x5efffa));root.add(o);return o
 })
 root.visible=false
 return run=>{
  root.visible=!!run?.battle
  if(!root.visible)return
  const {battle:b,me,track,time:t}=run
  for(const [type,list] of pool){
   counts[type]=0
   for(const o of list)o.visible=false
  }
  const len=track.length,progress=(me.s+len)%len
  let count=0
  for(const row of b.rows){
   const d=(row.s-progress+len+7)%len-7
   if(d>100||me.s+d>=len*3||me.kit.seen.get(row)===Math.round((me.s+d-row.s)/len))continue
   for(const x of row.xs){
    const p=(row.branch||track).at(row.s,x)
    dummy.position.set(p.x,(p.y||0)+1.04+.12*Math.sin(t*4+x),p.z)
    dummy.rotation.set(.13,-p.a+t*1.75,.14)
    dummy.updateMatrix();boxes.setMatrixAt(count++,dummy.matrix)
   }
  }
  boxes.count=count;boxes.instanceMatrix.needsUpdate=true
  for(const r of run.grid){
   const o=shields[r.i]
   o.visible=r.kit.shield>0&&!r.done&&!r.out
   if(!o.visible)continue
   const p=(r.branch||track).at(r.s,r.x)
   o.position.set(p.x,(p.y||0)+r.air+.33,p.z)
   o.rotation.y=t*2
  }
  for(const e of b.effects){
   const o=take(e.type),u=e.age/e.life,p=(e.branch||track).at(e.s,e.x)
   o.position.set(p.x,(p.y||0)+.08,p.z)
   o.rotation.order='YXZ';o.rotation.set(p.pitch||0,-p.a,0)
   if(e.type==='whale'){
    const splash=Math.max(0,e.age-.84)
    const [warning,body,water]=o.children
    warning.scale.setScalar(3.56+.14*Math.sin(t*23))
    // Keep the driver's line of sight clear as the camera crosses the splash.
    body.visible=e.s-me.s>1.5||Math.abs(e.x-me.x)>5||e.branch!==me.branch
    body.position.y=1.3+13*Math.max(0,1-e.age/.84)**1.7-splash*3
    body.rotation.z=Math.sin(e.age*6)*.35
    water.visible=splash>0;water.scale.setScalar(1.8+splash*2.4)
    water.position.y=1.43*Math.sin(splash*3.8)
   }else if(e.type==='drain'){
    const q=(e.target.branch||track).at(e.target.s,e.target.x)
    const end=new T.Vector3(q.x,(q.y||0)+.4,q.z)
    const distance=o.position.distanceTo(end)
    o.lookAt(end);o.scale.set(1-u,1-u,distance);o.translateZ(distance*.5)
   }else if(e.type!=='rug'&&e.type!=='wave'){
    o.scale.setScalar(.4+u*(e.type==='outage'?18:2.6))
   }
  }
 }
}
