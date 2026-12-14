import * as T from '../three.js'
import {landing,wall,levels} from './climb.js?v=peak5'
import {climber} from './climber.js?v=peak5'
import {zone,feature} from './ridge.js?v=peak5'
const tau=Math.PI*2,cream=0xffebc7,ink=0x251831
const cube=new T.BoxGeometry(),gem=new T.OctahedronGeometry(),rock=new T.DodecahedronGeometry()
function piece(parent,g,c,x,y,z,w,h,d){
 const obj=new T.Mesh(g,new T.MeshLambertMaterial({color:c,flatShading:true}))
 obj.position.set(x,y,z);obj.scale.set(w,h,d);parent.add(obj);return obj
}
const box=(parent,c,...args)=>piece(parent,cube,c,...args)
function lights(scene){
 const sun=new T.DirectionalLight(0xffe0c0,2.25)
 sun.position.set(-4,7,4);scene.add(sun,new T.HemisphereLight(0xfffaff,0x87689d,1.6))
}
function animal(goat){
 const body=new T.Group(),coat=goat?0xe2c6a8:0xf47727
 piece(body,rock,coat,0,.42,0,.43,.24,.21)
 const head=new T.Group();body.add(head);head.position.set(.32,.61,0)
 piece(head,rock,coat,0,0,0,.225,.196,.2)
 piece(head,rock,cream,.14,-.067,0,.18,.103,.133)
 box(head,ink,.286,-.043,0,.058,.055,.082)
 const legs=[]
 for(const s of [-1,1]){
  piece(head,gem,coat,-.05,.158,s*.11,.086,.176,.07).rotation.x=s*.24
  box(head,ink,.132,.029,s*.133,.055,.051,.04)
  if(goat)piece(head,new T.ConeGeometry(.045,.36,5),ink,.008,.294,s*.075,1,1,1).rotation.z=.5
  for(const a of [-1,1]){
   const leg=new T.Group();body.add(leg);leg.position.set(s*.202,.36,a*.107)
   box(leg,coat,0,-.12,0,.09,.26,.09)
   box(leg,ink,.013,-.295,0,.1,.138,.1);legs.push(leg)
  }
 }
 const tail=new T.Group();tail.position.set(-.29,.45,0);body.add(tail)
 piece(tail,rock,coat,-.22,0,0,.28,.135,.123)
 piece(tail,rock,cream,-.46,0,0,.134,.105,.092)
 if(goat)tail.scale.setScalar(.4)
 body.scale.setScalar(goat?1.45:1.12)
 return {body,pose(t,moving){
  head.rotation.z=.11*Math.sin(1.78*t);head.rotation.y=-.39+.33*Math.sin(t*1.3)
  tail.rotation.z=-.28+.21*Math.sin(4*t)
  tail.rotation.y=.3*Math.cos(3*t)
  legs.forEach((leg,i)=>leg.rotation.z=moving*Math.sin(t*11)*(i===0||i===3?1:-1)*.56)
 }}
}
export function wild(scene){
 lights(scene)
 const fox=animal(false),goat=animal(true),arch=new T.Group(),beacon=new T.Group()
 scene.add(fox.body,goat.body,arch,beacon)
 const dark=piece(arch,new T.CircleGeometry(1,16),0x100d27,0,.75,.07,1.04,1.33,1)
 for(let i=0;i<=10;i++){
  const a=Math.PI*i/10
  piece(arch,rock,i%2?0x655a76:0x877587,Math.cos(a)*1.16,.7+1.53*Math.sin(a),0,.46,.46,.48)
 }
 for(const side of [-1,1]){
  piece(arch,rock,0x706175,side*1.14,.19,0,.45,.53,.5)
  for(let j=0;j<3;j++){
   const c=piece(arch,gem,0x46e8ff,side*(.71+j*.17),.22,.54,.12,.45-j*.092,.13)
   c.rotation.z=-side*.29;c.material.emissive.setHex(0x2088ae)
  }
 }
 box(beacon,0x372a42,0,.78,0,.085,1.56,.085)
 box(beacon,0xde5129,0,1.18,0,.72,.57,.095)
 for(const s of [0,1])box(beacon,cream,0,1.18,.057,s?.09:.38,s?.38:.09,.03)
 const lamp=piece(beacon,rock,0xff9a2a,0,1.72,0,.12,.12,.12)
 const bird=new T.Group();scene.add(bird)
 piece(bird,rock,0x392332,0,0,0,.29,.124,.15)
 piece(bird,rock,cream,.24,.073,0,.11,.108,.12)
 const wings=[-1,1].map(s=>{
  const shoulder=new T.Group();bird.add(shoulder)
  piece(shoulder,gem,0x5e3829,0,.04,s*.49,.245,.073,.6)
  for(let j=0;j<3;j++)box(shoulder,ink,-.08*j,0,s*.92,.066,.035,.33-j*.04)
  return shoulder
 })
 let actor,asked=false
 return (p,t,dt,hide)=>{
  fox.body.visible=goat.body.visible=arch.visible=beacon.visible=bird.visible=false
  if(actor)actor.root.visible=false
  if(hide||p.n>=levels)return
  const a=zone(p),k=feature(p)
  const cave=a.cave,side=a.side
  if(Math.abs(p.y-cave*20)<7){
   arch.visible=true;arch.position.set(side*3.1,cave*20,wall(cave,cave*20,side*3.1)+.49)
   dark.material.emissive.setRGB(.01,.03,.08+.035*Math.sin(2*t))
   fox.body.visible=true
   const walk=Math.sin(t*.85)
   fox.body.position.set(side*(2.38+.61*walk),cave*20+.036*Math.abs(Math.sin(11*t)),landing(cave)+2.02)
   fox.body.rotation.y=side*Math.cos(t*.85)>0?-.29:Math.PI+.29
   fox.pose(t,Math.abs(Math.cos(t*.85)))
  }else if(p.n%4===1&&p.n!==a.call&&p.y-p.n*20<5){
   goat.body.visible=true;goat.body.position.set(-2.28,p.n*20,landing(p.n)+1.62)
   goat.body.rotation.y=-.37;goat.pose(t,0)
  }
  if(p.mode==='cling'||p.mode==='reach'){
   const b=t%19
   bird.visible=b<5
   bird.position.set((b-2.5)*2.45,p.y+2.65+.34*Math.sin(b*2),p.z+1.35)
   bird.rotation.y=.28
   wings.forEach((w,i)=>w.rotation.x=(i?1:-1)*(.22+.48*Math.sin(5*t)))
  }
  if(k==='beacon'||k==='climb'||k==='rescue'){
   beacon.visible=true;beacon.position.set(1.52,p.n*20,landing(p.n)+1.69)
   lamp.material.emissive.setRGB(.53+.45*Math.sin(6*t),.063,0)
  }
  if(k==='rescue'){
   if(!asked){
    asked=true
    climber(15,true).then(r=>{actor=r;actor.root.visible=false;scene.add(r.root)}).catch(()=>{asked=false})
   }
   if(actor){
    actor.root.visible=true
    actor.update({mode:'walk',x:-2.14,y:p.n*20,z:landing(p.n)+1.73,angle:Math.PI-.4,air:0},dt,false)
   }
  }
 }
}

