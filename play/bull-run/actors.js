import * as T from '../three.js'
import {batch,group,unlit,plane,haze,texture} from './model.js?v=br2'
import {route,clamp} from './motor.js?v=br2'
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
 return (s,t,shown,track=route)=>{
  for(const {root,legs,k,shade} of pack){
   root.visible=shown
   if(!shown)continue
   const phase=t*13+k*1.6,a=track.at(s-3-Math.abs(k)*2.6,4.35*k+.65*Math.sin(t*3+k))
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
 const arms=[]
 for(const side of [-1,1]){
  const prefix=side===1?'Left':'Right'
  const [first,second,end]=['Arm','ForeArm','Hand'].map(n=>bone(prefix+n))
  arms.push({first,second,end,side})
 }
 // Rotate the actual GLB bones in world space, preserving each file's bind axes.
 const pos=b=>b.getWorldPosition(V())
 const quat=b=>b.getWorldQuaternion(new T.Quaternion())
 function aim(b,child,target){
  const base=pos(b),from=pos(child).sub(base).normalize()
  const delta=new T.Quaternion().setFromUnitVectors(from,target.clone().sub(base).normalize())
  b.quaternion.copy(quat(b.parent).invert().multiply(delta).multiply(quat(b)))
 }
 function reach({first,second,end,side},point){
  const base=pos(first),joint=pos(second)
  const len=base.distanceTo(joint),tip=joint.distanceTo(pos(end))
  const goal=point.clone().sub(base)
  const dist=clamp(goal.length(),Math.abs(len-tip)+.001,len+tip-.001)
  goal.normalize()
  const along=(len*len+dist*dist-tip*tip)/(2*dist)
  const bend=V(side*.78,-.72,-.25)
  bend.addScaledVector(goal,-bend.dot(goal)).normalize()
  aim(first,second,base.clone().addScaledVector(goal,along).addScaledVector(bend,Math.sqrt(Math.max(0,len*len-along*along))))
  aim(second,end,base.addScaledVector(goal,dist))
 }
 // The rigs have wrist bones but no finger bones. Measure each palm's axis
 // from its own weighted vertices before posing the arms around the grips.
 model.updateMatrixWorld(true)
 function palm(hand){
  const axis=V(),v=V()
  model.traverse(o=>{
   if(!o.isSkinnedMesh)return
   const index=o.skeleton.bones.indexOf(hand)
   if(index<0)return
   const {position,skinIndex,skinWeight}=o.geometry.attributes
   for(let i=0;i<position.count;i++){
    for(let j=0;j<4;j++){
     if(skinIndex.getComponent(i,j)!==index||skinWeight.getComponent(i,j)<.7)continue
     o.getVertexPosition(i,v)
     axis.add(v.applyMatrix4(o.matrixWorld).sub(pos(hand)))
    }
   }
  })
  return axis.normalize().applyQuaternion(quat(hand).invert())
 }
 const shoulders=arms.map(a=>pos(a.first))
 const y=Math.min(1.1,(shoulders[0].y+shoulders[1].y)*.5-.185)
 const z=Math.min(.35,...arms.map(a=>{
  const base=pos(a.first),elbow=pos(a.second)
  const span=base.distanceTo(elbow)+elbow.distanceTo(pos(a.end))
  return base.z+Math.sqrt(Math.max(.04,span**2-(base.y-y)**2))*.86
 }))
 const grip=[2,3,4,8,11].includes(id)?.209:.185
 for(const a of arms){
  const local=palm(a.end)
  reach(a,V(a.side*grip,y,z))
  if(local.lengthSq()){
   const from=local.applyQuaternion(quat(a.end))
   const to=V(-a.side*(grip>.2?.33:.58),-.04,1).normalize()
   const turn=new T.Quaternion().setFromUnitVectors(from,to)
   a.end.quaternion.copy(quat(a.end.parent).invert().multiply(turn).multiply(quat(a.end)))
  }
 }
 const pad=group(root,0,y,z+.061),remote=batch(),lights=batch()
 remote.box(0x10152d,0,0,0,.33,.155,.103)
 remote.box(0xffaa16,0,.038,.055,.267,.049,.012)
 remote.box(0x282e47,0,-.019,.054,.243,.095,.014)
 for(const k of [-1,1]){
  remote.ball(0x191827,k*.15,-.016,0,.051,.086,.053)
  remote.rod(0x090c20,[k*.092,.065,-.02],[k*.092,.114,-.035],.013)
  remote.ball(0x28223b,k*.092,.111,-.035,.03,.012,.023)
 }
 remote.rod(0x0e1023,[.145,.059,.008],[.277,.345,.029],.008,.005)
 lights.ball(0xff392e,.277,.345,.029,.015,.015,.015)
 lights.box(0x30ffce,0,-.052,.063,.058,.008,.006)
 const label=texture(256,80,c=>{
  c.fillStyle='#ffd732';c.font='italic 1000 72px Arial';c.textAlign='center';c.fillText('MAXI',128,67)
 })
 plane(pad,label,0,.001,.063,.183,.059)
 remote.mesh(pad);lights.mesh(pad,unlit)
 root.userData.fov=id===7?40:y<.98?38:35.5
 return root
}
