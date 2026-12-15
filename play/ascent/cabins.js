import {palettes,textiles,tabletop,artifact,prize} from './decor.js?v=peak13'
import * as T from '../three.js'
import {prop} from './fire.js?v=peak11'
const beam=0x512f2a,cedar=0x994b29,pine=0xc57c44,steel=0x263748,gold=0xffc043,light=0xffe693
export function exterior(tier,color){
 const cabin=tier===2
 const mesh=prop((box,add)=>{
  box(0,.09,0,2.46,.18,1.91,beam)
  if(cabin){
   for(let i=0;i<9;i++)box(0,.25+.165*i,0,2.29,.16,i%2?1.65:1.78,i%2?pine:cedar)
   for(let i=0;i<7;i++)box(0,1.71+.12*i,0,1.98-i*.30,.12,1.64,cedar)
   box(.68,2.23,-.27,.32,1.27,.36,steel);box(.68,2.91,-.27,.42,.15,.46,steel)
   box(-.46,.86,.92,.7,1.46,.1,beam)
   box(-.46,.85,.99,.57,1.36,.06,color)
   box(-.46,1.18,1.04,.4,.46,.05,light)
   box(-.28,.76,1.06,.075,.07,.07,gold)
   box(.52,1,.94,.85,.78,.1,steel);box(.52,1,1,.74,.66,.05,light)
   box(.52,1,1.04,.04,.66,.04,beam);box(.52,1,1.04,.74,.04,.04,beam)
   box(.52,.57,.98,.98,.09,.26,color)
   box(-.46,.09,1.15,.89,.16,.42,pine)
  }else{
   for(let j=0;j<7;j++)box(0,.27+j*.21,0,2.26-j*.28,.23,1.7,color)
   box(0,.7,.89,.83,1.19,.04,steel)
   box(0,.56,.93,.52,.5,.06,cedar)
  }
  for(const s of [-1,1]){
   const a=cabin?.62:.99
   box(s*.64,cabin?2.11:1.01,0,cabin?1.75:2.36,.14,2.06,cabin?steel:color,-s*a)
   box(s*.64,cabin?2.11:1.01,1.05,cabin?1.75:2.36,.12,.12,cabin?color:beam,-s*a)
   if(cabin)box(s*1.08,.84,.9,.13,1.56,.16,beam)
   else box(s*.91,.66,.91,.09,1.07,.09,beam)
  }
  for(let j=0;j<7;j++){
   const x=(j-3)*.3
   add(new T.SphereGeometry(.048,6,4),x,(cabin?1.55:.84)+.28*x*x,1.12,j%2?gold:light)
  }
  if(cabin){
   box(0,1.97,.87,.4,.4,.06,beam,.785)
   box(0,1.97,.94,.24,.24,.06,gold,.785)
  }
 })
 return mesh
}