// A separate grotto shares the existing WebGL renderer. The puzzle can be
// played by tapping the actual crystals, or by pressing 1–3.
export function grotto(){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(56,1,.05,50)
 scene.background=new T.Color(0x100e2d);scene.fog=new T.FogExp2(0x1b1742,.097)
 lights(scene)
 let seed=87492
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<104;i++){
  const a=i*2.4,r=3.35+rand()*.7
  const b=piece(scene,rock,i%2?0x424372:0x342952,Math.cos(a)*r,Math.sin(a)*r*.86,-rand()*7,1+rand(),1.3,1.4)
  b.rotation.y=a
 }
 for(let i=0;i<27;i++){
  const x=rand()*7-3.5
  piece(scene,new T.ConeGeometry(.24,.45+rand()*2,6),0x5968a9,x,2.04,-rand()*4,1,1,1).rotation.z=Math.PI
 }
 box(scene,0x20245e,0,-1.53,-1,13,.21,12)
 const hues=[0x2df0e7,0xffad37,0xee60df]
 const stones=hues.map((color,i)=>{
  const g=new T.Group();scene.add(g)
  const b=piece(g,gem,color,0,0,0,.54,1,.54)
  b.material.emissive.setHex(color)
  for(const s of [-1,1])piece(g,gem,color,s*.33,-.38,0,.22,.57,.26).rotation.z=-s*.39
  piece(g,rock,0x484261,0,-1.2,0,.82,.54,.83)
  const glow=new T.PointLight(color,4,4);g.add(glow);glow.position.set(0,-.66,.54)
  return {g,b,glow}
 })
 const ray=new T.Raycaster()
 return {render(renderer,t,w,h,lit){
  cam.aspect=w/h;cam.position.set(0,.52,5.1);cam.lookAt(0,0,0);cam.updateProjectionMatrix()
  const scale=Math.min(1,cam.aspect*1.08)
  stones.forEach(({g,b,glow},i)=>{
   g.position.set((i-1)*1.58*scale,-.12,0);g.scale.set(scale,1,scale)
   b.position.y=Math.sin(t*1.74+i)*.07;b.rotation.y=.6*t+i
   b.material.emissiveIntensity=lit===i?2:.23
   glow.intensity=lit===i?10:3
  })
  renderer.render(scene,cam)
 },pick(x,y){
  ray.setFromCamera({x:2*x-1,y:1-2*y},cam)
  return stones.findIndex(({g})=>ray.intersectObject(g,true).length>0)
 }}
}
