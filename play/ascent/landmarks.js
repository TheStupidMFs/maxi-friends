import * as T from '../three.js'
import {landing,span} from './climb.js?v=peak10'
import {stopAt,completed} from './backcountry.js?v=peak13'
import {prop} from './fire.js?v=peak11'
const mint=0x46ffe6,sun=0xffc352,ink=0x16273b,wood=0x81422c,plank=0xbd7945,snow=0xffedcd
const tau=Math.PI*2
const group=parent=>{const g=new T.Group();parent.add(g);return g}
const stone=(r=.5)=>new T.DodecahedronGeometry(r)
function evergreen(add,x,z,h){
 add(new T.CylinderGeometry(.055,.115,h*.69,6),x,h*.33,z,wood)
 for(let i=0;i<3;i++)add(new T.ConeGeometry(h*(.256-i*.046),h*.5,7),x,h*(.42+i*.17),z,[0x194e49,0x32735d,0x68a66a][i])
}
function lake(root){
 root.add(prop((box,add)=>{
  const water=(r,y,c)=>add(new T.CylinderGeometry(r,r,.033,48).scale(1,1,.71),0,y,0,c)
  water(3.44,.041,0x74ebde);water(3.27,.062,0x28bcca);water(2.83,.083,0x127fa5);water(2.17,.104,0x145c85)
  for(let i=0;i<41;i++){
   const a=i*tau/41,r=.16+.24*Math.abs(Math.sin(7*a))
   add(stone(r).scale(1.24,.79,1),3.5*Math.cos(a),r*.36,2.51*Math.sin(a),i%2?0x618397:0xa5b5b8)
   if(i%4===0)evergreen(add,3.07*Math.cos(a),-2.8-.46*Math.cos(i),1.4+Math.abs(Math.sin(i))*2)
  }
  for(let i=-2;i<=2;i++)add(stone().scale(2.4,4-.52*Math.abs(i),1.93),i*.853,.67,-2.27,i%2?0x657881:0x53667a)
  for(let i=-4;i<=4;i++){
   const h=2.18+.158*Math.cos(i)
   box(i*.151,h*.5,-1.34+.042*Math.cos(i),.152,h,.255,i%2?0x74dcec:0xaafaff)
   add(stone(.263),i*.184,.189,-1.27,i%2?0xe4ffff:0x5eeeff)
  }
  for(let i=0;i<26;i++){
   const x=2.87*Math.cos(i*2.4),z=1.62*Math.sin(i*2.4)
   box(x,.127,z,.12+i%4*.068,.009,.034,0x8debeb)
  }
  for(const s of [-1,1])for(let j=0;j<6;j++){
   const x=s*(2.44+j*.094),z=1.67+.23*Math.sin(j*2)
   add(new T.ConeGeometry(.063,.7+Math.sin(j)*.28,5),x,.31,z,0x5c9f49,j*.063)
   if(j%3===0)add(stone(.092),x,.69,z,sun)
  }
 }))
 const ring=new T.Mesh(new T.RingGeometry(.928,1,48),new T.MeshBasicMaterial({color:mint,side:T.DoubleSide}))
 ring.rotation.x=-Math.PI/2;ring.position.set(0,.161,.19);root.add(ring)
 const target=ring.clone();target.scale.setScalar(1.1);target.position.y=.146;target.material=new T.MeshBasicMaterial({color:snow,side:T.DoubleSide});root.add(target)
 const foam=prop((box)=>{
  for(let i=-3;i<=3;i++)box(i*.16,0,0,.048,.19+i%3*.025,.042,0xdfffff)
 })
 root.add(foam)
 return (t,phase,ready)=>{
  ring.scale.setScalar(.22+phase*1.76);ring.material.color.setHex(ready?sun:mint)
  foam.position.set(0,1.9-(t*1.88%1.6),-1.13)
 }
}
function market(root){
 root.add(prop((box,add)=>{
  for(const s of [-1,1]){
   box(s*1.63,1.12,0,.178,2.5,.22,wood,s*.046)
   box(s*1.63,.165,0,.347,.32,.38,ink)
   for(let i=0;i<4;i++)box(s*1.24,1.22+i*.23,-.28,.58,.214,.08,i%2?wood:plank,.05*s)
  }
  for(let i=0;i<5;i++)box(0,.12+i*.166,.431,3.26,.15,.63,i%2?wood:plank)
  box(0,.94,.47,3.75,.19,1.1,0xd1894a)
  box(0,1.68,-.25,2.08,1.11,.197,0x101b31)
  for(let j=0;j<9;j++){
   const c=[.3,.46,.23,.38,.59,.49,.34,.57,.78][j],x=(j-4)*.213,bad=[2,5,6].includes(j)
   box(x,1.205+c,-.129,.027,.342,.03,bad?0xf6594e:mint)
   box(x,1.25+c,-.095,.126,.185,.038,bad?0xf6594e:mint)
  }
  for(let j=-8;j<=8;j++){
   if(j===5||j===-6)continue
   const x=j*.244
   box(x,2.82-Math.abs(x)*.269,0,.26,.174,1.85+.23*Math.cos(j*3),j%2?0x30555e:0x3a6d70,-Math.sign(j)*.259)
  }
  box(0,2.35,0,3.83,.19,.215,wood)
  box(-.27,2.56,.986,1.504,.48,.14,wood,-.068)
  const sign=group(root)
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=112
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#40251f';ctx.fillRect(0,0,512,112)
  ctx.fillStyle='#ffdc75';ctx.font='italic 900 71px Arial';ctx.textAlign='center'
  ctx.fillText('EXCHANGE',256,82,484)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  const face=new T.Mesh(new T.PlaneGeometry(1.43,.394),new T.MeshBasicMaterial({map}))
  face.position.set(-.27,2.56,1.067);face.rotation.z=-.068;sign.add(face)
  for(let i=0;i<2;i++){
   const x=1.69+i*.36
   box(x,.39,.95+i*.54,.75,.76,.74,wood)
   for(const s of [-1,1])box(x,.39,1.34+i*.54,.068,.956,.05,plank,s*.785)
  }
  box(-1.08,1.21,.52,.63,.348,.52,ink)
  for(let i=0;i<4;i++)box(-1.297+i*.142,1.359,.787,.108,.055,.066,snow)
  box(.779,1.239,.5,.91,.383,.48,0x612e20)
  for(const s of [-1,1])box(.779+s*.31,1.239,.502,.087,.407,.51,0xcd8837)
  box(.779,1.25,.763,.174,.176,.05,sun)
  for(let i=0;i<6;i++)add(stone(.22),Math.cos(i*7)*2.3,.08,Math.sin(i*7)*1.3,0x77645c)
 }))
 const tag=prop((box,add)=>{
  box(0,.059,0,.193,.078,.19,wood)
  add(new T.CylinderGeometry(.078,.096,.24,6),0,-.098,0,sun)
  box(0,-.24,0,.193,.064,.19,wood)
 })
 tag.position.set(1.365,2.21,.75);root.add(tag)
 return t=>{tag.rotation.z=Math.sin(t*2)*.22}
}
function wildlife(root,kind){
 const ram=kind===1
 const coat=[0xffedd3,0xc77944,0x344768][kind],patch=kind===2?0x77e2fe:0xfff7d0,horn=ram?0x663927:kind===2?mint:sun
 const animal=group(root)
 animal.rotation.y=-.43;animal.position.set(-.16,0,0)
 animal.add(prop((box,add)=>{
  const oval=(x,y,z,w,h,d,c,r=0)=>add(new T.IcosahedronGeometry(1,1).scale(w,h,d),x,y,z,c,r)
  oval(-.17,1,0,.798,.405,.357,coat)
  oval(-.76,1.09,0,.301,.326,.303,coat)
  oval(.403,1.334,0,.295,.584,.27,coat,-.416)
  oval(.58,1.371,.02,.188,.462,.213,patch,-.416)
  oval(-1.01,1.16,0,.191,.115,.112,patch,-.67)
  for(const s of [-1,1])for(const a of [-1,1]){
   const x=-.182+s*.523-a*.081
   oval(x,.779,a*.182,.15,.346,.133,coat,s*.155)
   add(new T.CylinderGeometry(.078,.054,.547,7),x+s*.02,.373,a*.18,coat,-s*.139)
   box(x,.084,a*.18,.162,.17,.133,ink)
  }
 }))
 const head=group(animal)
 head.position.set(.61,1.698,0)
 head.add(prop((box,add)=>{
  add(new T.IcosahedronGeometry(.319,1).scale(1.21,1,.89),.1,0,0,coat)
  add(stone(.205).scale(1.24,.827,.904),.329,-.112,0,patch)
  add(stone(.093).scale(.78,.72,1.35),.513,-.103,0,ink)
  for(const s of [-1,1]){
   add(new T.OctahedronGeometry(1).scale(.129,.207,.086),-.035,.225,s*.236,coat,-.621)
   add(new T.SphereGeometry(.052,10,7),.254,.039,s*.233,ink)
   add(stone(.016),.284,.06,s*.266,snow)
   if(ram){
    add(new T.TorusGeometry(.237,.083,7,18,5.43),-.033,.093,s*.328,horn,.84)
   }else{
    const branch=(a,b,r)=>{
     const v=new T.Vector3(...a),w=new T.Vector3(...b),delta=w.clone().sub(v)
     const g=new T.CylinderGeometry(r*.57,r,delta.length(),6)
     g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()))
     add(g,...v.lerp(w,.5).toArray(),horn)
    }
    branch([0,.178,s*.135],[-.094,.49,s*.408],.063)
    branch([-.094,.475,s*.407],[-.287,.653,s*.542],.05)
    branch([-.28,.65,s*.542],[-.392,.956,s*.554],.042)
    branch([-.094,.48,s*.408],[.063,.777,s*.365],.046)
    branch([-.25,.62,s*.516],[-.172,.894,s*.491],.038)
   }
  }
 }))
 root.add(prop((box,add)=>{
  add(new T.CylinderGeometry(.94,1,.016,18).scale(1.12,1,.5),-.3,.043,0,0x45545b)
  for(const s of [-1,1]){
   evergreen(add,s*2.04,-1.62,3.561)
   for(let j=0;j<6;j++)add(stone(.134+j*.039),s*(1.5+j*.124),.085,.86*Math.cos(j*2),0x596477)
   for(let j=0;j<10;j++)add(new T.ConeGeometry(.069,.25+.221*Math.sin(j*2),5),s*(.99+.092*j),.147,.64+.166*Math.sin(j),0x95b459,-s*.265)
  }
 }))
 return (t,phase)=>{
  head.rotation.y=-.034-1.176*phase
  head.rotation.z=-.53*(1-phase)
  animal.position.y=.009+.009*Math.sin(t*2.6)
 }
}
function gate(root,inside){
 root.add(prop((box,add)=>{
  if(inside){
   for(let i=0;i<62;i++){
    const a=i*2.4
    add(stone(.86+i%5*.137),Math.cos(a)*3.43,Math.sin(a)*3.31+1.18,-2-i%5, i%2?0x322653:0x253353)
   }
   for(let i=0;i<14;i++)add(new T.ConeGeometry(.236,.936+Math.abs(Math.sin(7*i))*1.435,6),i*.469-3,4.1,-.93,0x514274,Math.PI)
   add(new T.CylinderGeometry(.714,.872,.641,8),0,.317,0,0x5e5487)
   add(new T.CylinderGeometry(.743,.763,.074,8),0,.642,0,mint)
   for(let j=0;j<4;j++)add(new T.TorusGeometry(.49+j*.34,.021,5,32),0,1.537,-1.85,0x5b5ea7)
  }else{
   for(let i=0;i<19;i++){
    const a=i*Math.PI/18
    add(stone(.55+.22*Math.sin(i*4)**2),1.778*Math.cos(a),.43+2.12*Math.sin(a),0,i%2?0x635782:0x39465c)
   }
   add(new T.CircleGeometry(1,24).scale(1.759,2.285,1),0,.23,-.143,0x170f31)
   for(let j=0;j<3;j++)box(0,.101+j*.166,.796-j*.277,2.37-j*.288,.196,.89,0x635782)
  }
  for(const s of [-1,1])for(let j=0;j<5;j++)add(new T.OctahedronGeometry(1).scale(.176,.464+j*.146,.214),s*(1.19+.182*j),.37+.117*j,.79+.368*Math.sin(j),j%2?0x7e8dfb:mint,-s*.29)
 }))
 const key=prop((box,add)=>{
  add(new T.TorusGeometry(.234,.059,7,18),0,.218,0,sun)
  box(0,-.306,0,.094,.617,.091,sun)
  for(let j=0;j<2;j++)box(.11,-.54+j*.181,0,.268,.089,.093,sun)
  add(new T.OctahedronGeometry(.124),0,.211,0,mint)
 })
 root.add(key)
 return t=>{key.position.set(0,1.377+.064*Math.sin(t*2),.19);key.rotation.y=.49*Math.sin(t);key.rotation.z=-.29}
}
const routes=new Map()
export function landmark(n){
 const s=stopAt(n)
 if(!s)return
 if(!routes.has(n)){
  const x=s.side*(span(n,s.side)-(s.i===0?5.26:2.81)),d=n?1.96:12.86
  routes.set(n,{...s,x,d,z:landing(n)+d,center:landing(n)+(n?(s.i===0?-1.66:-.89):8.82)})
 }
 return routes.get(n)
}
export const atSite=(p,s=landmark(p.n))=>!!s&&s.n===p.n&&p.mode==='walk'&&!p.air&&Math.abs(p.x-s.x)<2.21&&p.z>=s.center-1.18&&p.z<s.z+2.12
export function landmarks(scene,reduced){
 const models=new Map(),cam=new T.PerspectiveCamera(46,1,.06,80),stage=new T.Scene()
 const sky=new T.Color(),mist=new T.Fog(0xbed4d5,7,27)
 const diorama=prop((box,add)=>{
  add(new T.CylinderGeometry(36,36,.13,48),0,-.065,0,0x516f63)
  for(let i=0;i<96;i++){
   const x=Math.cos(i*3.84)*(.36*(i%14)+1.84),z=Math.sin(i*3.84)*(.36*(i%14)+1.84)
   add(stone(.104+.074*Math.sin(i)).scale(1,.58,1),x,.017,z,i%2?0x78956a:0x44705a)
  }
  for(let i=-9;i<=9;i++){
   const h=4.81+1.56*Math.cos(i*7.739)
   add(new T.ConeGeometry(3.72,h*2,6),i*2.1,0,-13,0x3b6179)
   add(new T.ConeGeometry(.99,h*.53,6),i*2.1,h*.738,-13,snow)
   evergreen(add,i*.97,-4.88-.6*Math.sin(i),1.91+1.73*Math.abs(Math.cos(i)))
  }
 })
 const floor=prop(box=>box(0,-.056,0,16,.112,16,0x181931))
 stage.add(floor,diorama);stage.background=sky;stage.fog=mist
 const cairn=prop((box,add)=>{
  for(let i=0;i<3;i++)add(stone(.269-i*.045).scale(1,.684,1),0,.145+i*.237,0,i===1?mint:ink)
  add(new T.OctahedronGeometry(.139),0,.993,0,mint)
 })
 scene.add(cairn)
 function get(s,inside){
  const key=s.i===2?'animal'+s.stage%3:s.i===3&&inside?'vault':s.i
  if(!models.has(key)){
   const root=new T.Group()
   const pose=[lake,market,wildlife,gate][s.i](root,s.i===2?s.stage%3:inside)
   models.set(key,{root,pose})
  }
  return models.get(key)
 }
 let current
 function use(model,parent,x,y,z){
  if(current&&model!==current)current.root.removeFromParent()
  current=model
  if(!model)return
  const root=model.root
  if(root.parent!==parent)parent.add(root)
  root.position.set(x,y,z)
 }
 function trail(p,t,hide){
  const s=hide?null:landmark(p.n)
  cairn.visible=false
  if(!s||p.y>p.n*20+7){use(null);return}
  const m=get(s,false)
  use(m,scene,s.x,p.n*20+.036,s.center)
  m.pose(reduced?0:t,reduced?.71:.5+.49*Math.sin(t*1.32),false)
  cairn.visible=!completed(p,s)
  cairn.position.set(s.x-s.side*1.24,p.n*20+.05,s.z-.14)
 }
 function render(renderer,s,w,h,t,phase,ready){
  const m=get(s,true),cave=s.i===3
  use(m,stage,0,0,0)
  m.pose(reduced?0:t,phase,ready)
  floor.visible=cave;diorama.visible=!cave
  sky.setHex(cave?0x110b2d:0x85cbe8);mist.color.setHex(cave?0x130d33:0xc5d9dd)
  cam.aspect=w/h
  const distance=Math.max(s.i===0?7.4:5.15,[6.24,4.39,3.22,4.3][s.i]/(cam.aspect*.84))
  const rise=s.i===0?.693:.189,aim=s.i===0?.41:1.387
  mist.near=distance*Math.hypot(1,rise)+1.45;mist.far=mist.near+13
  cam.position.set(s.i===1?-.38:0,aim+rise*distance,distance)
  cam.lookAt(0,aim,0);cam.updateProjectionMatrix()
  renderer.render(stage,cam)
 }
 return {trail,render}
}
