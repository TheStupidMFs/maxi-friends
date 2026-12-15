import * as T from '../three.js'
import {character} from '../plaza-scene.js?v=club1'

const $=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const v=(...a)=>new T.Vector3(...a),pos=b=>b.getWorldPosition(v()),rot=b=>b.getWorldQuaternion(new T.Quaternion())
const PI=Math.PI,clamp=x=>Math.min(1,Math.max(0,x))
// Build target poses against each original skeleton in its own bind axes.
// Both legs flex together. Offset the hip by the ankle displacement to plant the feet.
function rig(model){
 const poses=[],parts=[]
 const bone=n=>model.getObjectByName(n)
 function aim(a,b,dir){
  if(!a||!b)return
  const q=new T.Quaternion().setFromUnitVectors(pos(b).sub(pos(a)).normalize(),dir.normalize())
  a.quaternion.copy(rot(a.parent).invert().multiply(q).multiply(rot(a)))
 }
 for(const sign of [1,-1]){
  const part=n=>bone((sign>0?'Left':'Right')+n)
  const arm=part('Arm'),fore=part('ForeArm'),hand=part('Hand')
  aim(arm,fore,v(.31*sign,-1,-.11));aim(fore,hand,v(.08*sign,-1,.22))
  parts.push({arm,fore,hand,sign,thigh:part('UpLeg'),shin:part('Leg'),foot:part('Foot')})
 }
 const joints=parts.flatMap(({arm,fore,thigh,shin,foot})=>[arm,fore,thigh,shin,foot]).filter(Boolean)
 const ankle=parts[0].foot
 const ankleY=()=>ankle?model.worldToLocal(pos(ankle)).y*model.scale.y:0
 const height=ankleY()
 function save(){poses.push(joints.map(b=>b.quaternion.clone()))}
 function restore(){joints.forEach((b,i)=>b.quaternion.copy(poses[0][i]))}
 save()
 for(const move of [0,1,2,3,4]){
  restore()
  for(const {arm,fore,hand,sign:s,thigh,shin,foot} of parts){
   if(move===0){
    aim(arm,fore,v(s,.5,.11));aim(fore,hand,v(s*.4,1,.1))
    aim(thigh,shin,v(s*.23,-1,.41));aim(shin,foot,v(0,-1,-.83))
   }else if(move===1||move===4){
    const d=move===1?1:.37
    const q=foot&&rot(foot)
    aim(arm,fore,v(s*.5,-.45,d));aim(fore,hand,v(-s*.34,.13,1))
    aim(thigh,shin,v(s*.3,-.62,d));aim(shin,foot,v(0,-.83,-d*.82))
    if(q)foot.quaternion.copy(rot(foot.parent).invert().multiply(q))
   }else if(move===2&&s<0){
    aim(arm,fore,v(s,.06,.12));aim(fore,hand,v(s*.07,1,.18))
   }else if(move===3){
    aim(arm,fore,v(s,-.04,0));aim(fore,hand,v(s,.09,.16))
   }
  }
  save()
 }
 restore()
 const elbow=parts[1].fore
 return (move,k,wave)=>{
  joints.forEach((b,i)=>b.quaternion.slerpQuaternions(poses[0][i],poses[move+1][i],k))
  if(move===2&&elbow){
   const delta=new T.Quaternion().setFromAxisAngle(v(0,0,1),wave*k*.51)
   elbow.quaternion.copy(rot(elbow.parent).invert().multiply(delta).multiply(rot(elbow)))
  }
  return height-ankleY()
 }
}
export function makeStage(failed){
 const canvas=$('stage'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,0,.01,14)
 cam.position.z=6
 scene.add(new T.HemisphereLight(0xffefd9,0xe1ad93,1.21))
 for(const [c,l,x,y,z] of [[0xfff2ce,2.03,-3,5,6],[0xff563f,3.7,5,3,-4],[0x42ffee,2.6,-5,2,-3],[0xffbb61,1.1,0,5,-1]]){
  const light=new T.DirectionalLight(c,l);light.position.set(x,y,z);scene.add(light)
 }
 const shade=document.createElement('canvas')
 shade.width=shade.height=96
 const ctx=shade.getContext('2d'),grad=ctx.createRadialGradient(48,48,0,48,48,48)
 grad.addColorStop(0,'#090313ef');grad.addColorStop(.4,'#100411a6');grad.addColorStop(1,'#0000')
 ctx.fillStyle=grad;ctx.fillRect(0,0,96,96)
 const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false})
 const ellipse=new T.PlaneGeometry(2.2,.38)
 const mirror=new T.WebGLRenderTarget(200,100),layer=new T.Scene(),eye=new T.Camera()
 const blur=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,uniforms:{tex:{value:mirror.texture}},
  vertexShader:'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 uv0;uniform sampler2D tex;
   void main(){
    float n=fract(sin(dot(floor(gl_FragCoord.xy*vec2(.135,1.)),vec2(19.5,31.7)))*43758.54);
    vec2 p=uv0+vec2(.006*(n-.5),0.);
    vec4 col=(texture2D(tex,p)+texture2D(tex,p+vec2(0.,.006))+texture2D(tex,p-vec2(0.,.006)))/3.;
    gl_FragColor=vec4(col.rgb,col.a*smoothstep(.06,.34,p.y)*(.2+n*.16));
    #include <colorspace_fragment>
   }`})
 layer.add(new T.Mesh(new T.PlaneGeometry(2,2),blur))
 renderer.autoClear=false
 const actors=new Map()
 let ratio,tall,w,h,paint=0,ref=0,mirrorDirty=true,entries=[],quality=Math.min(devicePixelRatio,1.6),slow=0
 function layout(){
  tall=matchMedia('(max-aspect-ratio:4/5)').matches
  w=canvas.clientWidth;h=canvas.clientHeight
  ratio=w/h
  renderer.setPixelRatio(Math.min(quality,Math.sqrt(2300000/(w*h))))
  renderer.setSize(w,h,false)
  mirror.setSize(Math.round(w*.36),Math.round(h*.36))
  cam.left=-ratio/2;cam.right=ratio/2;cam.updateProjectionMatrix()
  mirrorDirty=true
 }
 const observer=new ResizeObserver(layout)
 observer.observe(canvas)
 layout()
 function drop(a){
  a.group.removeFromParent();a.shadow.removeFromParent()
  a.model?.traverse(o=>o.skeleton?.dispose())
  a.tag.remove();actors.delete(a.slot);mirrorDirty=true
 }
 function build(entry){
  const {slot,avatar}=entry
  const a={slot,avatar,group:new T.Group(),shadow:new T.Mesh(ellipse,shadow),tag:document.createElement('span'),start:0}
  a.shadow.visible=false;a.tag.hidden=true
  actors.set(slot,a);scene.add(a.group,a.shadow);$('names').append(a.tag)
  character(avatar).then(c=>{
   if(actors.get(slot)!==a)return
   c.update(false,0,0)
   c.model.traverse(o=>{
    if(o.material?.isMeshStandardMaterial){
     o.material.metalness=.02;o.material.roughness=.78;o.material.emissiveIntensity=.115
    }
   })
   a.pose=rig(c.model);a.model=c.model;a.group.add(c.model)
   a.base=c.model.position.y;mirrorDirty=true
  }).catch(()=>{if(actors.get(slot)===a)failed()})
  return a
 }
 function show(list){
  entries=list
  for(const a of actors.values())if(!list.some(e=>e.slot===a.slot&&e.avatar===a.avatar))drop(a)
  for(const e of list){
   const a=actors.get(e.slot)||build(e)
   a.tag.textContent=e.label||'';a.tag.className=e.style||''
   if(e.action&&a.action!==e.action){
    a.action=e.action;a.start=performance.now();a.move=e.move;a.sequence=e.sequence
   }
  }
  mirrorDirty=true
 }
 function frame(now){
  requestAnimationFrame(frame)
  if(document.hidden||now-paint<24)return
  if(now-paint>62&&quality>.87&&++slow>45){quality*=.83;slow=0;layout()}
  paint=now
  const time=now*.001
  let motion=false
  for(let i=0;i<entries.length;i++){
   const e=entries[i],a=actors.get(e.slot)
   if(!a.model)continue
   const side=i%2?-1:1,n=Math.ceil(i/2),front=i===0
   const height=tall?(front?.266:.172):(front?.29:n===1?.233:.194)
   const foot=tall?(front?.694:.614):(front?.772:n===1?.715:.665)
   const x=front?.5:.5+side*(tall?.323:n===1?.193:.345)
   const scale=height/2.15
   a.tag.hidden=!e.label
   a.tag.style.left=x*100+'%';a.tag.style.top=(foot+.005)*100+'%'
   const sequence=a.sequence?.length>1?a.sequence:null
   const progress=(now-a.start)/(sequence?1360/sequence.length:930)
   const t=sequence?progress%1:progress
   const move=(sequence?sequence[Math.floor(progress)]:a.move)??-1,live=t>=0&&t<1&&move>=0
   motion=motion||live
   const amount=live?Math.min(1,Math.sin(t*PI)*1.7):0
   const spin=move===3&&live?2*PI*t*t*(3-2*t):0
   const jump=move===0&&live?Math.max(0,(t-.1)*(.88-t)*3.65):0
   const swell=reduced?0:Math.sin(time*2.6+i)*.012
   const y=a.pose(move,amount,Math.sin(t*PI*5))
   a.model.position.y=a.base+swell+(move===0?jump:y)
   a.model.rotation.y=(front?-.055:-side*.45)+spin+(reduced?0:Math.sin(time*1.3+i)*.062)
   a.model.rotation.z=move===4?-.18*amount:0
   a.group.position.set((x-.5)*ratio,1-foot,front?1:0)
   a.group.scale.setScalar(scale)
   a.shadow.visible=true
   a.shadow.scale.setScalar(scale*(1-jump*.35))
   a.shadow.position.copy(a.group.position);a.shadow.position.z-=.15
  }
  if(mirrorDirty||now-ref>(motion?45:150)){
   for(const a of actors.values()){a.group.scale.y*=-1;a.shadow.visible=false}
   renderer.setRenderTarget(mirror);renderer.clear();renderer.render(scene,cam)
   for(const a of actors.values()){a.group.scale.y*=-1;a.shadow.visible=!!a.model}
   renderer.setRenderTarget(null);ref=now;mirrorDirty=false
  }
  renderer.clear();renderer.render(layer,eye);renderer.clearDepth();renderer.render(scene,cam)
 }
 requestAnimationFrame(frame)
 return show
}
