import * as T from './three.js'
import {hazards} from './circuit.js?v=c1'
const colors=[
 ['#102747','#106278','#44ffdc'],['#252141','#37405c','#ff9338'],['#230746','#591478','#ff48d2'],
 ['#1e444a','#22635d','#ace75c'],['#8e2031','#ed5021','#ffad38'],['#242049','#34255e','#ac7dff'],['#101c33','#1d3d56','#ffca50']
]
export function art(k,g,data){
 const [base,light,accent]=colors[k]
 const fill=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 const arc=(x,y,r,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke()}
 const grad=g.createRadialGradient(700,500,75,700,500,820)
 grad.addColorStop(0,light);grad.addColorStop(1,base)
 fill(0,0,1400,1000,grad)
 if(k===0){
  for(let i=0;i<20;i++){
   fill(0,i*50,1400,3,'#08203777')
   for(let j=0;j<4;j++)fill(j*420+(i%2)*210,i*50,4,50,'#042a4270')
  }
  for(let i=0;i<4;i++)arc(700,500,180+i*20,'#aeffef40',6)
  g.beginPath()
  for(let i=0;i<361;i++){const t=i*Math.PI/180;g.lineTo(700+480*Math.sin(t),500+320*Math.sin(2*t))}
  g.strokeStyle='#55fff775';g.lineWidth=9;g.setLineDash([16,15]);g.stroke();g.setLineDash([])
 }
 if(k===1||k===3){
  for(let i=0;i<14;i++)for(let j=0;j<10;j++)if((i+j)%2)fill(i*100,j*100,98,98,'#ffffff0b')
  for(const sign of [-1,1]){
   const x=700+sign*(k===1?127:165),width=k===1?246:170
   fill(x-width/2,0,width,1000,'#0e1531a8')
   for(const s of [-1,1])for(let i=0;i<25;i++)fill(x+width/2*s-6,i*40,12,25,accent+'a0')
   if(k===1)for(let y=60;y<1000;y+=100){
    g.beginPath();g.moveTo(x-73,y-sign*22);g.lineTo(x,y+sign*22);g.lineTo(x+73,y-sign*22);g.strokeStyle='#ffce8444';g.lineWidth=22;g.stroke()
   }
  }
 }
 if(k===2){
  for(let i=0;i<14;i++)for(let j=0;j<10;j++)fill(i*100+3,j*100+3,94,94,['#8544ff66','#ff317633','#47279077','#26e6ff35'][(i*3+j*7+i*j)%4])
  for(let i=0;i<5;i++)arc(700,500,100+i*93,'#ffc7ff47',6)
 }
 if(k===4||k===5){
  const n=k===4?5:10,m=k===4?3:7
  for(let i=0;i<n*m;i++){
   const x=i%n*1400/n,y=Math.floor(i/n)*1000/m,w=1400/n,h=1000/m
   const c=k===4?(data?.safe?.includes(i)?'#32e8ff':'#ff7b35'):['#6957b4','#ffe342','#ff5284'][data?.paint?.[i]||0]
   fill(x+4,y+4,w-8,h-8,c)
   fill(x+10,y+10,w-20,h-20,k===4?(data?.safe?.includes(i)?'#146ed4':'#9e2f29'):'#1f16484a')
   if(k===4)for(let j=0;j<3;j++)arc(x+w/2,y+h/2,40+j*18,c+'85',8)
   else fill(x+18,y+18,10,10,c)
  }
 }
 if(k===6){
  for(let i=0;i<7;i++)arc(700,500,[194,205,248,330,345,422,433][i],'#ffc74888',6)
  for(let i=0;i<48;i++){
   g.save();g.translate(700,500);g.rotate(i*Math.PI/24);fill(-7,370,14,i%4?20:40,'#9ad5ff91');g.restore()
  }
 }
 if(k===0||k===6||k===2){
  g.font='italic 1000 96px Arial';g.textAlign='center';g.fillStyle='#ffffff47';g.fillText(['PIER','','CLUB','','','','BANK'][k],700,534)
 }
 g.strokeStyle=accent;g.lineWidth=10;g.strokeRect(8,8,1384,984)
}
export function arenas({board,surface,box,disk,ring}){
 const props=new T.Group();board.add(props)
 const c=document.createElement('canvas');c.width=1400;c.height=1000
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
 tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;surface.material.map=tex
 let signs=[]
 function sign(label,width,x,y,z,color){
  const c=document.createElement('canvas');c.width=480;c.height=120
  const g=c.getContext('2d')
  g.fillStyle='#121126';g.fillRect(0,0,480,120);g.strokeStyle=color;g.lineWidth=12;g.strokeRect(0,0,480,120)
  g.fillStyle=color;g.textAlign='center';g.font='900 76px Arial';g.fillText(label,240,87,435)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
  const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,depthTest:false}))
  sprite.renderOrder=9;sprite.scale.set(width,width/4,1);sprite.position.set(x,y,z);props.add(sprite);signs.push(sprite)
  return sprite
 }
 let moving=[],fx=[],k=-1,stamp=''
 function change(index){
  k=index;moving=[];fx=[];stamp=''
  props.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  for(const s of signs){s.material.map.dispose();s.material.dispose()}
  signs=[];props.clear()
  const accent=colors[k][2]
  function group(){const s=new T.Group();props.add(s);return s}
  for(const s of [-1,1]){
   for(const i of [-1,1]){
    const x=i*6.95,z=s*5.05
    if(k===0||k===4){
     const palm=group();palm.position.set(x,0,z)
     disk(palm,.13,.82,0x865139,1.7)
     for(let j=0;j<6;j++){
      const a=Math.PI*j/3
      const leaf=box(palm,.42*Math.cos(a),1.75,.42*Math.sin(a),.95,.12,.27,j%2?0x18b890:0x64ed87)
      leaf.rotation.y=-a;leaf.rotation.z=.25
     }
    }else{
     box(props,x,.59,z,.58,1.2,.58,0x101430)
     box(props,x,1.26,z,.63,.18,.63,accent)
     for(let j=0;j<3;j++)box(props,x,.28+j*.31,z,.6,.08,.6,accent)
    }
   }
   if(k===2)for(let i=-5;i<=5;i++)fx.push(box(props,i*.97,.25,s*5.25,.72,.6,.22,i%2?0xb679ff:0xff57d1))
   if(k===1)for(let i=0;i<6;i++)fx.push(box(props,s*1.27,.013,0,1.9,.01,.08,0xffb05e))
   if(k===3)for(let j=0;j<4;j++){
    const x=s*4.7,z=(j-1.5)*.73
    box(props,x,.32,z+s*6.93,1.64,.7,.67,0x162637)
    for(let a=0;a<3;a++)box(props,x-.54+a*.54,.87,z+s*6.93,.47,.41,.53,[0xfb943a,0x84df87,0xfcd341][(a+j)%3])
   }
   if(k===6)for(let j=-3;j<=3;j++)box(props,j*1.32,.25,5.35*s,1.05,.58,.42,0xc38b29)
  }
  if(k===1){
   sign('EXIT',1.85,0,.13,-3.65,'#fffbcb')
   sign('LOCK 1',1.7,0,.13,0,'#68ffe1')
   sign('LOCK 2',1.7,0,.13,0,'#68ffe1')
   sign('● LIVE / 24',2.63,0,1.05,4.04,'#ff587a')
   // Dual monitors, keyboard and a glowing tower at Konrad’s streaming desk.
   box(props,0,.28,4.86,4.7,.55,.69,0x141332)
   for(const s of [-1,1]){
    box(props,s*.96,.86,4.94,1.74,.94,.14,0x160f24)
    box(props,s*.96,.86,4.94,1.61,.83,.16,0x34478c)
    for(let j=0;j<4;j++)box(props,s*.96,.6+j*.16,4.94,1.1-.15*(j%3),.055,.18,j%2?0xff6893:0x72f3ff)
    box(props,s*2.3,.95,4.87,.52,1,.48,0x11122c)
    box(props,s*2.3,1.46,4.87,.45,.03,.39,0xa152ff)
   }
   box(props,0,.6,4.43,1.14,.075,.36,0x88cffa)
   box(props,0,.63,-4.93,3.2,1.22,.15,0x141327)
   for(const side of [-1,1]){
    const panel=box(props,side*.69,.62,-4.93,1.32,1.15,.18,0xa03358)
    moving.push(panel)
   }
   for(const s of [-1,1])box(props,s*1.48,.68,-4.93,.11,1.4,.25,0xff5d97)
  }
  if(k===3){sign('PICK UP',1.85,-5,.1,0,'#7effeb');sign('DROP',1.85,5,.1,0,'#ffe04e')}
  if(k===6)sign('BANK',1.9,0,.13,0,'#ffe04e')
  for(const o of hazards(k,0)){
   const p=group();moving.push(p)
   if(k===2){
    box(p,0,.19,0,4.5,.3,.32,0xff3076);box(p,0,.36,0,4.45,.05,.21,0xffbbeb)
    for(const s of [-1,1])box(p,s*2.25,.26,0,.37,.44,.49,0xff2165)
   }else if(k===3){
    box(p,0,.43,0,1.12,.6,1.42,0xfc613e);box(p,0,.8,0,1.16,.15,1.48,0xf6ebe0)
    box(p,0,1.02,0,.72,.35,.85,0xffbd63)
    for(const a of [-1,1])for(const b of [-1,1])box(p,a*.55,.18,b*.5,.2,.32,.3,0x13112b)
   }else{
    disk(p,.62,.34,0x232034,.7);disk(p,.66,.5,0xff3660,.22);ring(p,.59,.12,0xff577f,.71)
   }
  }
 }
 function update(g,side=0){
  const id=k+'|'+(g.safe||g.paint||'')
  if(stamp!==id){art(k,c.getContext('2d'),g);tex.needsUpdate=true;stamp=id}
  if(k===1){
   signs[3].position.z=innerWidth/innerHeight<.8?4.04:4.8
   g.goals.forEach((o,i)=>{signs[1+i].position.set(o.x,.13,o.z);signs[1+i].visible=!(g.locks[side]&(1<<i))})
   signs[0].material.opacity=g.locks[side]===3?1:.8
   moving.forEach((p,i)=>{
    p.position.x=(i?1:-1)*(g.locks[side]===3?2.25:.69)
    p.material.color.set(g.locks[side]===3?0xffce35:0xb64364)
   })
  }
  const t=g.time
  hazards(k,t).forEach((o,i)=>{moving[i].position.set(o.x,0,o.z);moving[i].rotation.y=-(o.a||0)})
  if(k===2)fx.forEach((o,i)=>{o.scale.y=1+.68*Math.sin(t*8+i*1.3);o.position.y=.3*o.scale.y})
  if(k===1)fx.forEach((o,i)=>o.position.z=((i%6*1.6+t*2.6)%9.6-4.8)*(i<6?-1:1))
 }
 return {change,update}
}
