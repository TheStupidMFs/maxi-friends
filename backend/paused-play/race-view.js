import * as T from './three.js'
import {gate} from './sprint.js?v=r2'

const themes=[
 ['#21104d','#f63f99','#ffbf43','#291d53','ATCH • BASSLINE'],
 ['#060f20','#0085a3','#69ffcc','#071935','STUCK • LIVE 24/7'],
 ['#745698','#ff9057','#ffe398','#734146','RASTA • DAYBREAK FM']
]
function paint(w,h,draw){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'))
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 return map
}
export function preview(k,c){
 const [a,b,d,road]=themes[k-7]
 const grad=c.createLinearGradient(0,0,0,600);grad.addColorStop(0,a);grad.addColorStop(1,b)
 c.fillStyle=grad;c.fillRect(0,0,1400,1000)
 c.fillStyle=d;c.beginPath();c.arc(700,400,235,0,7);c.fill()
 c.fillStyle=road;c.beginPath();c.moveTo(570,450);c.lineTo(830,450);c.lineTo(1550,1000);c.lineTo(-150,1000);c.fill()
 c.strokeStyle='#76ffe7';c.lineWidth=58
 for(let y of [580,750]){c.beginPath();c.moveTo(520,y+100);c.lineTo(700,y);c.lineTo(880,y+100);c.stroke()}
}
export function track(scene,k){
 const root=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,110)
 scene.add(root)
 const [dark,accent,lamp,road,title]=themes[k-7]
 const flat=(parent,w,h,x,y,z,mat)=>{
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial(mat))
  o.position.set(x,y,z);parent.add(o);return o
 }
 const strip=paint(512,512,c=>{
  c.fillStyle=road;c.fillRect(0,0,512,512)
  for(let y=0;y<512;y+=k===9?32:128){
   c.fillStyle='#0004';c.fillRect(0,y,512,4)
   c.fillStyle='#ffeefe22';c.fillRect(0,y+4,512,2)
  }
  for(const x of [0,478]){
   c.fillStyle=accent;c.fillRect(x,0,34,512)
   c.fillStyle=lamp;c.fillRect(x+12,0,9,512)
  }
  c.fillStyle='#fff7'
  for(const x of [179,333])for(let y=0;y<512;y+=128)c.fillRect(x-2,y,4,72)
 })
 strip.wrapT=T.RepeatWrapping;strip.repeat.y=8
 flat(root,10,80,0,-.02,-30,{map:strip}).rotation.x=-Math.PI/2
 const land=paint(1024,512,c=>{
  const sky=c.createLinearGradient(0,0,0,262)
  sky.addColorStop(0,dark);sky.addColorStop(.78,accent);sky.addColorStop(1,lamp)
  c.fillStyle=sky;c.fillRect(0,0,1024,512)
  c.fillStyle=lamp;c.beginPath();c.arc(512,202,55,0,7);c.fill()
  for(let x=0;x<1024;x+=14){
   let y=252-(20+Math.sin(x)*16+Math.sin(x*.1)*14)*(k===9?.45:1)
   c.fillStyle=dark;c.fillRect(x,y,15,90)
   c.fillStyle=accent;for(let j=y+3;j<255;j+=6)c.fillRect(x+4,j,4,2)
  }
  c.fillStyle=k===9?'#287b8d':dark;c.fillRect(0,255,1024,257)
  for(let j=0;j<430;j++){c.fillStyle=j%2?'#fff3':accent+'77';c.fillRect(j*67%1024,256+j*91%256,9+j%45,2)}
 })
 flat(root,320,160,0,0,-71,{map:land})
 const prop=paint(256,512,c=>{
  if(k===7){
   for(let x=0;x<256;x+=32)for(let y=0;y<5+9*Math.abs(Math.sin(x*.07));y++){
    c.fillStyle=y>10?lamp:y>6?accent:'#9a6bff';c.fillRect(x,482-y*32,26,26)
   }
  }else if(k===8){
   c.fillStyle=dark;c.fillRect(10,0,236,512);c.font='bold 36px monospace'
   for(let j=0;j<12;j++){c.fillStyle=j%4?accent:lamp;c.fillText(j%4?'010011001':'$STUCK',28,j*42+40)}
   c.fillStyle=lamp;c.fillRect(10,0,6,512);c.fillRect(240,0,6,512)
  }else{
   c.fillStyle='#432343';c.translate(128,108);c.fillRect(-11,0,22,420)
   for(let i=0;i<9;i++){c.rotate(.7);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(58,-66,144,32);c.quadraticCurveTo(70,0,0,0);c.fill()}
  }
 })
 const signs=paint(768,96,c=>{
  c.fillStyle=dark;c.fillRect(0,0,768,96);c.strokeStyle=accent;c.lineWidth=11;c.strokeRect(0,0,768,96)
  c.fillStyle=lamp;c.textAlign='center';c.font='italic 900 54px Arial';c.fillText(title,384,67)
 })
 const sides=Array.from({length:10},(_,i)=>{
  const row=new T.Group();root.add(row)
  for(let s of [-1,1])flat(row,4,8,s*7,3.8,0,{map:prop,alphaTest:.4})
  if(i%5===0)flat(row,10,1.25,0,6,0,{map:signs})
  return row
 })
 const arrows=paint(256,256,c=>{
  c.fillStyle='#36ffcb';c.fillRect(0,0,256,256)
  c.strokeStyle='#04365d';c.lineWidth=28
  for(let y of [34,148]){c.beginPath();c.moveTo(30,y+62);c.lineTo(128,y);c.lineTo(226,y+62);c.stroke()}
 })
 const stop=paint(256,128,c=>{
  c.fillStyle='#fa2643';c.fillRect(0,0,256,128);c.lineWidth=11;c.strokeStyle='#ffedcb';c.strokeRect(0,0,256,128)
  c.fillStyle='#470e30';c.font='900 44px Arial';c.textAlign='center'
  if(k===7)for(let x of [66,190]){c.beginPath();c.arc(x,64,48,0,7);c.fill();c.stroke()}
  else c.fillText(k===8?'OFFLINE':'×   ×   ×',128,80)
 })
 const gates=Array.from({length:6},()=>{
  const boost=flat(root,2.84,2.7,0,.012,0,{map:arrows});boost.rotation.x=-Math.PI/2
  return [boost,...[0,1].map(()=>flat(root,2.98,1.32,0,.66,0,{map:stop}))]
 })
 return {root,dispose(){
  scene.remove(root)
  root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
  for(const m of [strip,land,prop,signs,arrows,stop])m.dispose()
 },draw(renderer,team,index,duo,w,h,seed){
  const wide=duo&&w>h,foot=duo&&!wide?Math.min(136,h*.18):0
  const width=wide?w/2:w,height=duo&&!wide?(h-foot-64)/2:h,a=width/height
  if(duo)renderer.clear()
  camera.aspect=a;camera.fov=Math.min(96,Math.max(55,2*Math.atan(.49/a)*180/Math.PI));camera.updateProjectionMatrix()
  renderer.setScissorTest(duo)
  for(let j=0;j<(duo?2:1);j++){
   const focus=team[index+j],m=focus.m
   if(duo){
    const left=wide?width*j:0,base=wide?0:foot+(j?0:height)
    renderer.setViewport(left,base,width,height);renderer.setScissor(left,base,width,height)
   }
   const x=focus.x*.48
   camera.position.set(x,5.9,6.7);camera.lookAt(x*.5,0,-6.4)
   strip.offset.y=m/10
   sides.forEach((s,i)=>s.position.z=((m+i*7)%70)-64)
   gates.forEach(([boost,b,c],i)=>{
    const o=gate(k,Math.max(0,Math.floor((m-15)/(k===8?16:13)))+i,seed)
    boost.position.set(o.x,.012,m-o.at);b.position.set(o.block,.66,m-o.at)
    b.visible=m-o.at<.45;c.visible=k===8&&b.visible;c.position.set(-o.x-o.block,.66,m-o.at)
   })
   for(const p of team){
    const z=m-p.m
    p.group.visible=p===focus||z<1.8&&z> -60&&(z<-.9||Math.abs(p.x-focus.x)>.85)
    p.group.position.set(p.x,p.jump,z)
   }
   renderer.render(scene,camera)
  }
  if(duo){renderer.setScissorTest(false);renderer.setViewport(0,0,w,h)}
  for(const p of team)p.group.visible=true
 }}
}
