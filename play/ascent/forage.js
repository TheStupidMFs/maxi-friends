import * as T from '../three.js'
import {available} from './survival.js?v=peak10'
import {landing} from './climb.js?v=peak10'

// Bake each small landmark into one mesh. Reuse the same four across the map.
function model(build){
 const positions=[],colors=[],sun=new T.Vector3(-.3,.9,.3).normalize()
 function add(geo,c,x,y,z,ax=0,ay=0,az=0){
  geo.rotateX(ax);geo.rotateY(ay);geo.rotateZ(az);geo.translate(x,y,z)
  const {position:p,normal:n}=geo.attributes,tint=new T.Color(c)
  for(let j=0;j<(geo.index?.count??p.count);j++){
   const i=geo.index?geo.index.getX(j):j
   const s=.64+.48*Math.max(0,n.getX(i)*sun.x+n.getY(i)*sun.y+n.getZ(i)*sun.z)
   positions.push(p.getX(i),p.getY(i),p.getZ(i));colors.push(tint.r*s,tint.g*s,tint.b*s)
  }
  geo.dispose()
 }
 const lump=(c,x,y,z,w,h,d)=>add(new T.DodecahedronGeometry(1).scale(w,h,d),c,x,y,z)
 build(add,lump)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 return new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true}))
}
function wood(add,lump){
 lump(0x886447,0,.05,0,1,.12,.72)
 for(let j=0;j<6;j++){
  const y=[.23,.23,.23,.48,.48,.73][j],x=[-.32,0,.32,-.16,.16,0][j],z=.05*Math.sin(j*3.8)
  add(new T.CylinderGeometry(.15,.16,1.23,8),j%2?0x653627:0x945337,x,y,z,Math.PI/2)
  for(const s of [-1,1])add(new T.CylinderGeometry(.119,.119,.018,8),0xffcf8e,x,y,z+s*.62,Math.PI/2)
 }
 for(const z of [-.32,.32])add(new T.TorusGeometry(.46,.033,4,12),0xf6bd57,0,.38,z)
}
function bush(add,lump){
 for(let j=0;j<8;j++){
  const a=j*2.4,r=.46-.049*j,x=Math.sin(a)*r,z=Math.cos(a)*r,y=.29+j*.07
  lump(j%2?0x417936:0x2b6552,x,y,z,.45,.34,.4)
  for(let k=0;k<4;k++){
   const t=a+k*1.6
   lump(k%2?0xfe4457:0xb51a38,x+.32*Math.cos(t),y+.16+.062*Math.sin(t),z+.3*Math.sin(t),.098,.106,.098)
  }
 }
}
function pool(add,lump){
 for(let i=0;i<3;i++)add(new T.CylinderGeometry(2.04-i*.34,2.12-i*.34,.04,24).scale(1,1,.74),[0x28636d,0x1ec5c3,0x167498][i],0,.046+i*.024,0)
 for(let i=0;i<23;i++){
  const a=i*2*Math.PI/23,s=.22+.17*Math.sin(2.9*i)**2
  lump(i%2?0x586375:0x83878e,Math.sin(a)*2,.13,Math.cos(a)*1.49,s,.22,s)
  if(i<7)add(new T.ConeGeometry(.07,.75,4),0x90b865,Math.sin(a)*2,.42,Math.cos(a)*1.52,0,0,.3*Math.cos(i))
 }
 for(let i=0;i<9;i++)lump(0x8afff2,1.1*Math.sin(i*5),.125,.74*Math.cos(i*3.5),.19,.017,.036)
}
function tracks(add,lump){
 for(let j=0;j<6;j++){
  const x=.14*(j%2?1:-1)+.34*Math.sin(j*.4),z=1.2-j*.46
  for(const side of [-1,1])lump(0x4a3026,x+side*.077,.057,z,.083,.046,.162)
 }
 for(let i=0;i<5;i++)lump(i===3?0xef9c41:0x827968,.4,.13+i*.19,-1,.53-i*.074,.19,.49-i*.062)
}
export function foraging(scene){
 const props=[wood,bush,pool,tracks].map(model)
 const pins=props.map(()=>new T.Mesh(new T.OctahedronGeometry(.16),new T.MeshBasicMaterial({color:0xffd741})))
 for(const o of [...props,...pins]){o.visible=false;scene.add(o)}
 const ripple=new T.Mesh(new T.RingGeometry(.51,.54,32),new T.MeshBasicMaterial({color:0xcdffff,transparent:true,side:T.DoubleSide}))
 ripple.rotation.x=-Math.PI/2;ripple.visible=false;scene.add(ripple)
 let last=''
 return (p,t,hide,reduced,selected)=>{
  const key=hide||p.mode!=='walk'?'off':p.n+'-'+p.pack.taken
  if(last!==key){
   last=key
   for(let i=0;i<4;i++)props[i].visible=pins[i].visible=false
   if(last!=='off')for(const {id,x,d} of available(p)){
    const m=props[id],pin=pins[id]
    m.visible=pin.visible=true
    m.position.set(x,p.n*20,landing(p.n)+d)
    pin.position.copy(m.position)
   }
   ripple.visible=props[2].visible
   if(ripple.visible){ripple.position.copy(props[2].position);ripple.position.y+=.16}
  }
  if(ripple.visible){
   const f=reduced?.6:t%2/2
   ripple.scale.setScalar(.4+f*1.6);ripple.material.opacity=1-f
  }
  for(let i=0;i<4;i++)if(pins[i].visible){
   const pin=pins[i]
   pin.position.y=p.n*20+(i===2?.8:1.55)+(reduced?0:Math.sin(t*2+i)*.09)
   pin.rotation.y=reduced?0:t
   pin.material.color.setHex(selected===i?0x54ffcf:0xffd741)
   pin.scale.setScalar(selected===i?1.4:1)
  }
 }
}
