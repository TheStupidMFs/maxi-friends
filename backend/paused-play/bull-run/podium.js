import * as T from '../three.js'
import {texture,plane,haze} from './model.js?v=br4'
import {light} from './actors.js?v=br4'

// Cache dance poses in the operator's own bind axes, then restore the remote pose on exit.
const poses=new WeakMap()
function choreograph(root){
 const [model,remote]=root.children
 const bones=[]
 model.traverse(o=>{if(o.isBone)bones.push(o)})
 const v=(...args)=>new T.Vector3(...args),pos=o=>o.getWorldPosition(v()),q=o=>o.getWorldQuaternion(new T.Quaternion())
 const save=()=>bones.map(b=>b.quaternion.clone())
 const rest=save()
 const reset=()=>bones.forEach((b,i)=>b.quaternion.copy(rest[i]))
 function aim(a,b,dir){
  if(!a||!b)return
  const turn=new T.Quaternion().setFromUnitVectors(pos(b).sub(pos(a)).normalize(),dir.normalize())
  a.quaternion.copy(q(a.parent).invert().multiply(turn).multiply(q(a)))
 }
 function pose(side){
  reset()
  for(const sign of [-1,1]){
   const part=n=>bones.find(b=>b.name.endsWith((sign===1?'Left':'Right')+n))
   const arm=part('Arm'),elbow=part('ForeArm'),hand=part('Hand')
   const thigh=part('UpLeg'),knee=part('Leg'),foot=part('Foot'),flat=foot&&q(foot)
   const up=side===sign
   aim(arm,elbow,up?v(sign,.65,.3):v(.55*sign,-.92,.38))
   aim(elbow,hand,up?v(sign*.26,1,.28):v(-sign*.7,side?.64:-.3,1))
   aim(thigh,knee,v(.22*sign,-1,side?.15:.58))
   aim(knee,foot,v(0,-1,side?-.14:-.58))
   if(flat)foot.quaternion.copy(q(foot.parent).invert().multiply(flat))
  }
  return save()
 }
 const down=pose(0),left=pose(-1),right=pose(1)
 const feet=bones.filter(b=>/(Left|Right)Foot$/.test(b.name))
 const floor=()=>feet.length?Math.min(...feet.map(b=>root.worldToLocal(pos(b)).y)):0
 reset()
 const base=floor()
 return {dance(t){
  remote.visible=false
  const beat=Math.sin(t*6.55),lift=beat*beat
  bones.forEach((b,i)=>b.quaternion.slerpQuaternions(down[i],(beat>0?right:left)[i],lift))
  root.rotation.set(0,.16+beat*.27,-beat*.072)
  root.position.set(-1.04+.11*beat,base-floor()+.012,.02)
 },reset(){reset();remote.visible=true;root.rotation.set(0,0,0);root.position.set(0,0,0)}}
}
export function podium(){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-2,2,2,-1,.01,24)
 cam.position.set(0,3.58,10);cam.lookAt(0,.85,0)
 light(scene)
 const key=new T.DirectionalLight(0xfff4d7,1.48)
 key.position.set(2,4,5);scene.add(key)
 const backdrop=texture(960,600,(c,w,h)=>{
  const bg=c.createRadialGradient(480,320,12,480,320,485)
  bg.addColorStop(0,'#603479');bg.addColorStop(.48,'#2a235d');bg.addColorStop(1,'#0b0921')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  for(const s of [-1,1]){
   c.save();c.translate(480,0);c.scale(s,1)
   for(let i=0;i<4;i++){
    c.fillStyle='#ffda8414';c.beginPath();c.moveTo(330+i*43,0);c.lineTo(408+i*43,0);c.lineTo(80+i*84,430);c.lineTo(-70+i*84,430);c.fill()
   }
   for(let i=0;i<19;i++)for(let j=0;j<3;j++){
    c.fillStyle=j===1?'#ffcb5b99':'#ffd98133'
    c.fillRect(i*26,258+j*14-i*i*.14,20,7)
   }
   c.restore()
  }
 })
 scene.background=backdrop
 function disc(radius,y,color,height){
  const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,height,96),new T.MeshBasicMaterial({color}))
  scene.add(mesh);mesh.position.y=y-height/2
 }
 disc(2.21,-.13,0x100f2e,.16);disc(2.21,-.092,0xffb522,.038);disc(2.21,-.06,0x4a3972,.032)
 disc(2.14,-.05,0xffeb86,.015);disc(2.12,-.01,0x221e47,.04)
 const shadow=plane(scene,haze,-1.06,.002,0,1.5,1.2,0x03021a)
 shadow.rotation.x=-Math.PI/2
 const flakes=new T.InstancedMesh(new T.PlaneGeometry(.037,.084),new T.MeshBasicMaterial({side:T.DoubleSide}),110)
 const o=new T.Object3D()
 for(let i=0;i<flakes.count;i++)flakes.setColorAt(i,new T.Color([0xffbd20,0xfef8d8,0xff5155,0x60f2fa][i%4]))
 flakes.frustumCulled=false;scene.add(flakes)
 const still=matchMedia('(prefers-reduced-motion:reduce)')
 let vehicle,actor,rig
 function stop(parent){
  if(actor){rig.reset();actor.removeFromParent();actor=null}
  if(vehicle){parent.add(vehicle.root);vehicle=null}
 }
 function render(renderer,rect,height,car,driver,elapsed,win){
  const t=still.matches?.24:elapsed
  if(car!==vehicle){vehicle=car;scene.add(car.root)}
  if(actor!==driver&&driver){
   actor=driver;scene.add(driver)
   driver.scale.setScalar(1);driver.rotation.set(0,0,0);driver.position.set(0,0,0)
   if(!poses.has(driver))poses.set(driver,choreograph(driver))
   rig=poses.get(driver)
  }
  if(actor){actor.visible=true;rig.dance(win?t:.22)}
  car.root.visible=true;car.root.scale.setScalar(.674)
  car.root.position.set(actor?.61:0,.015,.51)
  car.root.rotation.set(0,Math.PI-.99+.13*Math.sin(1.43*t),0)
  car.animate({s:0,v:0,turn:-.32,lift:0,air:0,turbo:0},t)
  flakes.visible=win
  if(win)for(let i=0;i<flakes.count;i++){
   o.position.set((i*1.618%1-.5)*5+.12*Math.cos(i+t*3),2.8-((t*(.81+i%6*.09)+i*1.435)%3.5),i%4-1.6)
   o.rotation.set(t*5+i,i*3+t*4,i+t*1.8);o.updateMatrix();flakes.setMatrixAt(i,o.matrix)
  }
  flakes.instanceMatrix.needsUpdate=true
  const {width:w,height:h,left:x,bottom}=rect,a=w/h
  const span=Math.max(2.94,4.68/a)
  cam.left=-span*a/2;cam.right=-cam.left;cam.top=span/2;cam.bottom=-cam.top;cam.updateProjectionMatrix()
  renderer.setClearColor(0x0b0921);renderer.clear()
  renderer.setViewport(x,height-bottom,w,h)
  renderer.render(scene,cam);renderer.setViewport(0,0,innerWidth,height)
 }
 return {render,stop}
}