// A reusable 3D cutaway. The expedition camera and the player's position
// stay on the original ledge. The room shares the mountain's WebGL context.
export function roomRenderer(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.04,50)
 scene.background=new T.Color(0x102130)
 const still=prop((box,add)=>{
  const disc=(x,y,z,r,c)=>add(new T.CircleGeometry(r,20),x,y,z,c)
  for(let i=-10;i<=10;i++){
   box(i*.39,-.06,0,.383,.12,10,i%2?0x945538:0x844a30)
   box(i*.39,.006,2,.022,.009,2.5,0x633920)
  }
  // A moonlit mountain seen through the back window.

  disc(.74,2.44,-2.05,.26,0xffefb3)
  for(let i=0;i<18;i++)disc(Math.sin(i*7.21)*1.36,2.12+.7*Math.cos(i*11),-2.03,.014,0xd4fafa)
  for(let i=0;i<5;i++){
   const x=(i-2)*.58,y=1.62+.18*Math.cos(i*2.6)
   add(new T.ConeGeometry(.77,1.26,4),x,y,-1.96,0x7c9eb3)
   add(new T.ConeGeometry(.28,.46,4),x,y+.43,-1.96,0xd7efff)
  }

  for(const s of [-1,1]){
   box(0,1.96+s*.97,-1.45,3.36,.14,.17,beam)
   box(1.57*s,1.96,-1.45,.15,2,.15,pine)
   box(.56*s,1.96,-1.45,.065,1.96,.1,beam)
  }
  box(0,2.14,-1.43,3.15,.069,.1,beam)
  box(0,.94,-1.35,3.44,.13,.47,pine)
  // Woodpile, fir sprig, bedroll, guest book and lantern.
  for(let i=0;i<5;i++)add(new T.CylinderGeometry(.135,.135,.76,7),-1.64+i*.235,.161,-.91,cedar,Math.PI/2)
  box(-1.04,1.15,-1.28,.23,.28,.23,0x984736)
  for(let i=0;i<3;i++)add(new T.ConeGeometry(.28-i*.045,.49,6),-1.04,1.45+.16*i,-1.28,0x19513b)
  box(1.87,.25,.16,1.47,.45,2.68,beam)
  box(1.87,.56,.18,1.43,.25,2.62,0xffdba5)
  box(1.87,.79,-.67,1.1,.23,.59,0xffedd1)
  for(const x of [-1.02,.68])for(const z of [1,1.8])box(x,.34,z,.12,.68,.12,beam)
  box(-.17,.66,1.4,2.07,.14,1.05,pine)
  box(-.9,1,1.19,.2,.55,.2,0xffbd45)
  for(const y of [.78,1.26])box(-.9,y,1.19,.31,.09,.31,steel)
  for(const x of [-1.02,-.78])box(x,1,1.29,.02,.49,.03,steel)
 })
 scene.add(still)
 const flames=Array.from({length:5},(_,i)=>{
  const m=new T.Mesh(new T.ConeGeometry(.095,.3,6),new T.MeshBasicMaterial({color:i%2?0xff7023:0xffd560}))
  m.position.set(-2.28+i*.097,.66,.081)
  scene.add(m);return m
 })
 const glow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0xff9133,opacity:.21,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 glow.rotation.x=-Math.PI/2;glow.position.set(-1.97,.04,.39);scene.add(glow)
 let style,frame
 return (renderer,w,h,t,tier,color,reduced,room)=>{
  const {desk=0,rug=0,lights=0,relic=0,trophy=0}=tier===2?room:{}
  const next=[tier,color,desk,rug,lights,relic,trophy].join('-')
  if(next!==style){
   if(frame){scene.remove(frame);frame.geometry.dispose();frame.material.dispose()}
   style=next
   frame=prop((box,add)=>{
    const cabin=tier===2
    for(let j=0;j<22;j++){
     const y=j*.233+.12
     for(const s of [-1,1]){
      const c=cabin?(j%2?0x81412c:0x703626):tier?0x77533f:0x78442d
      box(s*2.88,y,-2.33,2.8,.23,.19,c)
      box(s*3.25,y,0,.17,.23,7,c)
     }
     if(y<1||y>2.94)box(0,y,-2.33,3.2,.23,.19,cedar)
    }
    for(const s of [-1,1]){
     box(s*3.06,2.1,-1.84,.26,4.4,.24,beam)
     box(s*1.76,2.27,-1.17,.42,1.81,.22,color)
     if(!cabin)box(s*2.67,2.2,0,1.18,6.6,7,color,s*(tier?.25:.43))
    }
    box(0,4.35,0,7,.24,8,beam)
    const palette=palettes[lights]
    box(0,1.99,-2.16,3.03,1.97,.09,palette[2])
    for(let i=0;i<11;i++)add(new T.ConeGeometry(.26,.83+.35*Math.sin(i),6),.28*(i-5),1.36,-1.53,palette[3])
    for(let i=-10;i<=10;i++){
     const y=2.88+i*i*.006
     box(i*.29,y+.08,-.87,.31,.026,.025,beam,i*.041)
     add(new T.SphereGeometry(.057,7,5),i*.29,y,-.87,palette[i%2?0:1])
    }
    textiles(box,rug,color)
    tabletop(box,add,desk)
    artifact(box,add,relic)
    prize(box,add,trophy)
    if(cabin){
     box(-2.08,.68,-.38,.94,1.02,.84,steel)
     box(-2.08,.68,.05,.69,.5,.06,0x63281c)
     box(-2.08,1.21,-.38,1.07,.09,.95,0x192230)
     add(new T.CylinderGeometry(.11,.11,3.16,10),-2.73,2.94,-.61,steel)
     add(new T.CylinderGeometry(.114,.114,.69,10),-2.42,1.35,-.61,steel,Math.PI/2)
     add(new T.CylinderGeometry(.12,.12,.27,10),-2.13,1.32,-.61,steel)
     add(new T.SphereGeometry(.123,8,6),-2.73,1.35,-.61,steel)
     for(const x of [-2.42,-1.74])box(x,.14,-.36,.1,.28,.69,steel)
    }else{
     box(-1.46,.31,-.22,.57,.58,.64,cedar)
     box(-1.46,.81,-.22,.22,.44,.23,gold)
    }
   })
   scene.add(frame)
  }
  for(let i=0;i<5;i++){
   flames[i].visible=tier===2
   flames[i].scale.y=1+(reduced?0:.27*Math.cos(t*8+i*6.8))
  }
  glow.material.opacity=reduced?.21:.22+.04*Math.sin(t*7)
  const landscape=w>=h
  const rw=landscape?w*.61:w,rh=landscape?h:h*.61
  camera.aspect=rw/rh
  camera.position.set(reduced?0:.17*Math.sin(t*.39),2.32,Math.max(5.62,6.25/camera.aspect))
  camera.lookAt(0,1.46,.16);camera.updateProjectionMatrix()
  renderer.setViewport(0,h-rh,rw,rh)
  renderer.render(scene,camera)
  renderer.setViewport(0,0,w,h)
 }
}
