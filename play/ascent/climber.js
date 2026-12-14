import * as T from '../three.js'
import {clamp} from './climb.js?v=peak7'
const V=(...a)=>new T.Vector3(...a),pi=Math.PI
const loader=new T.GLTFLoader(),cache=new Map()
async function load(id){
 if(!cache.has(id))cache.set(id,loader.loadAsync('../'+window.cast[id].url).catch(e=>{cache.delete(id);throw e}))
 const {scene,animations}=await cache.get(id)
 const model=scene.clone(),bones=new Map(),source=[],copies=[]
 scene.traverse(o=>source.push(o));model.traverse(o=>copies.push(o))
 model.traverse(o=>{if(o.isBone)bones.set(o.name,o);if(o.isMesh)o.frustumCulled=false})
 // Each visitor needs independent bone transforms, even with identical skins.
 scene.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const mesh=copies[source.indexOf(o)],s=o.skeleton.clone()
  s.bones=o.skeleton.bones.map(b=>bones.get(b.name))
  mesh.bind(s,o.bindMatrix)
 })
 model.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(model,true)
 model.scale.multiplyScalar(1.85/(bounds.max.y-bounds.min.y))
 const mixer=new T.AnimationMixer(model)
 const actions=['Walking','Running'].map(n=>mixer.clipAction(animations.find(a=>a.name===n)))
 return {model,mixer,actions}
}
export async function climber(index){
 const id=window.originalSkin(index)
 const {model,mixer,actions}=await load(id),root=new T.Group()
 root.add(model)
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
 const shadow=new T.Mesh(new T.CircleGeometry(.45,24),new T.MeshBasicMaterial({transparent:true,color:0x29152a,opacity:.39,depthWrite:false,side:T.DoubleSide}))
 shadow.rotation.x=-pi/2;root.add(shadow)
 // A paused mixer can skip unchanged tracks. Undo last frame's IK before sampling it.
 const neutral=parts.flatMap(a=>[a.first,a.second]).map(b=>[b,b.quaternion.clone()])
 let posed=false,clock=0,last=-1
 return {root,update(p,dt,menu){
  clock+=dt
  root.position.set(p.x,p.y,p.z);model.position.z=0
  const climbing=!menu&&['reach','cling','mantle'].includes(p.mode),fall=p.mode==='fall'
  const run=p.walking&&!menu&&p.mode==='walk'
  if(posed)for(const [b,q] of neutral)b.quaternion.copy(q)
  const motion=run?1:0
  if(last!==motion){mixer.stopAllAction();actions[motion].play();last=motion}
  if(run)mixer.update(dt*p.stride*.26)
  else mixer.setTime(.08*actions[0].getClip().duration)
  model.position.y=.025+window.cast[id].ground[run?'Running':'Walking']*model.scale.y+(run?0:.012*Math.sin(clock*3))
  posed=climbing||fall||p.air>.08||p.mode==='summit'
  if(posed)for(const [b,q] of neutral)q.copy(b.quaternion)
  const yaw=menu?-.24:p.mode==='summit'?0:pi-(climbing?0:p.angle)
  root.rotation.y+=Math.atan2(Math.sin(yaw-root.rotation.y),Math.cos(yaw-root.rotation.y))*(menu?1:1-Math.exp(-dt*14))
  shadow.visible=!climbing&&!fall;shadow.position.y=.03-p.air
  if(fall||p.air>.08||p.mode==='summit'){
   root.updateMatrixWorld(true)
   for(const a of parts)if(a.arm){
    const base=pos(a.first)
    reach(a,base.add(V(a.side*(p.mode==='summit'?1:-1)*.42,p.mode==='summit'?.47:.06*Math.sin(clock*11),0)))
   }
  }
  if(!climbing)return
  const t=clamp(p.clock/p.duration,0,1),move=p.mode==='reach'
  model.position.z=.09
  root.updateMatrixWorld(true)
  for(const a of parts){
   const {arm,side}=a,lead=!p.hand||side===-p.hand
   const stretch=move?Math.sin(pi*clamp(t*(lead?1.64:1.1),0,1)):0
   const dx=side*(arm?.21:.24)
   let point
   if(arm){
    const high=lead?.12:-.1
    point=V(p.x-dx,p.y+1.4+high+.21*stretch,p.z-.46)
    if(lead){
     const lock=move?clamp(t*2.3,0,1):1
     point.lerp(V(p.hold.x-dx*.64,p.hold.y+.04,p.hold.z+.095),lock)
    }else if(p.brace&&p.mode!=='mantle'){
     point.set(p.brace.x-dx*.56,p.brace.y+.04,p.brace.z+.09)
    }else if(move&&p.prev){
     point.lerp(V(p.prev.x-dx*.55,p.prev.y,p.prev.z+.11),clamp(1.7-2*t,0,1))
    }
   }else{
    point=V(p.x-dx,p.y+.16+(lead?.03:.3)+.24*stretch,p.z-.23)
   }
   reach(a,point)
  }
 }}
}
