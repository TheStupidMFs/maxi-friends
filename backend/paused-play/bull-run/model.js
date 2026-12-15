import * as T from '../three.js'
export const TAU=Math.PI*2
export function group(parent,x=0,y=0,z=0){
 const o=new T.Group();o.position.set(x,y,z);parent?.add(o);return o
}
export function texture(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 draw(canvas.getContext('2d'),w,h)
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
export const unlit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
export const matte=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:14,specular:0x252435})
unlit.userData.shared=matte.userData.shared=true
export function batch(){
 const pos=[],colors=[],uv=[],rgb=new T.Color()
 function point(x,y,z,u,v){
  pos.push(x,y,z);colors.push(rgb.r,rgb.g,rgb.b);uv.push(u,v)
 }
 function add(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  rgb.set(c)
  if(rx||ry||rz)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)))
  const p=g.attributes.position
  for(let i=0;i<(g.index?.count??p.count);i++){
   const j=g.index?g.index.getX(i):i
   point(x+p.getX(j),y+p.getY(j),z+p.getZ(j),0,0)
  }
  g.dispose()
 }
 const box=(c,x,y,z,w,h,d,...r)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,...r)
 const ball=(c,x,y,z,w,h,d,...r)=>add(new T.IcosahedronGeometry(1,1).scale(w,h,d),c,x,y,z,...r)
 const rod=(c,a,b,w,end=w,n=8)=>{
  const start=new T.Vector3(...a),delta=new T.Vector3(...b).sub(start)
  const g=new T.CylinderGeometry(end,w,delta.length(),n)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize()))
  add(g,c,...start.addScaledVector(delta,.5).toArray())
 }
 function quad(c,a,b,d,e,rect=[0,0,1,1]){
  rgb.set(c)
  const [u,v,r,s]=rect
  point(...a,u,v);point(...b,r,v);point(...d,r,s);point(...a,u,v);point(...d,r,s);point(...e,u,s)
 }
 function mesh(parent,mat=matte){
  const g=new T.BufferGeometry()
  for(const [k,data,n] of [['position',pos,3],['color',colors,3],['uv',uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(data,n))
  if(!mat.isMeshBasicMaterial)g.computeVertexNormals()
  const o=new T.Mesh(g,mat);parent?.add(o);return o
 }
 return {add,box,ball,rod,quad,mesh}
}
export const haze=texture(128,128,c=>{
 const g=c.createRadialGradient(64,64,0,64,64,64)
 for(const [stop,opacity] of [[0,1],[.14,.71],[.48,.23],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+opacity+')')
 c.fillStyle=g;c.fillRect(0,0,128,128)
})
export function glow(parent,c,x,y,z,w,h,opacity=.6){
 const sprite=new T.Sprite(new T.SpriteMaterial({map:haze,color:c,transparent:true,depthWrite:false,opacity,blending:T.AdditiveBlending}))
 sprite.position.set(x,y,z);sprite.scale.set(w,h,1);parent.add(sprite);return sprite
}
export function plane(parent,map,x,y,z,w,h,c=0xffffff,opacity=1){
 const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,color:c,transparent:true,opacity,depthWrite:false,side:T.DoubleSide}))
 o.position.set(x,y,z);parent.add(o);return o
}
