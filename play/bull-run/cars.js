import * as T from '../three.js'
import {cars} from './motor.js?v=br2'
import {batch,group,texture,plane,glow,TAU,haze,unlit} from './model.js?v=br2'
const black=0x090b14,rubber=0x111122,silver=0xd1e0ed
const clearCoat=new T.MeshPhongMaterial({vertexColors:true,shininess:60,specular:0xb489a8,side:T.DoubleSide})
clearCoat.onBeforeCompile=s=>{
 s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
 vec3 ref=reflect(-normalize(vViewPosition),normal);
 float fres=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
 float line=pow(abs(sin(4.8*ref.y+ref.x+0.3)),22.);
 vec3 led=mix(vec3(0.07,.59,1.),vec3(1.,.056,.29),smoothstep(-.4,.4,ref.x));
 outgoingLight+=led*(fres*.62+line*.23+.08*max(0.,ref.y)) + vec3(.52,.6,.67)*smoothstep(.93,.98,ref.y);
 #include <opaque_fragment>`)
}
function panel(b,c,rows){
 // Cross sections from bumper to bumper with chamfered shoulders.
 let last
 for(const [z,w,base,top,roof=w*.82] of rows){
  const p=[[-w,base,z],[-w,base+(top-base)*.66,z],[-roof,top,z],[roof,top,z],[w,base+(top-base)*.66,z],[w,base,z]]
  if(last)for(let i=0;i<6;i++)b.quad(c,last[i],last[(i+1)%6],p[(i+1)%6],p[i])
  else end(p)
  last=p
 }
 function end(p){b.quad(c,p[0],p[1],p[4],p[5]);b.quad(c,p[1],p[2],p[3],p[4])}
 end(last)
}
const cache=new Map()
function build(id){
 const {color:c,ink:a,no,name}=cars[id],body=group(),metal=batch(),paint=batch(),lamps=batch()
 const hatch=id===4,muscle=id===3||id===5,low=id===1||id===2
 const l=hatch?1.37:muscle?1.65:1.56,ax=l-.57
 const h=hatch?.812:low?.596:muscle?.75:.69
 const base=h+.013,top=h+(low?.31:hatch?.56:.43)
 const front=low?-.98:muscle?-.638:-.805,back=hatch?1.05:muscle?.87:1.11
 const rear=hatch?.86:low?.38:.509
 panel(paint,c,[[-l,.716,.203,h-(low?.21:.123)],[-l+.2,.826,.19,h-.056],[-ax,.843,.23,h],[0,.786,.21,h+.038],[ax,.846,.209,h+.04],[l-.09,.827,.21,h+.021],[l,.755,.26,h-.025]])
 panel(paint,0x090f20,[[front,.693,h,base+.021],[-.177,.62,h,top,.518],[rear,.608,h,top,.523],[back,.691,h,base+.024]])
 paint.box(c,(0),top+.01,(rear-.18)/2,1.08,.048,rear+.221)
 for(const s of [-1,1]){
  for(const [z,bz] of [[front,-.18],[back,rear]]){
   paint.rod(c,[s*.665,base,z],[s*.53,top,bz],.051,.042)
  }
  paint.rod(black,[s*.678,base,.247],[s*.556,top,.24],.047)
  paint.box(c,s*.767,base+.111,front+.17,.213,.089,.13,0,s*.28,0)
  metal.box(black,s*.805,.205,0,.167,.095,2*l-.18)
  paint.box(a,s*.815,.29,0,.032,.055,1.29)
  for(const z of [-ax,ax]){
   for(let i=-3;i<=3;i++){
    const t=i*.405
    metal.box(black,s*.834,.344+.395*Math.cos(t),z+.4*Math.sin(t),.165,.081,.18,t,0,0)
    paint.box(c,s*.807,.344+.429*Math.cos(t),z+.437*Math.sin(t),.153,.054,.184,t,0,0)
   }
  }
  metal.box(black,s*.487,h-.246,-l-.02,.389,.16,.07,0,s*.12,0)
  lamps.box(0xd5ffff,s*.477,h-.219,-l-.063,.347,.054,.041,0,s*.12,0)
  lamps.box(0x68dfff,s*.654,h-.271,-l-.059,.042,.137,.04)
  if(id===0||id===5){
   for(const x of [.357,.581]){
    metal.add(new T.CylinderGeometry(.103,.103,.054,16),black,s*x,h-.154,l+.008,Math.PI/2)
    lamps.add(new T.TorusGeometry(.067,.023,6,16),0xff2342,s*x,h-.154,l+.044)
    lamps.box(0xffc2a3,s*x,h-.154,l+.049,.068,.031,.018)
   }
  }else{
   metal.box(black,s*.435,h-.148,l+.011,.55,.158,.045)
   for(let j=0;j<(muscle?3:1);j++)lamps.box(0xff2143,s*(muscle?.275+j*.152:.421),h-.15,l+.037,muscle?.079:.539,muscle?.122:.062,.02)
  }
  metal.add(new T.CylinderGeometry(.083,.083,.149,10),silver,s*.505,.235,l,Math.PI/2)
  metal.add(new T.CircleGeometry(.065,12),black,s*.505,.235,l+.078)
  for(const z of [front-.19,back+.064]){
   metal.add(new T.TorusGeometry(.044,.012,4,10),silver,s*.421,h+.065,z,0,Math.PI*.53)
  }
 }
 metal.box(black,0,.177,0,1.487,.185,l*1.97)
 metal.box(black,0,.143,-l,.99,.061,.17)
 metal.box(black,0,h-.252,-l-.043,.532,.163,.065)
 for(let j=0;j<4;j++)metal.box(0x464854,0,h-.311+j*.04,-l-.081,.495,.012,.01)
 for(let i=-3;i<=3;i++)metal.box(black,.093*i,.169,l-.052,.032,.113,.242)
 const spoiler=muscle?.12:low?.204:hatch?.48:.31
 for(const s of [-1,1]){
  metal.box(black,s*.474,h+spoiler/2,l-.215,.055,spoiler,.104,-.2)
  paint.box(a,s*.84,h+spoiler,l-.164,.041,.134,.322,-.18)
 }
 metal.box(black,0,h+spoiler,l-.169,1.664,.065,.274,.104)
 paint.box(a,0,h+spoiler+.023,l-.045,1.64,.036,.043)
 for(const s of [-1,1]){
  const width=muscle?.173:.069,x=s*(muscle?.134:.25)
  paint.quad(a,[x-width/2,h-.044,-l+.237],[x+width/2,h-.044,-l+.237],[x+width/2,h+.031,front],[x-width/2,h+.031,front])
  paint.box(a,x,top+.038,(rear-.18)*.5,width,.009,rear+.2)
 }
 metal.mesh(body);paint.mesh(body,clearCoat);lamps.mesh(body,unlit)
 const sticker=texture(512,224,g=>{
  g.fillStyle='#0b0f19';g.fillRect(0,0,512,224);g.fillStyle=c;g.fillRect(0,0,20,224)
  g.fillStyle='white';g.textAlign='center';g.font='italic 1000 174px Arial';g.fillText(no,265,174)
 })
 for(const s of [-1,1])plane(body,sticker,s*.802,.489,.008,.736,.311).rotation.y=s*Math.PI/2
 const plate=texture(512,128,g=>{
  g.fillStyle='#10101c';g.fillRect(0,0,512,128);g.fillStyle='#ffefab';g.font='900 82px Arial';g.textAlign='center';g.fillText(name.toUpperCase(),256,99,486)
 })
 plane(body,plate,0,.354,l+.039,.514,.119)
 const rot=batch()
 rot.add(new T.CylinderGeometry(.337,.337,.323,28),rubber,0,0,0,0,0,Math.PI/2)
 for(let i=0;i<24;i++){
  const t=i*TAU/24
  rot.box(0x191b23,0,.337*Math.cos(t),.337*Math.sin(t),.31,.023,.032,t,.22)
 }
 for(const s of [-1,1]){
  const rim=id===0?0xebac5e:id===3?0x888f99:0xf1f6ff
  rot.add(new T.TorusGeometry(.245,.018,6,24),rim,s*.168,0,0,0,Math.PI/2)
  for(let i=0;i<7;i++){
   const t=i*TAU/7
   rot.box(rim,s*.172,.132*Math.cos(t),.132*Math.sin(t),.021,.206,.049,t+.127)
  }
  rot.add(new T.CylinderGeometry(.078,.078,.059,8),black,s*.172,0,0,0,0,Math.PI/2)
 }
 return {body,wheel:rot.mesh(null,clearCoat),ax,l}
}
export function car(id,hero){
 if(!cache.has(id))cache.set(id,build(id))
 const parts=cache.get(id),root=group(),body=parts.body.clone(),wheels=[]
 root.add(body)
 const shadow=plane(root,haze,0,.018,0,4.4,6,0x00000b,1)
 shadow.rotation.x=-Math.PI/2
 const led=plane(root,haze,0,.033,0,3.58,4.72,cars[id].color,.79)
 led.material.blending=T.AdditiveBlending;led.rotation.x=-Math.PI/2
 for(const s of [-1,1])for(const z of [-parts.ax,parts.ax]){
  const wheel=parts.wheel.clone();wheel.position.set(s*.793,.348,z);root.add(wheel);wheels.push(wheel)
 }
 const antenna=group(body,.58,.701,parts.l-.37),whip=batch()
 whip.box(black,0,.446,0,.019,.909,.019);whip.ball(cars[id].color,0,.911,0,.039,.062,.039);whip.mesh(antenna)
 const jets=[],patches=[]
 if(hero)for(const s of [-1,1]){
  glow(body,0x99efff,s*.476,.46,-parts.l-.11,1.24,.47,.88)
  glow(body,0xff1330,s*.49,.501,parts.l+.09,1.05,.488,.76)
  jets.push(glow(body,0x3adfff,s*.49,.221,parts.l+.28,.71,.85,1))
  const patch=plane(root,haze,s*.52,.032,parts.l+.55,.79,2.18,0xff0a29,.69)
  patches.push(patch);patch.rotation.x=-Math.PI/2;patch.material.blending=T.AdditiveBlending
 }
 return {root,animate(r,t){
  const travel=Math.sin(r.s*2.43)*Math.min(1,r.v/24)
  const heave=travel*.019
  body.position.y=heave;body.rotation.z=-r.turn*.075
  body.rotation.x=r.lift*.026+(r.turbo?.038:0)+heave*.41
  antenna.rotation.x=.136+r.v*.006+Math.sin(22*t)*r.v*.002
  antenna.rotation.z=r.turn*.28+travel*.078
  for(const o of wheels){o.rotation.order='YXZ';o.rotation.x=-r.s/(.347*root.scale.y);o.rotation.y=o.position.z<0?-r.turn*.355:0}
  for(const o of jets)o.visible=r.turbo>0
  for(const patch of patches)patch.visible=!r.air
  shadow.position.y=.028-r.air/root.scale.y;shadow.material.opacity=1/(1+r.air)
  led.position.y=.045-r.air/root.scale.y
 }}
}
