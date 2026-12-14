import * as T from '../three.js'
import {figure} from '../figure.js?v=studio1'
import {clamp,mix} from './climb.js?v=peak5'
const V=(...a)=>new T.Vector3(...a)
const pi=Math.PI,down=V(0,-1,0)
const clips=new Map()
export async function climber(index,guest=false){
 const d=window.cast[index]
 if(!clips.has(index))clips.set(index,figure({...d,url:'../'+d.url},1.85).catch(e=>{clips.delete(index);throw e}))
 const rig=guest?await figure({...d,url:"../"+d.url},1.85):await clips.get(index),model=rig.model,root=new T.Group()
 root.add(model)
 const hips=model.getObjectByName('hips'),neck=model.getObjectByName('neck')
 const unit=model.scale.x,parts=[]
 // Two-link inverse kinematics. Solve each limb in its parent's local space.
 for(const side of [-1,1])for(const arm of [true,false]){
  const first=model.getObjectByName((arm?'shoulder':'thigh')+side)
  const second=first.children.find(o=>o.isGroup)
  const len=second.position.length(),tip=arm?len*.86:second.children.find(o=>o.isGroup).position.length()
  parts.push({first,second,len,tip,arm,side,axis:second.position.clone().normalize()})
 }
 function reach(part,point){
  const {first,second,len,tip,axis,arm,side}=part
  const goal=hips.worldToLocal(point).sub(first.position)
  const dist=clamp(goal.length(),Math.abs(len-tip)+.01,len+tip-.01)
  goal.normalize()
  const along=(len*len+dist*dist-tip*tip)/(2*dist)
  const bend=V(side*.64,arm?-.65:0,arm?-.92:.9)
  bend.addScaledVector(goal,-bend.dot(goal)).normalize()
  const elbow=goal.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,len*len-along*along)))
  first.quaternion.setFromUnitVectors(axis,elbow.clone().normalize())
  const lower=goal.multiplyScalar(dist).sub(elbow).normalize().applyQuaternion(first.quaternion.clone().invert())
  second.quaternion.setFromUnitVectors(down,lower)
 }
 const belt=new T.Mesh(new T.CylinderGeometry(.275,.25,.09,12),new T.MeshBasicMaterial({color:0x272539}))
 const ring=new T.Mesh(new T.TorusGeometry(.059,.015,6,12),new T.MeshBasicMaterial({color:0xffac27}))
 ring.position.set(.21,-.01,-.16);belt.add(ring);root.add(belt)
 const shadow=new T.Mesh(new T.CircleGeometry(.45,24),new T.MeshBasicMaterial({transparent:true,color:0x29152a,opacity:.39,depthWrite:false,side:T.DoubleSide}))
 shadow.rotation.x=-pi/2;root.add(shadow)
 let clock=0
 return {root,update(p,dt,menu){
  clock+=dt
  root.position.set(p.x,p.y,p.z)
  const climbing=!menu&&['reach','cling','mantle'].includes(p.mode),fall=p.mode==='fall'
  for(const part of parts){part.first.rotation.set(0,0,0);part.second.rotation.set(0,0,0)}
  const run=p.walking&&!menu&&p.mode==='walk'
  hips.rotation.z=0
  rig.update(run,dt*(run?p.stride*.32:1))
  const yaw=menu?-.24:p.mode==='summit'?0:pi-(climbing?0:p.angle)
  root.rotation.y+=Math.atan2(Math.sin(yaw-root.rotation.y),Math.cos(yaw-root.rotation.y))*(menu?1:1-Math.exp(-dt*14))
  shadow.visible=!climbing&&!fall;shadow.position.y=.03-p.air
  belt.position.y=hips.position.y*unit+.07
  if(fall||p.air>.08||p.mode==='summit'){
   for(const a of parts)if(a.arm){
    a.first.rotation.z=a.side*(p.mode==='summit'?2.65:1.44+.28*Math.sin(clock*11))
    a.second.rotation.x=-.34
   }
  }
  if(!climbing)return
  const t=clamp(p.clock/p.duration,0,1),move=p.mode==='reach',mantle=p.mode==='mantle'
  const pull=move?Math.sin(pi*t):0
  hips.rotation.x=.19+.09*pull+(mantle?.48*Math.sin(pi*t):0)
  hips.rotation.y=p.hand*.13*pull;neck.rotation.x=-.33
  if(p.grip<24)hips.rotation.z=.046*Math.sin(clock*31)
  root.updateMatrixWorld(true)
  for(const a of parts){
   const {arm,side}=a,lead=side===-p.hand
   const stretch=move?Math.sin(pi*clamp(t*(lead?1.64:1.1),0,1)):0
   const dx=side*(arm?.21:.24)
   let point
   if(arm){
    const high=lead?.12:-.1
    point=V(p.x-dx,p.y+1.4+high+.21*stretch,p.z-.46)
    if(lead){
     const lock=move?clamp(t*2.3,0,1):1
     point.lerp(V(p.hold.x-dx*.64,p.hold.y+.04,p.hold.z+.095),lock)
    }else if(move&&p.prev){
     point.lerp(V(p.prev.x-dx*.55,p.prev.y,p.prev.z+.11),clamp(1.4-2*t,0,1))
    }
   }else{
    point=V(p.x-dx,p.y+.16+(lead?.03:.3)+.24*stretch,p.z-.23)
   }
   reach(a,point)
  }
 }}
}
