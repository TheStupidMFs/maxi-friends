import * as T from '../three.js'
import {character,wardrobe} from '../plaza-scene.js?v=club1'

const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const small=matchMedia('(pointer:coarse)').matches,reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
// A fixed perspective shared by the two sets. Camera shifts use an off-axis
// frustum so the GLBs stay registered to the same tile on portrait screens.
const axis=.089,eye=2.16,f=1.44,vanish=.426
const depth=z=>14.4-.94*z
// The source rigs have different bind axes. Solve the resting arm direction
// in model space so hands fall naturally alongside each outfit.
function relax(model){
 const q=o=>o.getWorldQuaternion(new T.Quaternion())
 const pos=o=>o.getWorldPosition(new T.Vector3())
 function aim(bone,next,dir){
  if(!bone||!next)return
  const from=pos(next).sub(pos(bone)).normalize()
  const delta=new T.Quaternion().setFromUnitVectors(from,dir.normalize().applyQuaternion(q(model)))
  bone.quaternion.copy(q(bone.parent).invert().multiply(delta).multiply(q(bone)))
 }
 for(const side of ['Left','Right']){
  const [upper,elbow,hand]=['Arm','ForeArm','Hand'].map(n=>model.getObjectByName(side+n))
  const d=side==='Left'?1:-1
  aim(upper,elbow,new T.Vector3(.31*d,-1,-.14))
  aim(elbow,hand,new T.Vector3(.07*d,-1,.28))
 }
}
export function createFloor({me,roof,move,person,visit,notice}){
 const canvas=$('stage'),actors=new Map(),keys=new Set()
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),group=new T.Group()
 scene.add(group,new T.HemisphereLight(0xffedff,0xf5a191,1.08))
 for(const [c,i,x,y,z] of [[0xffeed3,1.72,-4,6,5],[0xff8665,3.7,3,3,-5],[0x80cbff,1.9,-6,2,-3]]){
  const light=new T.DirectionalLight(c,i);light.position.set(x,y,z);scene.add(light)
 }
 camera.position.set(0,eye,0)
 const ground=new T.Group()
 scene.add(ground)
 const map=document.createElement('canvas')
 map.width=map.height=128
 const ctx=map.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [key,alpha] of [[0,.93],[.3,.78],[.6,.35],[1,0]])g.addColorStop(key,'rgba(10,0,16,'+alpha+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 const tex=new T.CanvasTexture(map),shadow=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false})
 const footprint=new T.PlaneGeometry(1.95,1.14).rotateX(-Math.PI/2)
 const ring=new T.Mesh(new T.RingGeometry(.39,.43,48).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffe05c,transparent:true,opacity:.9}))
 ground.add(ring)
 // A low resolution mirror pass, softly scattered across the polished tile.
 const mirror=new T.WebGLRenderTarget(256,128),composite=new T.Scene(),quadCam=new T.Camera()
 const mat=new T.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,uniforms:{image:{value:mirror.texture}},
  vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 v; uniform sampler2D image;
   void main(){
    float grain=fract(sin(dot(floor(gl_FragCoord.xy*vec2(.19,1.)),vec2(12.989,78.23)))*43758.5453);
    vec2 uv=v+vec2((grain-.5)*.006,0.);
    vec4 c=texture2D(image,uv)*.5;
    c+=.25*texture2D(image,uv+vec2(0.,.007))+.25*texture2D(image,uv-vec2(0.,.007));
    gl_FragColor=vec4(c.rgb*vec3(1.,.82,.78),c.a*(.27+.13*grain)*smoothstep(.02,.29,v.y));
    #include <colorspace_fragment>
   }`
 })
 composite.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 renderer.autoClear=false
 let w,h,u,y0,pan=0,last=0,mirrorAt=-1,dirty=true,moving=false,held,ratio=Math.min(devicePixelRatio,small?1.55:1.8)
 const px=(x)=>w/2+(x*axis-pan)*u
 const py=(z,head=0)=>y0+(vanish+f*(eye-head)/depth(z))*u
 function resize(){
  w=canvas.clientWidth;h=canvas.clientHeight
  const aspect=w/h
  u=Math.max(w/2.5,Math.min(h,aspect>1.42?w/2.42:w/.62))
  y0=(h-u)*.47
  $('set').style.cssText='width:'+u*2.5+'px;height:'+u+'px;top:'+y0+'px;'+(u<h-2?'mask-image:linear-gradient(transparent,#000 10%,#000 85%,transparent)':'')
  renderer.setPixelRatio(Math.min(ratio,Math.sqrt(2700000/(w*h))))
  renderer.setSize(w,h,false);mirror.setSize(Math.ceil(w*.44),Math.ceil(h*.44))
  dirty=true
 }
 resize()
 addEventListener('resize',resize)
 function remove(p){
  const a=actors.get(p)
  if(!a)return
  a.tag.remove();a.group.removeFromParent();a.shade.removeFromParent()
  a.c?.model.traverse(o=>o.skeleton?.dispose())
  a.wear?.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  actors.delete(p);dirty=true
 }
 function add(p){
  const current=actors.get(p)
  if(current&&current.skin===p.avatar){
   if(current.c)wardrobe(current,p.outfit)
   current.label.textContent=p===me?'You':p.name
   return
  }
  remove(p)
  const tag=document.createElement('button'),label=document.createElement('span')
  label.textContent=p===me?'You':p.name;tag.append(label);tag.onclick=()=>person(p)
  $('tags').append(tag)
  const a={tag,label,group:new T.Group(),skin:p.avatar,shade:new T.Mesh(footprint,shadow)}
  a.group.scale.setScalar(1.11)
  group.add(a.group);ground.add(a.shade);actors.set(p,a)
  a.shade.visible=false
  character(p.avatar).then(c=>{
   if(actors.get(p)!==a)return
   c.model.traverse(o=>{
    if(o.isMesh&&o.material.isMeshStandardMaterial){
     o.material.metalness=.03;o.material.roughness=.79
     o.material.emissiveIntensity=.12
    }
   })
   a.c=c;a.group.add(c.model);wardrobe(a,p.outfit)
   dirty=true
   if(p===me){
    $('tip').textContent=small?'Tap to walk  ·  Hold either side to explore':'Click to walk   /   WASD or arrow keys'
    setTimeout(()=>$('tip').hidden=true,5100)
   }
  }).catch(()=>{
   if(actors.get(p)!==a)return
   if(p===me){$('tip').hidden=true;notice('Character unavailable. Choose another character or reload.')}
   a.skin=-1
  })
 }
 function bubble(p,text){
  const a=actors.get(p)
  if(!a)return
  a.tag.querySelector('p')?.remove()
  if(!text)return
  const msg=document.createElement('p');msg.textContent=text
  a.tag.append(msg);setTimeout(()=>msg.remove(),4600)
 }
 const spots=roof?[['Lounge',0,.335,'lounge'],['MAXI FM',10.5,.33,'fm'],['Markets',-10,.39,'market']]:
  [['Arcade',-11.1,.49,'arcade'],['Rooftop',0,.328,'roof'],['Garage',11,.49,'garage']]
 const targets=spots.map(([name,x,y,key])=>{
  const b=document.createElement('button')
  b.innerHTML='<span>'+name+'</span>';b.onclick=()=>visit(key)
  $('targets').append(b)
  return {b,x,y}
 })
 function point(x,y){
  const d=f*eye/Math.max(.05,(y-y0)/u-vanish)
  move(clamp(((x-w/2)/u+pan)/axis,-11.5,11.5),clamp((14.4-d)/.94,-3,6))
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||held)return
  const {clientX:x,clientY:y}=e
  const hit=[...actors.keys()].sort((a,b)=>b.z-a.z).find(p=>Math.abs(x-px(p.x))<u*.52*f/depth(p.z)&&y>=py(p.z,2.38)&&y<=py(p.z))
  if(hit)return person(hit)
  const sx=((x-w/2)/u+pan)
  if(y<y0+.568*u){
   if(Math.abs(sx)<.174)return visit(roof?'lounge':'roof')
   if(sx<-.835)return visit(roof?'market':sx<-.9?'arcade':'fm')
   if(sx>.85)return visit(roof?'fm':'garage')
   return
  }
  held={id:e.pointerId,x,y};canvas.setPointerCapture(e.pointerId)
  point(x,y)
 }
 canvas.onpointermove=e=>{if(held?.id===e.pointerId){held.x=e.clientX;held.y=e.clientY}}
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===held?.id)held=null}
 const keyMap={w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],arrowup:[0,-1],arrowleft:[-1,0],arrowdown:[0,1],arrowright:[1,0]}
 addEventListener('keydown',e=>{
  const k=e.key.toLowerCase()
  if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||!Object.hasOwn(keyMap,k))return
  keys.add(k);e.preventDefault()
 })
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
 addEventListener('blur',()=>{keys.clear();held=null})
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();notice('Graphics interrupted. Reconnecting…')})
 canvas.addEventListener('webglcontextrestored',()=>{resize();notice('Graphics restored.')})
 let low=0
 function frame(t){
  requestAnimationFrame(frame)
  if(document.hidden||t-last<(moving||held||keys.size?15:40))return
  const dt=Math.min(.12,(t-last)/1000);last=t
  if(document.querySelector('dialog[open]')){keys.clear();held=null}
  if(held)point(held.x,held.y)
  if(keys.size){
   let x=0,z=0
   for(const k of keys){x+=keyMap[k][0];z+=keyMap[k][1]}
   move(clamp(me.x+x*.96,-11.5,11.5),clamp(me.z+z*.96,-3,6))
  }
  moving=false
  for(const [p,a] of actors){
   const dx=p.tx-p.x,dz=p.tz-p.z,d=Math.hypot(dx,dz),walk=d>.012
   if(walk){
    const f=Math.min(1,dt*6/d)
    p.x+=dx*f;p.z+=dz*f;moving=true
   }
   if(a.c){
    const r=a.c.model.rotation
    const to=walk?Math.atan2(dx,dz):-.09
    r.y+=Math.atan2(Math.sin(to-r.y),Math.cos(to-r.y))*(1-Math.exp(-13*dt))
    a.c.update(walk,dt,reduce?0:t/1000+p.id)
    if(!walk&&a.wasWalking!==false)relax(a.c.model)
    a.wasWalking=walk
    a.sync?.()
   }
  }
  const maxPan=Math.max(0,1.25-w/u*.5)
  const target=clamp(me.x*axis,-maxPan,maxPan)
  pan+=(target-pan)*(1-Math.exp(-9*dt))
  $('set').style.transform='translate3d('+(w/2-(1.25+pan)*u)+'px,0,0)'
  const focal=f*u
  camera.fov=2*Math.atan(h*.5/focal)*180/Math.PI
  camera.setViewOffset(w,h,pan*u,h/2-(y0+vanish*u),w,h)
  function position(el,x,y){
   el.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)'
  }
  for(const {b,x,y} of targets){
   const tx=px(x),edge=49
   const pinned=tx<edge||tx>w-edge
   const cx=clamp(tx,edge,w-edge)
   const blocked=[...actors.keys()].some(p=>Math.abs(px(p.x)-cx)<u*.09+49)
   b.hidden=x===0&&Math.abs(tx-w/2)>w/2-135
   position(b,cx,y0+u*(x!==0&&(pinned||blocked)?.288:y))
  }
  let visible=0
  for(const [p,a] of actors){
   const x=px(p.x),z=depth(p.z),on=x>-u*.11&&x<w+u*.11
   a.group.visible=on;a.shade.visible=on&&!!a.c
   a.tag.hidden=x<0||x>w||p===me&&!a.tag.querySelector('p')
   if(!on)continue
   visible++
   if(!a.tag.hidden)position(a.tag,clamp(x,48,w-48),py(p.z,2.43)-16)
   a.group.position.set(p.x*axis*z/f,0,-z)
   a.shade.position.copy(a.group.position)
  }
  ring.visible=Math.hypot(me.tx-me.x,me.tz-me.z)>.36
  ring.position.set(me.tx*axis*depth(me.tz)/f,.02,-depth(me.tz))
  if(dirty||t-mirrorAt>(visible>6?130:moving?40:120)){
   mirrorAt=t;dirty=false
   group.scale.y=-1;ground.visible=false
   renderer.setRenderTarget(mirror);renderer.clear();renderer.render(scene,camera)
   group.scale.y=1;ground.visible=true
   renderer.setRenderTarget(null)
  }
  renderer.clear();renderer.render(composite,quadCam);renderer.clearDepth();renderer.render(scene,camera)
  if(moving&&dt>.05&&ratio>.85&&++low>25){low=0;ratio*=.82;resize()}
 }
 add(me);requestAnimationFrame(frame)
 return {add,remove,bubble,talk:p=>{const a=actors.get(p);if(a){a.label.classList.add('talking');clearTimeout(a.until);a.until=setTimeout(()=>a.label.classList.remove('talking'),230)}}}
}
