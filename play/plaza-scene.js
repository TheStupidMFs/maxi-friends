import {figure} from './figure.js?v=studio1'
import * as T from './three.js'
import {GLTFLoader} from './three.js'
const pi=Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const ink=0x16132f,purple=0x383371,cream=0xffeecd,yellow=0xffd539,blue=0x54dafa,pink=0xff58a2
const loader=new GLTFLoader(),models=new Map()
async function character(index){
 if(window.cast[index].key){
  const rig=await figure(window.cast[index],2.15)
  return {model:rig.model,update(run,dt){rig.update(run,dt)}}
 }
 if(!models.has(index))models.set(index,loader.loadAsync(window.cast[index].url).catch(e=>{models.delete(index);throw e}))
 const {scene:original,animations}=await models.get(index)
 // Duplicate the armature for independent animation, sharing mesh data and textures.
 const model=original.clone(),source=[],copies=[]
 original.traverse(o=>source.push(o));model.traverse(o=>copies.push(o))
 copies.forEach((o,i)=>{
  if(o.isMesh)o.frustumCulled=false
  if(!o.isSkinnedMesh)return
  const src=source[i],s=src.skeleton.clone()
  s.bones=src.skeleton.bones.map(b=>copies[source.indexOf(b)])
  o.bind(s,src.bindMatrix)
 })
 model.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(model,true)
 model.scale.multiplyScalar(2.15/(bounds.max.y-bounds.min.y))
 const mixer=new T.AnimationMixer(model)
 const actions=['Walking','Running'].map(n=>mixer.clipAction(animations.find(a=>a.name===n)))
 let last=-1
 return {model,update(run,dt,clock){
  const n=run?1:0
  if(n!==last){
   mixer.stopAllAction();actions[n].play()
   if(!run)mixer.setTime(.08*actions[n].getClip().duration)
   model.position.y=.025+window.cast[index].ground[run?'Running':'Walking']*model.scale.y
   last=n
  }
  if(run)mixer.update(dt)
  else model.position.y=.025+window.cast[index].ground.Walking*model.scale.y+.013*Math.sin(clock*3)
 }}
}
// Fit the pieces in avatar-local metres. Track animated bones without scaling the rig.
function wardrobe(a,items={}){
 const rig=a.c.model
 const previous=a.wear
 if(previous){
  previous.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  a.group.remove(previous)
 }
 const group=a.wear=new T.Group()
 a.group.add(group)
 const tracks=[]
 const part=(geo,c,x,y,z,parent=group,lit=false)=>{
  const obj=new T.Mesh(geo,lit?new T.MeshBasicMaterial({color:c}):new T.MeshLambertMaterial({color:c}))
  obj.position.set(x,y,z);parent.add(obj);return obj
 }
 const follow=(name,y)=>{
  const obj=new T.Group(),bone=rig.getObjectByName(name)
  group.add(obj)
  if(bone)tracks.push([obj,bone])
  else obj.position.y=y
  return obj
 }
 if(items.head==='halo'){
  part(new T.TorusGeometry(.39,.048,8,32),yellow,0,2.29,0,group,true).rotation.x=pi/2
 }else if(items.head==='crown'){
  part(new T.CylinderGeometry(.35,.31,.14,12),yellow,0,2.15,0)
  for(let i=0;i<6;i++)part(new T.ConeGeometry(.13,.22,5),yellow,.28*Math.sin(i*pi/3),2.31,.28*Math.cos(i*pi/3))
 }else if(items.head==='comet'){
  part(new T.SphereGeometry(.13,10,10),cream,.22,2.31,0,group,true)
  part(new T.ConeGeometry(.12,.52,8),0xff6536,-.09,2.38,0).rotation.z=1.35
 }
 if(items.feet)for(const side of ['Left','Right']){
  const shoe=follow(side+'Foot',.1)
  const c=items.feet==='lime'?0x95fa38:items.feet==='stripe'?yellow:0xed3022
  part(new T.BoxGeometry(.25,.18,.43),c,0,.005,.07,shoe)
  part(new T.BoxGeometry(.26,.05,.44),cream,0,-.07,.07,shoe)
  if(items.feet==='stripe')for(const z of [.08,.17])part(new T.BoxGeometry(.26,.12,.04),ink,0,.037,z,shoe)
 }
 if(items.neck){
  const collar=follow('neck',1.37)
  part(new T.CylinderGeometry(.36,.34,.19,16),0xf3372c,0,.05,0,collar)
  part(new T.BoxGeometry(.16,.49,.11),0xee3021,.12,-.17,.32,collar)
  part(new T.BoxGeometry(.17,.07,.12),cream,.12,-.32,.32,collar)
 }
 a.sync=()=>{
  group.rotation.y=rig.rotation.y
  if(tracks.length){
   rig.updateWorldMatrix(true,true)
   for(const [obj,bone] of tracks){bone.getWorldPosition(obj.position);group.worldToLocal(obj.position)}
  }
 }
}
function texture(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h
 paint(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
 return t
}
const pacific=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',hourCycle:'h23'})
function period(){
 const hour=Number(pacific.format(new Date()))
 return hour<6||hour>=21?'night':hour<9?'dawn':hour<17?'day':'sunset'
}
function sky(phase){
 return texture(2048,1024,(g,w,h)=>{
  let seed=7153
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const grad=g.createLinearGradient(0,0,0,310)
  const colors={day:['#2865c5','#4c9fec','#6ecfff','#ffdcc9','#fff7d6'],night:['#090d30','#121742','#282161','#582675','#912c65'],dawn:['#55439b','#aa78cc','#ffa184','#ffca93','#fff1bd'],sunset:['#291454','#923475','#ee617f','#ff9b64','#ffdf94']}
  colors[phase].forEach((c,i)=>grad.addColorStop(i/4,c))
  g.fillStyle=grad;g.fillRect(0,0,w,h)
  for(let i=0;i<(phase==='night'?360:35);i++){g.fillStyle='#ffffff90';g.fillRect(rnd()*w,rnd()*270,2,2)}
  for(let i=0;i<40;i++){
   const x=rnd()*w,y=rnd()*270
   g.fillStyle='#ffb79839';g.beginPath();g.ellipse(x,y,40+rnd()*210,1+rnd()*6,-.04,0,2*pi);g.fill()
  }
  const s=g.createLinearGradient(0,20,0,230);s.addColorStop(0,'#fff8af');s.addColorStop(1,'#ff8c51')
  g.fillStyle=s;g.beginPath();if(phase==="night")g.fillStyle="#eeeaff";g.arc(627,126,phase==="night"?47:90,0,pi*2);g.fill()
  for(let l=0;l<3;l++){
   for(let x=-20;x<w;){
    const bw=24+rnd()*89,y=178+l*62-rnd()*122
    g.fillStyle=['#90437a','#4b306a','#281f4c'][l]
    g.fillRect(x,y,bw,h-y);g.fillRect(x+6,y-13,bw*.57,15)
    if(rnd()<.35){g.fillRect(x+12,y-68,3,65);g.fillStyle='#ffe279';g.fillRect(x+11,y-70,5,5)}
    for(let i=6;i<bw-6;i+=11)for(let j=y+8;j<510;j+=14){
     if(rnd()>.55){g.fillStyle=rnd()>.5?'#ffbc7588':'#f991bb77';g.fillRect(x+i,j,6,7)}
    }
    x+=bw+3+rnd()*20
   }
  }
 })
}
function tileArt(){
 return texture(2048,1024,(g,w,h)=>{
  g.fillStyle='#302948';g.fillRect(0,0,w,h)
  for(let i=0;i<32;i++)for(let j=0;j<16;j++){
   const x=i*64,y=j*64
   g.fillStyle=['#5c5279','#65577e','#62567b','#5c547d'][(i*7+j*3+i*j)%4]
   g.fillRect(x+1,y+1,62,62);g.fillStyle='#ffffff1a';g.fillRect(x+2,y+2,61,2)
  }
  g.fillStyle='#1c1a39';g.fillRect(0,72,w,82);g.fillRect(0,870,w,62)
  for(const y of [90,135,890,910]){g.fillStyle='#efad78';g.fillRect(0,y,w,3)}
  for(let i=0;i<40;i++){g.fillStyle='#b7a8d0';g.fillRect(i*52,110,22,4)}
  g.save();g.translate(w/2,h/2+64)
  for(const [r,c] of [[252,'#30294f'],[246,'#e4cc9e'],[240,'#342957'],[221,'#9385b8'],[219,'#41366c'],[186,'#100e32'],[180,'#f9bb37']]){
   g.fillStyle=c;g.beginPath();g.arc(0,0,r,0,2*pi);g.fill()
  }
  for(let n=0;n<48;n++){g.rotate(pi/24);g.fillStyle=n%3?'#9e90c1':'#fff0c9';g.fillRect(-3,193,6,16)}
  g.rotate(-.13);g.transform(1,0,-.18,1,0,0)
  g.fillStyle='#26183d';g.font='1000 110px Arial';g.textAlign='center';g.fillText('MAXI',0,28);g.font='bold 24px monospace';g.fillText('★   P L A Z A   ★',0,76)
  g.restore()
  for(const [x,c] of [[470,'#5adaff'],[1578,'#ffda52']]){
   const glow=g.createRadialGradient(x,150,0,x,150,410)
   glow.addColorStop(0,c+'77');glow.addColorStop(1,c+'00');g.fillStyle=glow;g.fillRect(x-410,0,820,580)
   g.fillStyle=c
   for(let j=0;j<3;j++){g.beginPath();g.moveTo(x-32,320+j*25);g.lineTo(x,301+j*25);g.lineTo(x+32,320+j*25);g.lineWidth=8;g.strokeStyle=c;g.stroke()}
  }
 })
}
export function createPlaza(root,screen,labels,onPerson,onWalk,onPlace,room,reuse){
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,120)
 const renderer=reuse||new T.WebGLRenderer({antialias:true,alpha:false})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.55))
 root.prepend(renderer.domElement)
 const canvas=renderer.domElement
 let phase=period(),nextSky=0;scene.background=sky(phase)
 const hemi=new T.HemisphereLight(0xfff9ff,0xc4afff,2.05)
 scene.add(hemi)
 const light=new T.DirectionalLight(0xffe0bd,2.1);light.position.set(-6,8,6);scene.add(light)
 const rim=new T.DirectionalLight(0xf99aff,2.4);rim.position.set(4,3,-4);scene.add(rim)
 const boxGeo=new T.BoxGeometry(),ballGeo=new T.SphereGeometry(1,10,8),poleGeo=new T.CylinderGeometry(1,1,1,10)
 const solids=new Map()
 function solid(geo,x,y,z,w,h,d,c,rot=0,lit=false){
  const key=geo.uuid+lit
  if(!solids.has(key))solids.set(key,{geo,lit,items:[]})
  const o=new T.Object3D();o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=rot;o.updateMatrix()
  solids.get(key).items.push([o.matrix,c])
 }
 const box=(x,y,z,w,h,d,c,r=0,lit=false)=>solid(boxGeo,x,y,z,w,h,d,c,r,lit)
 const glow=(x,y,z,w,h,d,c)=>box(x,y,z,w,h,d,c,0,true)
 const orb=(x,y,z,r,c)=>solid(ballGeo,x,y,z,r,r,r,c,0,true)
 function plane(map,w,h,x,y,z,rotation=0){
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true}))
  m.position.set(x,y,z);m.rotation.x=rotation;scene.add(m);return m
 }
 function sign(text,x,y,z,w,h,fg,bg,italic=false){
  const t=texture(1024,196,(g,W,H)=>{
   g.fillStyle=bg;g.fillRect(0,0,W,H);g.textAlign='center';g.textBaseline='middle'
   g.font=(italic?'italic ':'')+'1000 162px Arial';g.fillStyle=fg
   g.fillText(text,W/2,H*.54,W-72)
  })
  plane(t,w,h,x,y,z)
 }
 if(!room){
 plane(tileArt(),32,16,0,0,1.2,-pi/2)
 box(0,-.2,7,90,.35,29,ink)
 // Front rail and illuminated avenue, visible below the benches.
 for(const z of [9.28,9.62,9.82]){
  glow(0,.025,z,52,.035,.065,z===9.28?pink:purple)
 }
 for(let j=-20;j<=20;j++){
  box(j*1.45,.022,11.65,.74,.028,.09,0x81759d)
  for(const z of [9.49,13.7])glow(j*1.45,.02,z,.41,.04,.055,0xc38166)
 }
 for(const side of [-1,1]){
  for(const x of [13.65,15.47,17.29,19.11]){
   const sx=x*side
   box(sx,2,-6,1.79,4.5,2.1,0x352150)
   for(let i=0;i<6;i++)glow(sx,i*.62+.45,-4.89,1.2,.27,.06,[0x7b4890,0x523271,0xda916e,0x393b7a][(i+Math.floor(x))%4])
  }
 }
 // Stepped façades with backlit glass, cornices and entrance canopies.
 for(const side of [-1,1]){
  const x=side*8.65,club=side===1,accent=club?yellow:blue,wall=club?0x943957:0x34438a
  box(x,2.25,-6.3,7.75,4.5,2.4,wall)
  box(x,4.56,-6.3,7.88,.24,2.6,ink)
  box(x,4.98,-5.8,6.8,.72,1.2,wall)
  glow(x,4.43,-5,7.7,.085,.14,accent)
  for(const k of [-1,1])for(let j=0;j<3;j++)glow(x+k*2.9,4.76+j*.21,-5.12,.59,.065,.12,accent)
  for(const dir of [-1,1]){
   const xx=x+dir*2.33
   box(xx,1.64,-5,2.45,2.8,.25,ink)
   for(let i=-1;i<=1;i++){
    box(xx+i*.73,1.57,-4.84,.63,2.22,.07,club?0x5b255c:0x144579)
    glow(xx+i*.73,2.34,-4.8,.55,.16,.05,accent)
    for(let j=0;j<4;j++)glow(xx+i*.73,.68+j*.24,-4.8,.49,.14,.045,club?[0xff956b,0xe45377][(j+i+1)%2]:[0x6f78eb,0x549ada][(j+i+1)%2])
   }
   for(const dx of [1.1,3.45]){
    box(x+dir*dx,1.52,-4.78,.3,3,.46,wall)
    glow(x+dir*dx,1.57,-4.52,.062,2.76,.03,accent)
   }
  }
  box(x,1.56,-4.98,2.1,3.1,.3,ink)
  for(let i=0;i<5;i++){
   const width=2.09-i*.32
   for(const d of [-1,1])glow(x+d*width/2,width*.58,-4.77,.059,width*1.16,.12,accent)
   glow(x,width*1.16,-4.77,width,.06,.1,accent)
  }
  box(x,3,-4.65,7.9,.27,1.23,ink)
  glow(x,2.96,-4,7.86,.095,.06,accent)
  for(let i=-9;i<=9;i++)box(x+i*.4,3.16,-4.42,.395,.047,.73,i%2?wall:purple)
  for(let i=-3;i<=3;i++)glow(x+i*.97,2.84,-4.12,.45,.054,.18,cream)
  box(x,3.83,-4.78,6.7,1.28,.5,ink)
  sign(club?'LINK UP!':'EXCHANGE',x,3.85,-4.5,5.6,1.04,club?'#ffdb2d':'#8fefff','#15132f',true)
  for(const d of [-1,1])for(let k=0;k<4;k++)orb(x+d*3.1,3.39+.28*k,-4.46,.073,cream)
  sign(club?'★   G A M E S   ★':'W O R K    +    T E A M S',x,4.99,-5.15,4.85,.48,'#191331',club?'#ffcb2b':'#57ddff')
  box(x,.09,-4.3,4,.18,1.2,ink);glow(x,.08,-3.68,4,.075,.04,accent)
 }
 // Cinema screen and speaker stacks. Screen content is aligned to this frame.
 box(0,3.33,-5.55,9.86,6.66,1.3,ink)
 for(const y of [.24,.53,6.51])glow(0,y,-4.83,9.93,.087,.1,pink)
 for(const side of [-1,1]){
  const x=side*4.47
  box(x,3.35,-4.77,.91,5.55,.38,purple)
  for(let j=0;j<6;j++){
   const y=1.1+j*.9
   box(x,y,-4.54,.8,.84,.16,ink)
   for(const [r,c,z] of [[.34,0x7b549f,-4.44],[.29,ink,-4.41],[.12,0xfd82ba,-4.38]])solid(ballGeo,x,y,z,r,r,.048,c)
  }
  glow(side*4.96,3.35,-4.56,.065,6.4,.12,pink)
  glow(side*4.02,3.35,-4.46,.04,5.3,.12,cream)
 }
 for(let i=-21;i<=21;i++)orb(i*.221,6.2,-4.52,.066,i%3?cream:pink)
 box(0,6.92,-5.47,5.87,1.02,1.15,ink)
 sign('T H E   C L U B',0,6.91,-4.86,5.65,.83,'#ffecbd','#a72462',true)
 for(const d of [-1,1])for(let j=0;j<3;j++)glow(d*(3.73-.18*j),6.68+j*.22,-5,1.64-.35*j,.084,.13,pink)
 // Palm silhouettes, street fixtures and raised planters frame the walkable area.
 function palm(x,z,h){
  const dir=Math.sign(x)
  for(let i=0;i<13;i++)solid(poleGeo,x+dir*.45*i/13,(i+.5)*h/13,z,.145,h/12,.145,i%2?0x392039:0x582d4a,-dir*.45/h)
  for(let k=0;k<11;k++){
   const theta=k*2.4
   for(let j=0;j<6;j++){
    const t=(j+.5)/6,r=t*(1.8+.5*(k%3)),dx=Math.cos(theta)
    const a=1.6+(k%4)*.25
    const y=h+a*t-2.5*t*t
    box(x+dir*.45+r*dx,y,z+r*Math.sin(theta),.58,.12+.32*Math.sin(t*pi),.45,[0x142542,0x1b4862,0x176060][k%3],Math.atan2(a-5*t,(1.8+.5*(k%3))*dx))
   }
  }
 }
 for(const d of [-1,1]){
  for(const [x,z,h] of [[12.42,-3.5,6.3],[13.1,2,5.3],[5.62,-6.65,6.7],[11.76,7.1,4.7]]){
   box(d*x,.32,z,1.45,.65,1.45,ink);glow(d*x,.51,z,1.49,.08,1.49,0xe98eb5);palm(x*d,z,h)
  }
  for(const x of [5.1,8.95]){
   box(d*x,.42,7.45,3.35,.24,.76,ink)
   for(let j=0;j<4;j++)box(d*x,.58,7.17+.185*j,3.4,.1,.16,0xe99865)
   for(const i of [-1,1])box(d*x+i*1.32,.23,7.4,.18,.46,.75,ink)
  }
  for(const z of [5.45,-.75]){
   solid(poleGeo,12.24*d,1.88,z,.059,3.76,.059,ink)
   orb(d*12.24,3.84,z,.26,cream)
   glow(d*12.24,1.28,z,.08,2.28,.08,blue)
  }
  for(let i=0;i<6;i++)box(d*15,.61,6-i*2,1.95,1.22,1.92,purple)
  for(const x of [3.75,6.6,9.45])box(x*d,.16,-3.85,1.84,.25,.53,ink)
 }
 // The sidewalk recorder shares the website's daily attendance.
 box(4.6,.12,2,1.96,.24,1.05,ink)
 box(4.6,1.17,2,1.54,2.08,.76,blue)
 box(4.6,1.3,2.37,1.42,1.76,.12,ink)
 box(4.6,2.49,2,2.27,.65,.86,ink)
 sign('CLOCK IN',4.6,2.5,2.45,2.2,.55,'#14142a','#ffdf46',true)
 glow(4.6,1.73,2.45,1.12,.53,.04,0xd8fcf2)
 sign('M A X I',4.6,1.75,2.48,1,.38,'#142248','#d8fcf2')
 glow(4.6,1.12,2.46,.95,.1,.03,yellow)
 orb(4.6,.7,2.48,.13,0x80ffd9)
 // Apartment entrance and folding towel cart
 for(const x of [-5.65,-3.55])box(x,1.32,2,.18,2.64,.28,yellow)
 box(-4.6,1.4,2,2,2.8,.3,ink)
 for(const x of [-5.1,-4.1])box(x,1.2,2.18,.96,2.4,.1,0x595485)
 sign('HEIGHTS  ↑',-4.6,2.78,2.23,2.65,.65,'#151432','#63ffdf',true)
 for(let j=-3;j<=3;j++){
  box(-8.5+.42*j,2.45,3,.421,.18,1.36,j%2?cream:pink)
  box(-8.5+.42*j,2.29,3.66,.421,.32,.1,j%2?cream:pink)
 }
 for(const x of [-9.75,-7.25])box(x,1.23,2.8,.07,2.45,.07,ink)
 box(-8.5,.52,3.25,2.85,1,.85,ink)
 for(let j=0;j<4;j++)for(let i=0;i<=j;i++)box(-9.55+.62*j,1.05+i*.13,3.2,.56,.14,.64,[pink,yellow,blue,cream][i])
 sign('TOWELS',-8.5,.57,3.69,2.55,.59,'#fff9e9','#b22062')
 }else{
  // Keep the existing rig, lights and camera, replace the outdoor set.
  solids.clear()
  for(const obj of [...scene.children])if(obj.isMesh){scene.remove(obj);obj.material.map?.dispose();obj.material.dispose();obj.geometry.dispose()}
  const summit=room.city==='summit'
  const accent=summit?0xf2b44b:{rose:0xe85d71,jade:0x1dbda4,cobalt:0x4075ff,ink:0x776997}[room.theme]||blue
  const cozy=room.category==='Apartment',shop=room.key.startsWith('b')
  const wood=cozy?0xc48962:0x595678
  const wall=cozy?0x513254:0x242348
  box(0,-.28,1.2,26,.52,12.9,ink)
  for(let i=-12;i<=12;i++)box(i,-.06,1.2,.98,.1,12.82,i%2?wood:cozy?0xad765e:0x504e75)
  box(0,0,1.65,10,.035,6.6,accent);box(0,.021,1.65,9.78,.03,6.38,ink)
  for(const z of [-1.26,4.56])glow(0,.042,z,9.27,.012,.05,accent)
  box(0,3.55,-5.36,26,7.2,.58,wall)
  box(0,3.18,-4.92,8.5,5.56,.36,ink)
  for(const y of [.4,5.97,7.12])glow(0,y,-4.67,y===7.12?26:8.5,.06,.07,accent)
  sign(summit?'★   MAX PEAK   ★':room.name,0,6.55,-4.95,8.65,1.01,'#fff6d8','#171631',true)
  for(const side of [-1,1]){
   const x=8.45*side
   box(12.8*side,2.25,1,.4,4.6,12.6,wall)
   glow(12.8*side,4.59,1,.4,.09,12.6,accent)
   box(x,3.9,-4.94,7.4,5.1,.14,ink)
   if(summit){
    // Snow caps behind the lodge windows.
    for(let i=-2;i<=2;i++){
     const y=2.5+.37*Math.cos(i*3+side)
     box(x+i*1.27,y,-4.82,2.32,2.32,.06,0x839fb9,pi/4)
     box(x+i*1.27,y+.99,-4.75,.92,.92,.04,0xfff4dd,pi/4)
    }
   }else for(let i=-3;i<=3;i++){
    const h=1.3+((i+7)*17%5)*.57
    box(x+i,1.55+h/2,-4.79,.94,h,.1,i%2?0x314373:0x354b86)
    for(let j=0;j<h-.5;j+=.52)glow(x+i,1.85+j,-4.72,.57,.16,.04,(j+i)%2<1?0xffc18a:0x6facef)
   }
   for(const i of [-3.7,0,3.7])box(x+i,3.8,-4.63,.14,5.6,.12,wall)
   for(let i=-2;i<=2;i++){
    const u=x+i*1.42
    box(u,6.8,-3.8,.045,1,.045,ink);orb(u,6.26,-3.8,.14,cream)
   }
   sign(room.privateHQ?(side<0?'CAREER':'STORE'):room.wings?.[side<0?0:1]||(side<0?'PLACES':'PLAZA'),x,5.4,-4.54,4.7,.79,'#fff1cc','#18152e')
   if(cozy){
    box(x,.68,-3.85,5.2,1.35,.53,accent)
    for(let i=-1;i<=1;i++)box(x+i*1.55,.37,-3.25,1.5,.74,1.22,accent)
    for(const i of [-1,1])box(x+i*2.47,.48,-3.3,.44,.96,1.53,cream)
   }else{
    box(x,.49,-3.64,5.1,.98,1.23,wall);box(x,1,-3.64,5.4,.14,1.36,cream)
    glow(x,.77,-3,5.05,.05,.04,accent)
    for(let j=-1;j<=1;j++){
     box(x+j*1.64,1.58,-3.7,1.29,1,.12,ink)
     glow(x+j*1.64,1.6,-3.62,1.14,.81,.055,accent)
     for(let i=0;i<3;i++)glow(x+j*1.64-.15,1.8-i*.16,-3.58,.61-i*.12,.046,.04,cream)
    }
   }
   for(const z of [-2.89,5.58]){
    box(side*11.45,.4,z,.84,.8,.84,cream)
    for(let i=-2;i<=2;i++)box(side*11.45+i*.22,1.48,z,.24,2-Math.abs(i)*.32,.44,i%2?0x2c9378:0x84bf72,-i*.23)
   }
  }
  if(cozy){
   // A low record console and woven rug fit inside the portrait camera.
   box(0,.32,-3.22,7.6,.59,.88,0x793f38)
   box(0,.65,-3.22,7.8,.09,.98,0xffc083)
   for(let i=-3;i<=3;i++){
    box(i,.31,-2.76,.92,.42,.05,ink)
    for(let j=-2;j<=2;j++)box(i+j*.15,.31,-2.72,.11,.36,.05,[cream,accent,wood,yellow,0xb34346][(i+j+5)%5])
   }
   for(const side of [-1,1]){
    box(side*3.28,1,-3.2,.56,.6,.55,cream)
    for(let j=-2;j<=2;j++)box(side*3.28+j*.13,1.55,-3.2,.14,.8-Math.abs(j)*.18,.23,j%2?0x52984e:0x83c884,-j*.34)
    for(let i=0;i<4;i++)box(0,.056,1.65+side*(1.8+i*.26),9.2,.013,.09,i%2?accent:0xedac61)
   }
  }
  if(summit){
   for(const s of [-1,1]){
    const x=s*5.23
    box(x,1.42,-3.82,1.63,2.83,1.12,0x382633)
    for(let j=0;j<4;j++)box(x,1.92+j*.33,-3.27,1.67,.3,.12,j%2?0x8c5860:0x945f49)
    box(x,1.67,-3.2,1.9,.15,.3,0xd9a564)
    for(let i=-2;i<=2;i++)box(x+i*.23,.69,-3.17,.24,.91-Math.abs(i)*.22,.25,i%2?0xff7625:0xffcf52,i*.13,true)
    sign('21K',x,2.39,-3.13,1.45,.63,'#ffe99c','#3f2933')
   }
   for(let i=-10;i<=10;i++)glow(i,.052,5.2,.63,.025,.07,0xffc647)
  }
  if(room.key==='city-heights'){
   for(const side of [-1,1]){
    const x=side*8.45
    box(x,2.49,-2.23,4.3,5,.4,ink)
    for(const i of [-1,1])box(x+i*1.01,2.31,-1.96,1.94,4.52,.14,side<0?0x724466:0x265277)
    for(const i of [-1,1])glow(x+i*2.08,2.48,-1.93,.06,4.92,.05,side>0?yellow:blue)
    sign(side<0?'DIRECTORY':'S T U C K',x,3.6,-1.85,3,.62,'#131426',side>0?'#ffdb56':'#7affe6')
    glow(x,2.08,-1.84,.75,.13,.1,cream)
    if(side>0)glow(x,.11,-1.8,3.98,.11,.5,yellow)
   }
  }
  if(room.key==='city-club'){
   for(let i=-4;i<=4;i++)for(let j=0;j<5;j++)box(i,.042,j,.97,.02,.97,[0x1a419f,0x622caa,0xb12682,0x2252bd][(i+j+8)%4])
   for(const side of [-1,1])for(let i=0;i<4;i++){
    const x=side*(4.5+.29*i)
    glow(x,3.08,-4.3,.095,4.48,.12,i%2?blue:pink)
    glow(x,3.09,-4.19,.13,1+(i%3),.13,cream)
   }
   for(let j=-3;j<=3;j++)orb(j,6.94,-1.8,Math.abs(j)%2?.17:.1,j%2?pink:blue)
  }
  if(room.key==='city-studio'){
   for(const x of [-5,5]){
    box(x,2.25,-2,.12,4.5,.12,ink)
    for(const d of [-1,1])box(x+d*.36,.62,-2,.085,1.38,.08,ink,d*.55)
    box(x,4.3,-2,1.22,1.54,.46,ink)
    glow(x,4.3,-1.74,1,1.32,.05,cream)
   }
   for(let i=-8;i<=8;i++)glow(i*.47,.35,-3.91,.25,.15+.34*Math.abs(Math.sin(i*9)),.14,i>4?pink:yellow)
  }
  if(room.key==='city-exchange'){
   for(let i=-14;i<15;i++)glow(i*.26,.46,-4.06,.14,.46+Math.sin(i*21)*.4,.14,i%3?0x47ebcb:0xed5267)
   for(const x of [-4.65,4.65]){box(x,3,-4,.48,6,.54,ink);glow(x,3,-3.7,.16,6,.06,yellow)}
  }
  if(room.key==='city-arcade'){
   for(const x of [-5,5])for(const z of [-3.4,-1.9]){
    box(x,1.38,z,1.34,2.76,1,ink);glow(x,1.85,z+.52,1,.88,.07,x>0?blue:pink)
    box(x,1.09,z+.72,1.32,.2,.6,yellow);orb(x+.23,1.32,z+.7,.12,pink)
   }
  }
  const decor=room.decor||{}
  if(decor.seat){
   const upholstery={club:0xffbd38,bench:0x528cf4,plush:0xcb396d}[decor.seat]
   for(const side of [-1,1]){
    const x=side*4.25
    box(x,.26,4.91,2.98,.46,1.13,ink)
    for(let i=-1;i<=1;i++)box(x+i*.93,.6,4.91,.9,.28,1.11,upholstery)
    if(decor.seat!=='bench')box(x,1,5.43,3,1.15,.26,upholstery)
    for(const d of [-1,1])box(x+d*1.5,.68,4.94,.24,.84,1.19,cream)
   }
  }
  if(decor.decor){
   for(const side of [-1,1]){
    const x=side*3.55
    box(x,.43,-2.85,1.33,.84,1.04,ink)
    glow(x,.85,-2.85,1.34,.09,1.05,cream)
    if(decor.decor==='discs'){
     box(x,.98,-2.85,1.21,.2,1,0x4e5995)
     solid(poleGeo,x,1.1,-2.85,.45,.07,.45,ink)
     solid(poleGeo,x,1.16,-2.85,.19,.03,.19,pink)
     glow(x+.48,1.1,-2.63,.044,.065,.35,yellow)
    }else if(decor.decor==='snow'){
     orb(x,1.35,-2.85,.47,0x84d5ff)
     orb(x,1.31,-2.49,.19,cream);orb(x,1.56,-2.5,.13,cream)
    }else{
     box(x,1.56,-2.85,.09,1.34,.09,yellow);orb(x,2.31,-2.85,.46,0xffd881)
    }
   }
  }
  if(decor.sign){
   const c={ticker:yellow,glass:blue,neon:pink}[decor.sign]
   for(const y of [6.05,7.12])glow(0,y,-4.77,9.8,.085,.12,c)
   for(const side of [-1,1]){
    glow(side*4.79,6.58,-4.73,.085,1.1,.15,c)
    for(let j=0;j<8;j++)orb(side*(5.4+j*.9),6.65,-4.5,.15,c)
   }
   if(decor.sign==='ticker')for(let n=-8;n<=8;n++)glow(n*.5,.32,-4.4,.33,.11+Math.abs(Math.sin(n))*.29,.1,n%2?yellow:cream)
  }
  if(shop&&room.logo){
   const logo=new T.TextureLoader().load(room.logo)
   logo.colorSpace=T.SRGBColorSpace
   plane(logo,2.45,2.45,-8.45,3.52,-4.47)
  }
 }
 for(const {geo,lit,items} of solids.values()){
  const batch=new T.InstancedMesh(geo,lit?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),items.length)
  items.forEach(([matrix,c],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,new T.Color(c))})
  scene.add(batch)
 }
 // A slow chase on the marquee, with still bulbs when motion is reduced.
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const bulbs=new T.InstancedMesh(ballGeo,new T.MeshBasicMaterial({color:0xfffcce}),7)
 const bulbPose=new T.Object3D()
 bulbPose.scale.setScalar(.091);bulbs.frustumCulled=false;if(!room)scene.add(bulbs)
 const actors=new Map()
 function actor(person,self){
  const id=person.id
  let a=actors.get(id)
  if(!a){
   const group=new T.Group();scene.add(group)
   const shadow=new T.Mesh(new T.CircleGeometry(.72,28),new T.MeshBasicMaterial({color:0x100828,transparent:true,opacity:.55}))
   shadow.rotation.x=-pi/2;shadow.position.y=.016;group.add(shadow)
   const ring=new T.Mesh(new T.RingGeometry(.7,.78,32),new T.MeshBasicMaterial({color:self?yellow:blue}))
   ring.rotation.x=-pi/2;ring.position.y=.022;group.add(ring)
   const tag=document.createElement('button');tag.className='nameplate'+(self?' mine':'')
   if(person.npc)tag.classList.add('resident')
   tag.textContent=self?'You':person.name;tag.dataset.person=id;labels.append(tag)
   tag.onclick=()=>onPerson(id)
   a={group,tag,person};actors.set(id,a)
  }
  a.person=person
  if(a.c&&a.avatar===person.avatar)wardrobe(a,person.outfit)
  if(a.avatar!==person.avatar){
   a.avatar=person.avatar
   const current=person.avatar
   character(current).then(c=>{
    if(a.avatar!==current||actors.get(id)!==a)return
    if(a.c)a.group.remove(a.c.model)
    a.c=c;a.group.add(c.model);wardrobe(a,a.person.outfit)
   }).catch(()=>{if(a.avatar===current){a.avatar=-1;a.tag.textContent='Retry avatar';a.tag.onclick=()=>{a.tag.textContent=self?'You':person.name;a.tag.onclick=()=>onPerson(id);actor(person,self)}}})
  }
 }
 function remove(id){
  const a=actors.get(id);if(!a)return
  scene.remove(a.group);a.tag.remove()
  a.c?.model.traverse(o=>o.skeleton?.dispose())
  a.wear?.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  a.group.children.slice(0,2).forEach(o=>{o.geometry.dispose();o.material.dispose()})
  actors.delete(id)
 }
 const vector=new T.Vector3()
 let w,h,unit,cx=0,cy=1.6,sy=.49,cos=Math.sqrt(1-sy*sy)
 function resize(){
  w=root.clientWidth;h=root.clientHeight
  if(!w||!h)return
  renderer.setSize(w,h,false)
  unit=Math.min(h/16.5,Math.max(w/28,h/19.4))
  const width=w/unit,height=h/unit
  cam.left=-width/2;cam.right=width/2;cam.top=height/2;cam.bottom=-height/2;cam.updateProjectionMatrix()
 }
 const observer=new ResizeObserver(resize);observer.observe(root);resize()
 function world(x,y,z){
  vector.set(x,y,z).project(cam)
  return [(vector.x+1)*w/2,(1-vector.y)*h/2]
 }
 const placeBoxes=[['exchange',-8.65],['club',0],['arcade',8.65]]
 const target=new T.Mesh(new T.RingGeometry(.37,.44,32),new T.MeshBasicMaterial({color:cream}))
 target.rotation.x=-pi/2;scene.add(target)
 let last=0
 function frame(time){
  if(!w||!h||document.hidden)return
  if(time>=nextSky){
   nextSky=time+30000
   if(phase!==period()){phase=period();scene.background.dispose();scene.background=sky(phase)}
   if(!room){hemi.intensity=phase==='night'?1.36:2.05;light.intensity=phase==='day'?2.45:phase==='night'?1.1:2.1}
  }
  const walking=[...actors.values()].some(a=>Math.hypot(a.person.tx-a.person.x,a.person.tz-a.person.z)>.02)
  if(time-last<(walking?16:41))return
  for(let i=0;i<7;i++){
   const index=(i*6+(reduce.matches?0:Math.floor(time/135)))%43
   bulbPose.position.set((index-21)*.221,6.2,-4.46);bulbPose.updateMatrix()
   bulbs.setMatrixAt(i,bulbPose.matrix)
  }
  bulbs.instanceMatrix.needsUpdate=true
  const dt=Math.min((time-last)/1000,.19);last=time
  let me
  for(const a of actors.values()){
   const p=a.person,dx=p.tx-p.x,dz=p.tz-p.z,dist=Math.hypot(dx,dz)
   const moving=dist>.02
   if(moving){
    const f=Math.min(1,6*dt/dist)
    p.x+=dx*f;p.z+=dz*f
    if(a.c)a.c.model.rotation.y=Math.atan2(dx,dz)
   }else if(a.c)a.c.model.rotation.y*=Math.exp(-dt*9)
   a.group.position.set(p.x,0,p.z)
   a.c?.update(moving,dt,time/1000+p.id)
   a.sync?.()
   if(p.self)me=p
  }
  if(!me)return
  const pan=Math.max(0,Math.min(1,(29-w/unit)/15))
  cx+=(clamp(me.x*pan,-10,10)-cx)*(1-Math.exp(-dt*8))
  cy=2.08-.13*(me.z-2)
  cam.position.set(cx,cy/cos+sy*38,cos*38);cam.lookAt(cx,cy/cos,0);cam.updateMatrixWorld()
  target.visible=Math.hypot(me.x-me.tx,me.z-me.tz)>.32;target.position.set(me.tx,.04,me.tz)
  const [u,v]=world(-3.98,5.94,-4.51)
  const css='left:'+u.toFixed(1)+'px;top:'+v.toFixed(1)+'px;width:'+unit*7.96+'px;height:'+unit*7.96*9/16+'px'
  if(screen.lastLayout!==css){screen.style.cssText=css;screen.lastLayout=css}
  for(const a of actors.values()){
   const p=a.person,[x,y]=world(p.x,2.28,p.z)
   const label='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)'
   if(a.tag.lastLayout!==label){a.tag.style.transform=label;a.tag.lastLayout=label}
  }
  renderer.render(scene,cam)
 }
 function hit(x,y,drag=false){
  const bounds=canvas.getBoundingClientRect();x-=bounds.left;y-=bounds.top
  if(!drag){
   for(const [id,a] of actors){
    const [u,v]=world(a.person.x,1,a.person.z)
    if(Math.abs(x-u)<unit*.57&&Math.abs(y-v)<unit)return onPerson(id)
   }
   const [rx,ry]=world(4.6,1.42,2.42)
   if(!room)for(const [place,px,pz] of [['heights',-4.6,2.2],['cart',-8.5,3.5]]){
    const [tx,ty]=world(px,1.36,pz)
    if(Math.abs(x-tx)<unit*1.36&&Math.abs(y-ty)<unit*1.36)return onPlace(place)
   }
   if(!room&&Math.abs(x-rx)<unit*1.1&&Math.abs(y-ry)<unit*1.43)return onPlace('desk')
   for(const [place,pos] of placeBoxes){
    const [u,v]=world(pos,0,-3.5)
    if(Math.abs(x-u)<unit*4.4&&y<v)return onPlace(place)
   }
  }
  onWalk(cx+(x-w/2)/unit,((y-h/2)/unit-cy)/sy)
 }
 let press
 canvas.onpointerdown=e=>{if(e.isPrimary){press=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}}
 canvas.onpointermove=e=>{
  if(press&&Math.hypot(press[0]-e.clientX,press[1]-e.clientY)>8){
   press[2]=true;hit(e.clientX,e.clientY,true)
  }
 }
 canvas.onpointerup=e=>{if(press)hit(e.clientX,e.clientY,press[2]);press=null}
 canvas.onpointercancel=()=>{press=null}
 function dispose(){
  observer.disconnect()
  for(const id of actors.keys())remove(id)
  for(const o of scene.children)if(o.isMesh){
   o.material.map?.dispose();o.material.dispose();o.geometry.dispose();if(o.isInstancedMesh)o.dispose()
  }
  scene.background.dispose()
  renderer.renderLists.dispose()
  return renderer
 }
 return {frame,actor,remove,dispose}
}
