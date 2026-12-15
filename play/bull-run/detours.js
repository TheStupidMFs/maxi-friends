import * as T from '../three.js'
import {batch,texture,unlit,TAU} from './model.js?v=br3'

const gold=0xffdc32,white=0xfff4dc,ink=0x161528
function marquee(scene,p,text,w,h,color){
 const map=texture(768,144,c=>{
  c.fillStyle='#'+color.toString(16).padStart(6,'0')
  c.fillRect(0,0,768,144)
  c.fillStyle='#0d1125';c.fillRect(4,5,760,134)
  c.fillStyle='#ffefac';c.textAlign='center';c.font='italic 1000 97px Arial'
  c.fillText(text,384,107,725)
 })
 const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
 panel.rotation.y=-p.a;panel.position.set(p.x,p.y,p.z);scene.add(panel)
}
function starShape(){
 const b=batch(),ring=Array.from({length:10},(_,i)=>{
  const a=i*TAU/10,r=i%2?.34:.74
  return [Math.sin(a)*r,Math.cos(a)*r]
 })
 for(let i=0;i<10;i++){
  const p=ring[i],q=ring[(i+1)%10]
  for(const k of [-1,1])b.quad(i%2?0xffc219:0xffff83,[0,0,.25*k],[...p,.08*k],[...q,.08*k],[0,0,.25*k])
  b.quad(0xff7600,[...p,-.08],[...p,.08],[...q,.08],[...q,-.08])
 }
 return b.mesh(null,unlit)
}
export function detours(scene,track){
 const b=batch(),solid=batch(),items=[],star=starShape()
 const neon={sky:0x34f5ff,rail:0x56ffaf,hills:0xff8a37,set:0xff49bb}
 for(const road of track.branches){
  const {id,entry,start,end,side}=road,accent=neon[id]
  const point=(s,x=0,y=0)=>{const p=road.at(s,x);return [p.x,p.y+y,p.z]}
  const cube=(s,x,y,w,h,d,c,lit=false)=>{
   const p=road.at(s,x)
   const mesh=lit?solid:b
   mesh.box(c,p.x,p.y+y,p.z,w,h,d,0,-p.a)
  }
  const width=s=>road.at(s).width
  // A painted feeder lane leads to the decision line without a modal or stop.
  const lane=(s,x,y=.042)=>{const p=track.at(s,entry+x);return [p.x,y,p.z]}
  for(let s=start-17;s<start;s++){
   for(const k of [-1,1])b.quad(gold,lane(s,k*2.5),lane(s,k*2.32),lane(s+1,k*2.32),lane(s+1,k*2.5))
   if((start-s)%4===0)for(const k of [-1,1])b.quad(gold,lane(s,1.26*k),lane(s+1,0),lane(s+1.52,0),lane(s+.52,1.26*k))
  }
  const post=track.at(start,entry)
  for(const k of [-1,1])b.rod(gold,lane(start,k*2.59),lane(start,k*2.59,4.2),.115)
  marquee(scene,{...post,y:4.23},road.name.toUpperCase(),6.8,1.28,gold)
  for(let s=start;s<end;s++){
   const edge=Math.min(s-start,end-s-1),w=width(s),v=width(s+1)
   function strip(x1,x2,y1,y2,c){
    b.quad(c,point(s,w*x1,y1),point(s+1,v*x1,y1),point(s+1,v*x2,y2),point(s,w*x2,y2))
   }
   const paint={sky:0x222951,rail:0x192538,hills:0x783d46,set:0x392137}[id]
   strip(-1,1,0,0,s%6===0?0x2d2c47:paint)
   if(s%5<3)strip(-.015,.015,.017,.017,0xffe9bb)
   for(const k of [-1,1]){
    strip(k*.91,k*.96,.018,.018,accent)
    if(edge<5)continue
    strip(k,k,0,.54,ink)
    strip(k,k,.42,.54,accent)
    strip(k*.985,k*1.035,.56,.56,s%4<2?white:accent)
    strip(k,k,-.4,0,ink)
    if(edge>24&&s%11===0)b.rod(0x332c52,point(s,k*w,-.1),point(s,k*w,-21),.36,.54)
   }
  }
  for(const {s,x,bit} of road.stars){
   const p=road.at(s,x),o=star.clone()
   scene.add(o)
   items.push({o,p,road,bit})
   for(const k of [-1,1])b.quad(gold,point(s-3,x+k*1.45,.04),point(s-2,x,.04),point(s-1.57,x,.04),point(s-2.57,x+k*1.45,.04))
  }
  if(id==='sky'){
   // Cable bridge with twin towers and a low skyline beyond the river.
   for(const s of [start+50,end-50]){
    for(const k of [-1,1])cube(s,6*k,2,1.7,34,2.2,0x993b55,true)
    for(const y of [8,17])cube(s,0,y,13,1.6,2,0x8c3650,true)
    cube(s,0,7.11,12,.13,2,0xffb553)
   }
   const cable=s=>2.7+14*Math.pow((s-(start+end)/2)/48,2)
   for(let s=start+50;s<end-50;s+=2)for(const k of [-1,1]){
    b.rod(0xff798e,point(s,k*5.91,cable(s)),point(s+2,k*5.91,cable(s+2)),.114)
    b.rod(0xf9c4bc,point(s,k*5.91,.48),point(s,k*5.91,cable(s)),.046)
   }
   for(let i=0;i<27;i++){
    const h=14+(i*17)%47,x=-92+i*10,z=-215-i%3*8
    b.box(0x181438,x,h*.5,z,9,h,9)
    for(let j=2;j<h;j+=3)b.box(j%2?0xff9284:0x36caf9,x,j,z+4.53,7,.63,.12)
   }
   b.box(0x163556,46,-.012,-176,270,.026,68)
   for(let i=0;i<115;i++)b.box(i%2?0x428dbd:0x325281,(i*73)%200-54,.011,-165-(i*43)%44,2+i%8,.012,.19)
  }
  if(id==='rail'){
   for(let s=start+33;s<end-31;s+=2){
    for(const k of [-1,1]){
     cube(s,k*7,2,3.25,4.9,2.22,0x83929a)
     cube(s,k*5.31,2.74,.16,1.5,1.65,s%20<6?0x1a2438:0xffda84)
     cube(s,k*5.29,1.41,.2,.32,2.12,0x1cac91)
     cube(s,k*5.26,5.26,.25,1.22,2.26,0x16243b)
     if(s%10===1)cube(s,k*5.24,2.8,.28,5.6,.4,0x274658)
    }
    cube(s,0,6,16,.92,2.6,0x17172c)
    if(s%6===1)cube(s,0,5.45,8,.1,.52,0x8dffda)
   }
   for(let s of [start+36,end-72]){
    const p=road.at(s)
    marquee(scene,{...p,y:p.y+4.38},s===start+36?'7   •   GHOST ST':'EXPRESS   ›   42 ST',8,1.33,accent)
   }
  }
  if(id==='hills'){
   for(let s=start+22;s<end-20;s+=5)for(let k of [-1,1]){
    const radius=k===1?5:3
    if(k<0&&s%20>7)continue
    const h=5+(s*7)%13
    solid.ball(k===1?0x9e4148:0xc46043,...point(s,k*(7+radius),-3),radius+1,h,6)
    if(s%20<5){
     const v=point(s,k*6.8,0)
     const [x,y,z]=v
     b.rod(0x185451,v,[x,y+4.1,z],.27)
     for(const j of [-1,1]){
      b.rod(0x13674f,[x,y+1.6,z],[x+j*.9,y+2,z],.18)
      b.rod(0x13674f,[x+j*.9,y+2,z],[x+j*.9,y+3+j*.4,z],.18)
     }
    }
   }
   for(const s of [start+59,end-49]){
    for(const k of [-1,1])solid.ball(0x9d3c45,...point(s,k*8.3,1.3),3.2,9,4.1)
    solid.ball(0xcb5d46,...point(s,0,8.75),9,2.65,4)
   }
  }
  if(id==='set'){
   for(let s=start+31;s<end-34;s+=9){
    for(const k of [-1,1]){
     cube(s,8*k,3.5,3,8+(s%4),8.72,s%2?0x582642:0x77324d)
     cube(s,6.44*k,3.3,.16,4,6.7,0x18152c)
     cube(s,6.39*k,3.2,.18,2.92,5.34,s%2?0xff7777:0xffbc38)
     cube(s,6.3*k,3.4,.21,3.36,.24,ink)
     cube(s,6.3*k,3.2,.21,.22,5.55,ink)
     b.rod(ink,point(s,k*5.7,0),point(s,k*5.7,6),.16)
     for(let j=0;j<3;j++)b.ball(white,...point(s,k*5.5,5.4+j*.53),.26,.26,.26)
    }
    if(s%3===2)cube(s,0,7.3,14,.39,.43,0xff8ede)
   }
   for(let s of [start+36,end-59]){
    const p=road.at(s)
    marquee(scene,{...p,y:p.y+5.7},s===start+36?'STUDIO 09':'ON AIR',9,1.75,accent)
    for(let i=-5;i<6;i++)b.box(i%2?ink:white,...point(s,i*.75,6.9),.76,.58,.45,0,-p.a,.23)
   }
  }
 }
 b.mesh(scene,unlit);solid.mesh(scene)
 return (r,time)=>{
  for(const {o,p,road,bit} of items){
   o.visible=!(road===r?.branch&&(r.stars&bit))
   o.rotation.y=-p.a+.58*Math.sin(time*4+bit)
   o.position.set(p.x,p.y+1.06+.12*Math.sin(time*5+bit),p.z)
  }
 }
}
