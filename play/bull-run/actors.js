import * as T from '../three.js'
import {batch,group,unlit,plane,haze} from './model.js?v=br1'
import {route,clamp} from './motor.js?v=br1'
export function light(scene){
 scene.add(new T.HemisphereLight(0xffeafa,0x8896dd,1.65))
 const sun=new T.DirectionalLight(0xffe6ce,2.25)
 sun.position.set(5,8,-4);scene.add(sun)
 const rim=new T.DirectionalLight(0x80b5ff,1.45)
 rim.position.set(-3,3,5);scene.add(rim)
}
export function bulls(scene){
 const main=batch(),trim=batch(),leg=batch()
 const brown=0xb94718,gold=0xff961e
 main.ball(brown,0,1.72,0,1.14,1.08,1.79)
 main.ball(0xe16b15,0,2.06,-.8,1.26,1.2,1.26)
 main.ball(gold,0,1.68,-1.94,.96,.84,.8)
 main.ball(0x782617,0,1.24,-2.58,.75,.45,.46)
 main.rod(0x5d1520,[0,1.9,1.3],[0,1.13,2.14],.08,.12)
 for(const k of [-1,1]){
  main.rod(0xffeeae,[k*.55,2.15,-1.95],[k*1.32,2.31,-2.05],.32,.24)
  main.rod(0xffe99a,[k*1.32,2.31,-2.05],[k*1.66,3.12,-2.42],.24,.015)
  main.ball(0x311028,k*.31,1.31,-2.97,.13,.1,.08)
  trim.ball(0xfffa6b,k*.49,1.87,-2.57,.19,.12,.1)
  main.rod(0x692320,[k*.23,1.96,-2.65],[k*.76,2.19,-2.39],.12,.12)
 }
 main.add(new T.TorusGeometry(.199,.052,5,14),0xffcc37,0,1.07,-3.07)
 leg.rod(brown,[0,0,0],[0,-1.16,.15],.39,.21)
 leg.box(0x291527,0,-1.19,.15,.53,.39,.57)
 const body=main.mesh(),eyes=trim.mesh(null,unlit),limb=leg.mesh()
 const pack=[0,-1,1].map(k=>{
  const root=group(scene),legs=[]
  root.add(body.clone(),eyes.clone())
  for(const side of [-1,1])for(const end of [-1,1]){
   const l=limb.clone();l.position.set(side*.71,1.48,end*.99);legs.push(l);root.add(l)
  }
  const shade=plane(root,haze,0,.03,0,4,6,0x070715);shade.rotation.x=-Math.PI/2
  return {root,legs,k,shade}
 })
 return (s,t,shown)=>{
  for(const {root,legs,k,shade} of pack){
   root.visible=shown
   if(!shown)continue
   const phase=t*13+k*1.6,a=route.at(s-3-Math.abs(k)*2.6,4.35*k+.65*Math.sin(t*3+k))
   const dy=Math.sin(phase)**2*.22
   root.position.set(a.x,dy,a.z);root.rotation.y=-a.a;shade.position.y=.03-dy
   legs.forEach((l,i)=>l.rotation.x=.77*Math.sin(phase+i*.39+(i%2)*Math.PI))
  }
 }
}
const V=(...v)=>new T.Vector3(...v)
const loader=new T.GLTFLoader()
export async function operator(id){
 const {scene:model}=await loader.loadAsync('../'+window.cast[id].url)
 const bounds=new T.Box3().setFromObject(model,true)
 const height=bounds.max.y-bounds.min.y
 model.scale.multiplyScalar(1.85/height)
 model.position.y=-bounds.min.y*1.85/height
 const root=group()
 root.add(model)
 model.traverse(o=>{if(o.isMesh)o.frustumCulled=false})
 const bone=n=>model.getObjectByName(n)||model.getObjectByName('mixamorig'+n)
 const parts=[]
 for(const side of [-1,1])for(const arm of [true,false]){
  const prefix=side===1?'Left':'Right'
  const [first,second,end]=(arm?['Arm','ForeArm','Hand']:['UpLeg','Leg','Foot']).map(n=>bone(prefix+n))
  parts.push({first,second,end,arm,side})
 }
 // Rotate the actual GLB bones in world space, preserving each file's bind axes.
 const pos=b=>b.getWorldPosition(V())
 const quat=b=>b.getWorldQuaternion(new T.Quaternion())
 function aim(b,child,target){
  const base=pos(b),from=pos(child).sub(base).normalize()
  const delta=new T.Quaternion().setFromUnitVectors(from,target.clone().sub(base).normalize())
  b.quaternion.copy(quat(b.parent).invert().multiply(delta).multiply(quat(b)))
 }
 function reach({first,second,end,arm,side},point){
  const base=pos(first),joint=pos(second)
  const len=base.distanceTo(joint),tip=joint.distanceTo(pos(end))
  const goal=point.clone().sub(base)
  const dist=clamp(goal.length(),Math.abs(len-tip)+.001,len+tip-.001)
  goal.normalize()
  const along=(len*len+dist*dist-tip*tip)/(2*dist)
  const bend=V(-side*.74,arm?-.66:0,arm?.8:-.88)
  bend.addScaledVector(goal,-bend.dot(goal)).normalize()
  aim(first,second,base.clone().addScaledVector(goal,along).addScaledVector(bend,Math.sqrt(Math.max(0,len*len-along*along))))
  aim(second,end,base.addScaledVector(goal,dist))
 }
 const remote=batch(),lights=batch()
 for(const a of parts)if(a.arm&&a.first&&a.second&&a.end)reach(a,V(a.side*.18,1.075,.34))
 remote.box(0x262039,0,1.065,.4,.43,.225,.142,.17)
 remote.box(0xffb517,0,1.068,.47,.34,.14,.016,.17)
 for(const k of [-1,1]){
  remote.ball(0x090e1d,k*.137,1.052,.476,.052,.057,.019)
  remote.rod(0x0f1220,[k*.12,1.13,.36],[k*.12,1.224,.35],.022)
 }
 remote.rod(0x25223d,[.145,1.14,.407],[.27,1.515,.42],.009,.006)
 lights.ball(0xff3d40,.27,1.52,.42,.021,.021,.021)
 remote.mesh(root);lights.mesh(root,unlit)
 return root
}
