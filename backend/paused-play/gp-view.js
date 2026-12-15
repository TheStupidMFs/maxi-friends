import * as T from './three.js'
import {lap,heading,height,section} from './grand-prix.js?v=gp1'

const palettes=[
 ['#183861','#ff462b','#ffdf39','#d5e8e8','MAXI MART','STAFF ONLY',['PRODUCE','DAIRY','CEREAL','CHECKOUT']],
 ['#140c32','#ab43ff','#65ffe2','#262347','STUCK  /  LIVE','WEBCAM',['ROOM 24','STREAM','BUFFERING','EXIT']],
 ['#221630','#fa770c','#fff384','#38304c','MAXI VAULT','GOLD PASS',['EXCHANGE','ASCENT','SUMMIT','GOLD RUSH']]
]
function paint(w,h,fn){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d')
 const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
 const label=(s,x,y,size,color,max=w-14)=>{
  g.textAlign='center';g.textBaseline='middle';g.font='italic 1000 '+size+'px Arial';g.fillStyle=color;g.fillText(s,x,y,max)
 }
 fn(rect,label,g)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapT=t.wrapS=T.RepeatWrapping;t.anisotropy=4
 return new T.MeshBasicMaterial({map:t,side:T.DoubleSide})
}
export function badge(k,c){
 const [a,b,d]=palettes[k-10]
 c.fillStyle=a;c.fillRect(0,0,1400,1000)
 for(let i=0;i<14;i++){c.fillStyle=i%2?b:d;c.fillRect(i*100,i%2?880:0,100,120)}
 c.strokeStyle=d;c.lineWidth=80;c.beginPath()
 for(let j=0;j<=lap;j++){
  const [x,z]=path(k)[j];c.lineTo(700+(x-49)*8,500+z*6)
 }
 c.stroke()
}
const routes=new Map()
function path(k){
 if(!routes.has(k)){
  let x=0,z=0
  const a=[[x,z]]
  for(let i=0;i<lap;i++){
   const h=heading(k,i+.5)
   x+=Math.sin(h);z-=Math.cos(h);a.push([x,z])
  }
  routes.set(k,a)
 }
 return routes.get(k)
}
export function grandPrix(scene,k){
 const root=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,110)
 const mart=k===10,live=k===11
 const [dark,red,yellow,floor,title,shortcut,areas]=palettes[k-10]
 const route=path(k),cube=new T.BoxGeometry(),quad=new T.PlaneGeometry(),paints=new Map()
 const fog=new T.Fog(mart?0xc7e7f2:live?0x221441:0xffaa76,24,62)
 scene.add(root)
 function solid(color){
  if(!paints.has(color))paints.set(color,new T.MeshBasicMaterial({color}))
  return paints.get(color)
 }
 function mesh(parent,shape,mat,x,y,z,w,h,d){
  const obj=new T.Mesh(shape,mat.isMaterial?mat:solid(mat))
  obj.position.set(x,y,z);obj.scale.set(w,h,d);parent.add(obj);return obj
 }
 const box=(p,...args)=>mesh(p,cube,...args)
 const card=(p,mat,x,y,z,w,h)=>mesh(p,quad,mat,x,y,z,w,h,1)
 function group(){const g=new T.Group();root.add(g);return g}
 function pos(m,x,y){
  const i=(m%lap+lap)%lap,j=Math.floor(i),t=i-j,a=heading(k,i)
  const [u,v]=route[j],[s,r]=route[j+1]
  return [u+(s-u)*t+x*Math.cos(a),height(k,i)+y,v+(r-v)*t+x*Math.sin(a)]
 }
 function put(o,m,x=0,y=0){
  o.position.set(...pos(m,x,y));o.rotation.y=-heading(k,m)
 }
 function ribbon(mat,x1,y1,x2,y2,repeat){
  const xyz=[],uv=[],indices=[]
  for(let i=0;i<=lap;i++){
   xyz.push(...pos(i,x1,y1),...pos(i,x2,y2));if(y1!==y2){
    const u=-Math.sign(x1)*i/repeat
    uv.push(u,0,u,1)
   }else uv.push(0,i/repeat,1,i/repeat)
   const j=i*2
   if(i<lap)indices.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices)
  root.add(new T.Mesh(geo,mat))
 }
 const road=paint(512,512,(r,l)=>{
  r(0,0,512,512,floor)
  for(let x=0;x<8;x++)for(let j=0;j<8;j++)r(x*64,j*64,63,63,(x+j)%2?'#071d3614':'#ffffff0b')
  for(const x of [0,488]){r(x,0,24,512,red);for(let j=0;j<512;j+=64)r(x,j,24,32,yellow)}
  for(const x of [177,331])for(let j=0;j<512;j+=128)r(x,j,4,64,'#ffffffbb')
  l(mart?'MAXI':live?'24/7':'₿',256,266,48,mart?'#1736682b':'#ffffff28')
 })
 ribbon(road,-5.7,0,5.7,0,12)
 const side=paint(1024,512,(r,l)=>{
  r(0,0,1024,512,dark)
  if(mart){
   const colors=['#f9423b','#2d8faf','#faaf25','#87c737','#5e56bd','#fa6e97']
   for(let j=0;j<5;j++){
    const y=j*90+48
    for(let i=0;i<20;i++){
     const x=i*51,col=colors[(Math.floor(i/4)+j*3)%6]
     r(x,y,49,76,col);r(x,y+10,49,5,'#ffffff55');r(x,y+57,49,14,'#10223930')
     l(['MF','POP','OAT','MAXI'][j%4],x+24,y+34,18,'white',44)
     r(x,y+75,51,12,'#ecf5fc')
     if(i%4===0)r(x,y+76,24,10,'#ffbf00')
    }
   }
   r(0,0,1024,44,red);l('MAXI MART      ★      OPEN 24 HOURS      ★      MAXI MART',512,23,34,'white')
  }else if(live){
   for(let j=0;j<4;j++)for(let i=0;i<8;i++){
    const x=i*128,y=j*128
    r(x+3,y+3,121,120,'#393164');r(x+9,y+9,110,106,'#1b183d')
    if((i+j)%4===0)l('● LIVE',x+64,y+62,25,'#ff4265')
    else for(let b=0;b<9;b++)r(x+12+b*11,y+108,8,-15-70*Math.abs(Math.sin(b+j+i)),b%3?red:yellow)
   }
  }else{
   for(let i=0;i<32;i++){
    const y=244+135*Math.sin(i*.62),c=i%5<3?'#36ffa8':'#ff593e'
    r(i*32+14,y-74,4,150,c);r(i*32+6,y-40,21,83,c)
   }
   r(0,458,1024,54,red);l('₿     MAXI EXCHANGE     ▲     ₿     MAXI EXCHANGE     ▲',512,484,36,yellow)
  }
 })
 for(const s of [-1,1]){
  ribbon(side,s*5.73,0,s*5.73,k!==12?6.6:2.45,12)
  ribbon(paint(128,64,(r,l)=>{r(0,0,128,64,dark);l('❯ ❯',64,30,48,yellow)}),s*5.6,0,s*5.6,.58,3)
 }
 if(k!==12){
  const roof=paint(512,512,(r)=>{
   r(0,0,512,512,mart?'#abc1cf':'#221047')
   for(let j=0;j<512;j+=64){r(j,0,3,512,dark);r(0,j,512,3,dark)}
   for(const x of [108,386]){r(x-6,16,36,480,mart?'#dffeff':red);r(x,20,24,472,'white')}
  })
  ribbon(roof,-6,6.55,6,6.55,12)
 }else{
  for(let i=0;i<56;i++){
   const o=group();put(o,i*6,(i%2?1:-1)*(12+2*Math.sin(i)),0)
   box(o,i%3?dark:red,0,-1,0,5,10+11*Math.sin(i*4)**2,5)
   box(o,yellow,0,2,0,5.1,.68,5.1)
  }
 }
 const banner=(text,bg,ink)=>paint(768,100,(r,l)=>{
  r(0,0,768,100,bg);r(0,91,768,9,ink);l(text,384,49,72,ink)
 })
 for(let i=0;i<8;i++){
  const o=group();put(o,i*42)
  const msg=i===0?title+'   ★   LAP':i%2?'0'+((i+1)/2)+'   /   '+areas[(i-1)/2]:title
  card(o,banner(msg,i%2?dark:red,i%2?yellow:'white'),0,4.98,0,10.8,1.41)
  for(const s of [-1,1])box(o,red,5.53*s,2.6,0,.25,5.2,.38)
 }
 const flag=paint(512,64,r=>{for(let x=0;x<16;x++)for(let y=0;y<2;y++)r(x*32,y*32,32,32,(x+y)%2?'white':'#14162f')})
 const line=group();put(line,0)
 card(line,flag,0,.036,0,11,1.4).rotation.x=-Math.PI/2
 const pad=paint(256,256,(r,l,g)=>{
  r(0,0,256,256,'#004958');r(6,6,244,244,'#25ffb4')
  g.strokeStyle='#003550';g.lineWidth=23
  for(let y of [31,110]){g.beginPath();g.moveTo(28,y+59);g.lineTo(128,y);g.lineTo(228,y+59);g.stroke()}
  l(mart?'GROCERY':live?'SIGNAL':'₿ +',128,219,38,'#003550')
 })
 const jump=paint(256,256,(r,l)=>{r(0,0,256,256,'#ffce21');l('▲',128,83,140,dark);l('JUMP',128,204,53,dark)})
 const warning=paint(256,144,(r,l)=>{
  r(0,0,256,144,'#8a1232');r(7,7,242,130,'#ff332a')
  l(mart?'FRAGILE':live?'OFFLINE':'SELL',128,71,47,'#fff')
  for(let i=0;i<8;i++){r(i*32,7,16,15,'#fff');r(i*32,122,16,15,'#fff')}
 })
 const pass=banner(shortcut,'#01333c','#43ffe0')
 const events=Array.from({length:16},(_,n)=>{
  const o=section(k,n,0),g=group()
  put(g,o.at,o.lane)
  const ramp=o.type==='jump'
  card(g,ramp?jump:pad,0,ramp?.36:.068,.55,2.74,2.95).rotation.x=-Math.PI/2+(ramp?.21:0)
  if(o.type==='cut'){
   for(const s of [-1,1])box(g,'#39ffd6',s*1.45,1.6,0,.13,3.2,.23)
   card(g,pass,0,3.2,0,3.15,.63)
  }
  const block=group();put(block,o.at,o.block)
  box(block,'#a31440',0,.59,-.4,2.1,1.18,1)
  card(block,warning,0,.61,.13,2.1,1.2)
  return block
 })
 // Batch each vehicle frame into a single draw call on mobile.
 function batch(frame){
  const parts=frame.children.filter(o=>o.geometry===cube)
  const inst=new T.InstancedMesh(cube,solid('#ffffff'),parts.length)
  parts.forEach((o,i)=>{
   o.updateMatrix();inst.setMatrixAt(i,o.matrix);inst.setColorAt(i,o.material.color)
   frame.remove(o)
  })
  frame.add(inst)
 }
 const tire=new T.CylinderGeometry(.226,.226,.22,12)
 const pointer=new T.Sprite(new T.SpriteMaterial({depthTest:false,depthWrite:false,map:paint(128,64,(r,l,g)=>{
  g.beginPath();g.moveTo(10,4);g.lineTo(118,4);g.lineTo(64,60);g.closePath()
  g.fillStyle='#36ffbb';g.fill();g.lineWidth=7;g.strokeStyle='#092d41';g.stroke()
 }).map}))
 pointer.scale.set(.64,.32,1);pointer.renderOrder=30;root.add(pointer)
 const vehicles=Array.from({length:4},(_,i)=>{
  const v=group(),color=i<2?'#ffdd22':'#ff3874'
  const steel='#d7f3fa'
  box(v,dark,0,.32,0,1.26,.23,1.84)
  for(const s of [-1,1]){
   for(const f of [-1,1]){
    if(!live)mesh(v,tire,'#141229',s*.59,.23,f*.68,1,1,1).rotation.z=Math.PI/2
    if(mart)box(v,steel,s*.57,.78,f*.8,.065,.91,.07)
   }
   if(!mart){
    box(v,live?'#8431ff':'#ffac21',s*.51,.55,0,.28,.48,2.2)
    box(v,color,s*.52,.81,.18,.29,.09,1.65)
    box(v,dark,s*.52,.52,1.09,.42,.39,.22)
    box(v,live?'#77fff8':'#ff6a31',s*.52,.53,1.22,.29,.2,.08)
    continue
   }
   for(let j=0;j<4;j++){
    box(v,j===3?color:steel,s*.59,.53+j*.22,0,.065,.062,1.71)
    box(v,j===3?color:steel,0,.53+j*.22,s*.82,1.22,.062,.06)
   }
   for(let j=-2;j<=2;j++)box(v,steel,j*.19,.82,s*.82,.035,.69,.04)
   box(v,color,s*.56,1.18,.86,.085,.61,.085)
  }
  if(mart)box(v,color,0,1.45,.89,1.48,.14,.15)
  else {
   box(v,color,0,.72,.88,1.44,.52,.24)
   box(v,color,0,.64,-.86,1.2,.27,.61)
  }
  batch(v)
  card(v,banner('MAXI  •  '+(i+1),color,dark),0,.82,mart?.86:1.02,1.08,.4)
  const jets=box(v,'#34ffe4',0,.25,1.43,.9,.12,1.1)
  return {v,jets}
 })
 return {root,dispose(){
  scene.remove(root)
  const resources=new Set([...paints.values(),tire])
  root.traverse(o=>{if(o.isInstancedMesh)resources.add(o);if(o.isMesh||o.isSprite){if(!o.isSprite)resources.add(o.geometry);resources.add(o.material);if(o.material.map)resources.add(o.material.map)}})
  resources.forEach(o=>o.dispose())
 },draw(renderer,team,index,duo,w,h,t){
  const wide=duo&&w>h,foot=duo&&!wide?Math.min(136,h*.18):0
  const width=wide?w/2:w,high=duo&&!wide?(h-foot-64)/2:h
  camera.aspect=width/high;camera.fov=Math.min(89,Math.max(59,Math.atan(.49/camera.aspect)*360/Math.PI))
  camera.updateProjectionMatrix()
  const old=scene.fog;scene.fog=fog
  if(live)events.forEach((o,i)=>{const e=section(k,i,t);put(o,e.at,e.block)})
  if(duo)renderer.clear()
  renderer.setScissorTest(duo)
  for(let j=0;j<(duo?2:1);j++){
   const focus=team[index+j],m=focus.m,x=focus.x
   if(duo){
    const left=wide?width*j:0,base=wide?0:foot+(j?0:high)
    renderer.setViewport(left,base,width,high);renderer.setScissor(left,base,width,high)
   }
   camera.position.set(...pos(m-6.25,x*.78,4.05))
   const ahead=pos(m+6,x*.45,.63),here=pos(m,x,0)
   // Bias the view toward the driver's current line through hairpins.
   for(const axis of [0,2])ahead[axis]=ahead[axis]*.58+(2*here[axis]-camera.position.getComponent(axis))*.42
   camera.lookAt(...ahead)
   team.forEach((p,i)=>{
    const {v,jets}=vehicles[i],s=p.driver
    v.visible=p.group.visible=p===focus||(!s?.done&&p.m>m-1.6&&p.m<m+65)
    if(!v.visible)return
    put(v,p.m,p.x,p.jump+.05)
    v.rotation.y-=p.vx*.039
    v.rotation.z=-p.vx*.011
    jets.visible=!!(s?.boost||s?.dash)
    put(p.group,p.m,p.x,p.jump+.39)
    p.group.rotation.y=v.rotation.y
   })
   pointer.position.copy(focus.group.position);pointer.position.y+=2.23
   renderer.render(scene,camera)
  }
  if(duo){renderer.setScissorTest(false);renderer.setViewport(0,0,w,h)}
  for(const p of team){p.group.visible=true;p.group.rotation.y=0}
  scene.fog=old
 }}
}
