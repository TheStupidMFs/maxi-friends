import * as T from '../three.js'
import {clearing,landing,wall} from './climb.js?v=peak9'
import {climber} from './climber.js?v=peak7'
export const colors=['#ff8839','#36e1be','#e65b99','#6389ff']
export const notes=['See you at the top!','Left route has good rests.','I passed your camp!','Save a clip for the gap.']
const api='https://maxi-friends-beta.foolyonsol.workers.dev'
export const market=()=>fetch(api+'/market/overview',{signal:AbortSignal.timeout(8500)}).then(r=>r.json())
export function session(){try{return localStorage.getItem('maxi.employee.session.v1')}catch{}}
export async function send(action,extra={}){
 const token=session()
 if(!token)throw Error('Sign in first')
 const r=await fetch(api+'/world/expedition',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},keepalive:action==='save',body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(9000)})
 if(!r.ok||session()!==token)throw Error('Camp unavailable')
 return r.json()
}
function tent(){
 const group=new T.Group()
 const panel=new T.MeshBasicMaterial({side:T.DoubleSide})
 function poly(coords,material){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.computeVertexNormals()
  group.add(new T.Mesh(g,material))
 }
 for(const s of [-1,1]){
  const x=s*.83
  poly([0,1.22,.8,x,0,.8,x,0,-.8,0,1.22,.8,x,0,-.8,0,1.22,-.8],panel)
  poly([0,1.22,.8,x,0,.8,0,0,.8],panel)
 }
 poly([-.46,0,.815,.46,0,.815,0,.95,.815],new T.MeshBasicMaterial({color:0x212037}))
 const lamp=new T.Mesh(new T.SphereGeometry(.088,8,6),new T.MeshBasicMaterial({color:0xffdb75}))
 lamp.position.set(.57,.51,.84);group.add(lamp)
 const ring=new T.Mesh(new T.RingGeometry(.1,.65,16),new T.MeshBasicMaterial({color:0xffab35,transparent:true,opacity:.27,side:T.DoubleSide}))
 ring.rotation.x=-Math.PI/2;ring.position.set(.47,.05,.86);group.add(ring)
 return {group,panel,ring}
}
export function parties(scene){
 const tents=Array.from({length:6},()=>{const t=tent();t.group.visible=false;scene.add(t.group);return t})
 const guests=new Map()
 return (p,camp,people,time,dt)=>{
  for(const t of tents)t.group.visible=false
  const slots=new Map()
  let i=0
  for(const a of [{camp:camp.n,color:camp.color},...people]){
   const n=a.camp
   if(n<0||Math.abs(p.y-n*20)>34||i>=tents.length)continue
   const slot=slots.get(n)||0
   const wide=clearing(n)
   if(slot>=(wide?4:2))continue
   slots.set(n,slot+1)
   const t=tents[i++],s=slot%2?1:-1
   t.group.visible=true;t.panel.color.set(colors[a.color])
   const x=wide?(n?8.2:5.8)+3.25*Math.floor(slot/2):4.72
   const depth=!n?8.65:wide?0.42:1.5
   t.group.position.set(s*x,n*20+.03,landing(n)+depth)
   t.group.rotation.y=-s*.38;t.ring.scale.setScalar(1+.09*Math.sin(time*7))
  }
  const distance=a=>Math.hypot(a.x-p.x,a.y-p.y,(a.walkZ??wall(Math.floor(a.y/20),a.y,a.x))-p.z)
  const visible=people.filter(a=>Number.isInteger(a.skin)&&Math.abs(a.y-p.y)<14).sort((a,b)=>distance(a)-distance(b)).slice(0,3)
  for(const [id,g] of guests)if(!visible.some(a=>a.id===id&&a.skin===g.skin)){
   if(g.rig)scene.remove(g.rig.root)
   guests.delete(id)
  }
  for(const a of visible){
   if(!guests.has(a.id)){
    const g={skin:a.skin,x:a.x,y:a.y,z:a.walkZ};guests.set(a.id,g)
    climber(a.skin,true).then(r=>{if(guests.get(a.id)===g){g.rig=r;scene.add(r.root)}}).catch(()=>guests.delete(a.id))
   }
   const g=guests.get(a.id)
   if(!g.rig)continue
   const f=1-Math.exp(-dt*.78)
   g.x+=(a.x-g.x)*f;g.y+=(a.y-g.y)*f
   const n=Math.floor(g.y/20),x=g.x,y=g.y,walking=a.walkZ!=null||y%20<.1
   const target=a.walkZ??(walking?landing(n)+2:wall(n,y,x)+.69)
   g.z=a.walkZ!=null&&g.z!=null?g.z+(target-g.z)*f:target
   const z=g.z
   g.rig.root.visible=Math.hypot(x-p.x,y-p.y,z-p.z)>.92
   g.rig.update({x,y,z,mode:walking?'walk':'cling',hold:{x,y:y+1.44,z:z-.47},hand:1,angle:0,air:0,grip:100,clock:0,duration:1},dt,false)
  }
 }
}
