import * as T from '../three.js'
import {climber} from './climber.js?v=peak6'
import {landing} from './climb.js?v=peak6'
import {hut,visitor,stop,inPerson} from './lodge.js?v=peak6'

// Bake the timber, trim, bulbs, stones and logs into a single draw per prop.
function prop(build){
 const positions=[],colors=[]
 const sunlight=new T.Vector3(-.45,.86,.46).normalize()
 function add(g,x,y,z,c,rot=0){
  g.rotateZ(rot);g.translate(x,y,z)
  const {position:p,normal:n}=g.attributes,col=new T.Color(c)
  for(let i=0;i<(g.index?.count??p.count);i++){
   const k=g.index?g.index.getX(i):i
   const shade=.61+.5*Math.max(0,sunlight.dot(new T.Vector3().fromBufferAttribute(n,k)))
   positions.push(p.getX(k),p.getY(k),p.getZ(k));colors.push(col.r*shade,col.g*shade,col.b*shade)
  }
  g.dispose()
 }
 const box=(x,y,z,a,b,d,c,r)=>add(new T.BoxGeometry(a,b,d),x,y,z,c,r)
 build(box,add)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true}))
}
function cabin(){
 return prop((box,add)=>{
  const dark='#442535',trim='#9a4e33'
  box(0,.09,0,2.95,.18,1.93,dark)
  for(let j=0;j<9;j++)box(0,.25+j*.19,-.1,2.6,.18,1.46,j%2?trim:'#bb6540')
  for(const x of [-1.22,1.22])box(x,1,.72,.16,1.84,.16,dark)
  for(let j=0;j<7;j++)box(0,1.87+j*.125,-.06,2.63-j*.36,.13,1.45,trim)
  for(const s of [-1,1]){
   box(s*.78,2.24,0,1.97,.18,2.02,'#243448',-s*.59)
   box(s*.8,2.35,0,1.96,.1,2.06,'#bdd9e4',-s*.59)
   box(s*.78,2.22,1.03,1.96,.12,.09,dark,-s*.59)
  }
  box(.88,2.56,-.31,.31,1.03,.33,dark);box(.88,3.06,-.31,.43,.13,.4,'#252334')
  box(-.6,.95,.66,.78,1.56,.12,dark);box(-.6,.94,.74,.59,1.41,.08,'#244c53')
  box(-.6,1.25,.79,.4,.37,.025,'#ffcd68');box(-.37,.88,.81,.07,.07,.05,'#ffd47e')
  box(.57,1.07,.68,1.01,.93,.13,dark)
  for(const x of [.36,.78])for(const y of [.89,1.26])box(x,y,.76,.36,.32,.05,'#ffd26e')
  box(.56,.59,.77,1.14,.075,.22,'#d9ebf7')
  for(let i=0;i<11;i++){
   const x=(i-5)*.28,y=1.72+.18*x*x
   box(x,y,.93,.29,.019,.025,dark,.34*x)
   add(new T.SphereGeometry(.052,6,4),x,y-.058,.93,i%3?'#ffcd62':'#fff2b8')
  }
  box(0,2.28,.72,.42,.42,.06,'#ffc534',Math.PI/4)
  box(0,2.28,.77,.23,.23,.04,dark,Math.PI/4)
  box(-.6,.06,1.02,.97,.12,.3,trim)
 })
}
function hearth(){
 const group=new T.Group()
 group.add(prop(box=>{
  for(let i=0;i<10;i++){
   const t=i*.628
   box(.42*Math.cos(t),.083,.42*Math.sin(t),.21,.14+.06*Math.sin(i),.19,i%2?'#675467':'#936154',t)
  }
  for(const s of [-1,1])box(0,.21,s*.1,.63,.12,.14,'#6a3424',s*.42)
 }))
 const light=new T.Mesh(new T.CircleGeometry(1.4,20),new T.MeshBasicMaterial({color:0xff9634,transparent:true,opacity:.29,depthWrite:false,blending:T.AdditiveBlending}))
 light.rotation.x=-Math.PI/2;light.position.y=.045;group.add(light)
 const flames=Array.from({length:6},(_,i)=>{
  const f=new T.Mesh(new T.ConeGeometry(i===5?.19:.137,1,6),new T.MeshBasicMaterial({color:i===5?0xffef98:i%2?0xff7021:0xffab29}))
  f.position.set(i===5?0:.165*Math.cos(i*1.257),0,i===5?.14:.15*Math.sin(i*1.257));group.add(f);return f
 })
 const sparks=new T.InstancedMesh(new T.OctahedronGeometry(.021),new T.MeshBasicMaterial({color:0xffcc63}),15)
 sparks.frustumCulled=false;group.add(sparks)
 const mat=new T.Matrix4()
 return {group,animate(t){
  light.material.opacity=.27+.055*Math.sin(9*t)
  flames.forEach((f,i)=>{
   const h=.44+.13*Math.sin(t*9+i*8)+.08*Math.cos(t*17+i*3)+(i===5?.2:0)
   f.position.y=.16+h*.5;f.scale.y=h;f.rotation.z=.24*Math.sin(t*6+i*2)
  })
  for(let i=0;i<15;i++){
   const k=(t*(.52+i*.018)+i*.32)%1
   mat.makeScale(1-k,1-k,1-k);mat.setPosition(.23*Math.sin(t*3+i)+k*k*.41,.38+1.25*k,.15*Math.cos(i));sparks.setMatrixAt(i,mat)
  }
  sparks.instanceMatrix.needsUpdate=true
 }}
}
export function campsites(scene){
 const radio=prop(box=>{
  const ink='#252339'
  box(0,.28,0,1.04,.56,.74,'#915534')
  for(const x of [-.4,0,.4])box(x,.28,.38,.075,.56,.04,'#503741')
  box(0,.795,0,.74,.48,.37,'#ef9930')
  box(0,.795,.19,.64,.39,.02,ink)
  for(let i=0;i<5;i++)box(-.14,.68+i*.053,.21,.26,.018,.025,'#838292')
  box(.15,.88,.21,.23,.095,.025,'#88f5d3')
  box(.16,.725,.214,.12,.11,.05,'#e4e3d8')
  box(-.28,1.38,0,.022,.75,.02,ink,.16)
  box(-.34,1.75,0,.055,.055,.055,'#ff6648')
 })
 scene.add(radio)
 const shelter=cabin(),fire=hearth()
 const steam=new T.InstancedMesh(new T.IcosahedronGeometry(.17),new T.MeshBasicMaterial({color:0xffeddd,opacity:.23,transparent:true,depthWrite:false}),6)
 const matrix=new T.Matrix4()
 steam.frustumCulled=false;scene.add(shelter,steam,fire.group)
 let current,actor
 return (p,camp,people,t,dt,menu)=>{
  const n=Math.round(p.y/20),z=landing(n),y=n*20
  const v=!menu&&visitor(n)
  shelter.visible=steam.visible=!menu&&hut(n)
  fire.group.visible=!menu&&(stop(n)||camp.n===n||people.some(a=>a.camp===n))
  if(shelter.visible){
   shelter.position.set(n?3.21:2.7,y,z+(n?1.32:3.24))
   shelter.rotation.y=-.3
   for(let i=0;i<6;i++){
    const k=(t*.31+i/6)%1,s=.44+k
    matrix.makeScale(s,s*.83,s)
    matrix.setPosition(shelter.position.x+.92+.62*k*k,y+3.18+1.45*k,shelter.position.z-.06)
    steam.setMatrixAt(i,matrix)
   }
   steam.instanceMatrix.needsUpdate=true
  }
  if(fire.group.visible){
   fire.group.position.set(stop(n)?1.15:-1.1,y,z+(n?2.23:4.48));fire.animate(t)
  }
  radio.visible=!!v&&!inPerson(v.story)
  if(radio.visible){radio.position.set(-.78,y,z+2.17);radio.rotation.y=.3}
  if(v!==current){
   if(actor)scene.remove(actor.root)
   current=v;actor=null
   if(v&&inPerson(v.story))climber(v.story[0],true).then(r=>{if(v===current&&!actor){actor=r;scene.add(r.root)}}).catch(()=>{})
  }
  if(actor){
   actor.root.visible=p.y-y<1.85
   actor.update({x:-1.31,y,z:z+1.62,mode:'walk',air:0,angle:Math.PI-.52+.09*Math.sin(t*1.45)},dt,false)
  }
 }
}
