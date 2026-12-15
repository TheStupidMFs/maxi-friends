import * as T from './three.js'

// Units in the tailoring tables are pixels on the reference turnarounds.
// Duplicating the seam vertices keeps front lettering off the back panels.
const templates=new Map(),textures=new Map(),loader=new T.TextureLoader(),pi=Math.PI
const cap=(x,a,b)=>Math.max(a,Math.min(x,b))
const heads={
 bean:[[0,7],[.04,41],[.17,68],[.32,78],[.39,74],[.42,62],[.54,68],[.71,63],[.84,53],[.95,31],[1,17]],
 dime:[[0,8],[.06,38],[.25,56],[.38,59],[.45,61],[.55,72],[.73,65],[.94,53],[1,19]],
 cryptspice:[[0,6],[.08,42],[.25,59],[.34,64],[.4,73],[.56,74],[.76,63],[.94,33],[1,11]],
 fly:[[0,2],[.18,5],[.22,20],[.31,50],[.37,53],[.41,65],[.53,67],[.7,57],[.93,35],[1,24]],
 mager:[[0,8],[.09,42],[.26,61],[.34,62],[.46,77],[.66,69],[.8,56],[.93,34],[1,9]],
 konrad:[[0,7],[.06,43],[.26,62],[.39,66],[.46,73],[.63,69],[.86,60],[.96,42],[1,16]],
 fooly:[[0,6],[.06,31],[.23,46],[.31,54],[.42,70],[.6,66],[.77,52],[.88,62],[.955,76],[1,20]],
 labia:[[0,9],[.08,28],[.26,42],[.41,83],[.58,91],[.82,89],[.96,63],[1,29]],
 shito:[[0,5],[.04,34],[.21,57],[.33,63],[.45,70],[.61,67],[.72,59],[.95,36],[1,21]],
 wanted:[[0,8],[.15,39],[.41,57],[.56,57],[.73,55],[.86,44],[1,26]],
 chow:[[0,8],[.07,44],[.24,72],[.34,76],[.4,70],[.78,84],[.92,64],[1,29]]
}
const brims={dime:[101,62,60,40,46],fooly:[71,45,57,0,46],konrad:[91,66,59,0,43],shito:[89,65,33,-30,15],mager:[93,62,34,-29,15],cryptspice:[96,63,34,-29,15],wanted:[65,54,49,-14,33],labia:[103,126,103,0,0]}
async function source(d){
 if(!textures.has(d.key))textures.set(d.key,loader.loadAsync(d.url).then(map=>{
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const canvas=document.createElement('canvas'),{width,height}=map.image
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d');ctx.drawImage(map.image,0,0)
  const pixels=ctx.getImageData(0,0,width,height).data
  // Keep edge texels inside the silhouette, including around hat brims and cuffs.
  const rows=[]
  for(let y=d.top;y<=d.base;y++){
   const spans=[]
   let start=-1
   for(let x=0;x<width;x++){
    const j=4*(y*width+x)
    if(Math.min(pixels[j],pixels[j+1],pixels[j+2])<231){
     if(start<0)start=x
    }else if(start>=0){
     if(x-start>7)spans.push([start+2,x-3])
     start=-1
    }
   }
   rows[y]=spans
  }
  return {map,rows}
 }).catch(e=>{textures.delete(d.key);throw e}))
 return textures.get(d.key)
}
export async function figure(d,size){
 const {map,rows}=await source(d),{key,x,back,top,base,chin,hip}=d
 const female=key==='labia',small=key==='wanted',narrow=key==='konrad'
 const shared=templates.get(key)||{mat:new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide}),parts:[]}
 templates.set(key,shared)
 const {mat,parts}=shared
 let count=0
 const model=new T.Group(),scale=size/(base-top)
 model.scale.setScalar(scale)
 function joint(parent,name,x,y,z=0){
  const j=new T.Group();j.name=name;j.position.set(x,y,z);parent.add(j);return j
 }
 const body=joint(model,'hips',0,base-hip),neck=joint(body,'neck',0,hip-chin)
 function uv(u,v){
  v=cap(Math.round(v),top,base)
  let best=Infinity,safe=u
  for(const [a,b] of rows[v]){
   const val=cap(u,a,b)
   if(Math.abs(val-u)<best){best=Math.abs(val-u);safe=val}
  }
  return [safe/map.image.width,1-v/map.image.height]
 }
 // Each section is [height, half-width, depth, lateral center, forward offset].
 function shell(parent,originX,originY,sections,face=false){
  const n=count++
  if(parts[n]){parent.add(new T.Mesh(parts[n],mat));return}
  const xyz=[],tex=[],color=[],ix=[],N=face?24:12
  const rings=[sections[0]]
  for(let i=1;i<sections.length;i++){
   const a=sections[i-1],b=sections[i],count=Math.ceil((b[0]-a[0])/(face?5:13))
   for(let j=1;j<=count;j++)rings.push(Array.from({length:5},(_,n)=>(a[n]||0)+((b[n]||0)-(a[n]||0))*j/count))
  }
  const first=rings[0],last=rings.at(-1)
  rings.unshift([first[0],0,0,first[3],first[4]])
  rings.push([last[0],0,0,last[3],last[4]])
  const edge=face?1.06:pi/2
  for(const side of (face?[1,-1,2,-2]:[1,-1])){
   const profile=Math.abs(side)===2
   for(let r=0;r<rings.length;r++){
    const [y,w,depth,c=0,z=0]=rings[r]
    for(let i=0;i<=N;i++){
     const a=profile?edge+(pi-2*edge)*i/N:edge*(2*i/N-1)
     const f=Math.cos(a),dx=Math.sin(a)*w*(profile?Math.sign(side):1),u=c+dx
     let bump=0
     if(face&&side===1){
      const t=(y-top)/(chin-top),ny=key==='fly'?.71:key==='fooly'?.65:.6
      const nx=key==='shito'?32:0
      bump=(key==='shito'?39:20)*Math.exp(-(((dx-nx)/19)**2+((t-ny)/.09)**2))
      bump+=9*Math.exp(-((dx/41)**2+((t-.78)/.08)**2))
     }
     xyz.push(u-originX,originY-y,z+(profile?1:side)*f*(depth+bump))
     const along=f*depth
     const profileCenter=key==='labia'?780:key==='wanted'?391:d.side
     const coord=profile?profileCenter+(female?along:-along):side===1?x+u:back-u
     tex.push(...uv(coord,y))
     const shade=.72+.28*Math.abs(f)
     color.push(shade,shade,shade)
     const q=xyz.length/3-1
     if(i&&r)ix.push(q-N-2,q-N-1,q,q-N-2,q,q-1)
    }
   }
  }
  const geo=new T.BufferGeometry()
  for(const [k,data,n] of [['position',xyz,3],['color',color,3],['uv',tex,2]])geo.setAttribute(k,new T.Float32BufferAttribute(data,n))
  geo.setIndex(ix);geo.computeVertexNormals()
  parts[n]=geo;parent.add(new T.Mesh(geo,mat))
 }
 const dome=heads[key].map(([t,w])=>[top+t*(chin-top),w,Math.min(w*1.16,small?53:69)])
 shell(neck,0,chin,dome,true)
 if(brims[key]){
  const [y,w,z,c,dz]=brims[key]
  shell(neck,0,chin,[[y-7,1,1,c,dz],[y-3,w*.92,z*.95,c,dz],[y,w,z,c,dz],[y+5,w*.92,z*.9,c,dz],[y+7,1,1,c,dz]])
 }
 const shoulder=chin+(female?29:small?48:key==='chow'?50:34),waist=female?311:hip-33
 const width=female?54:small?80:narrow?84:76
 shell(body,0,hip,[[chin-21,29,30],[chin+12,34,35],[shoulder,width*.86,45],[shoulder+23,width,54],[waist-22,width*.91,49],[waist,width,54],[hip,width,54],[hip+10,54,41],[hip+14,2,2]])
 const arms=[],legs=[]
 for(const s of [-1,1]){
  const ax=s*(width-5),elbow=shoulder+(female?68:95),hand=hip+(female?85:small?79:40)
  const upper=joint(body,'shoulder'+s,ax,hip-shoulder)
  const lower=joint(upper,'elbow'+s,s*25,shoulder-elbow)
  const armX=s*(female?95:small?91:103)
  shell(upper,ax,shoulder,[[shoulder-12,6,12,ax*.79],[shoulder,22,26,ax],[shoulder+28,25,27,ax+s*10],[elbow-9,23,23,armX],[elbow+13,15,15,armX]])
  shell(lower,ax+s*25,elbow,[[elbow-14,17,18,armX],[elbow+9,22,22,armX],[hand-56,18,19,armX+s*5],[hand-28,17,17,armX+s*5],[hand-8,13,11,armX+s*5],[hand,4,5,armX+s*3]])
  arms.push({upper,lower,s})
  const lx=s*(female?39:40),knee=hip+(base-hip)*.48,ankle=base-(female?64:42)
  const thigh=joint(body,'thigh'+s,lx,0),shin=joint(thigh,'shin'+s,s*9,hip-knee)
  const foot=joint(shin,s>0?'LeftFoot':'RightFoot',s*6,knee-ankle)
  shell(thigh,lx,hip,[[hip-21,31,40,lx],[hip,40,48,lx],[hip+36,43,46,lx+s*4],[knee-19,female?27:42,39,lx+s*8],[knee+13,30,31,lx+s*9]])
  shell(shin,lx+s*9,knee,[[knee-17,female?23:34,32,lx+s*8],[knee+10,female?27:42,39,lx+s*9],[ankle-18,female?17:43,38,lx+s*13],[ankle+9,female?19:33,32,lx+s*15]])
  shell(foot,lx+s*15,ankle,[[ankle-8,22,28,lx+s*15],[base-27,32,49,lx+s*16,11],[base-11,40,58,lx+s*21,18],[base,37,55,lx+s*21,18],[base+1,1,1,lx+s*21,18]])
  legs.push({thigh,shin,foot,s})
 }
 let clock=0
 return {model,update(run,dt,drive=false,turn=0){
  clock+=dt*(run?11:2.3)
  const swing=Math.sin(clock),bounce=run?Math.abs(swing)*11:2*swing
  body.position.y=base-hip+bounce-(drive?36:0)
  body.rotation.x=drive?.16:run?.12:0
  body.rotation.z=drive?-turn*.021:0
  body.rotation.y=run?.1*swing:0
  neck.rotation.y=drive?-turn*.036:swing*.06
  neck.rotation.x=-body.rotation.x*.7
  for(const {s,upper,lower} of arms){
   upper.rotation.x=drive?-.74:run?s*swing*.64:.06*swing
   upper.rotation.z=s*(drive?-.14:run?.11:.025)
   lower.rotation.x=drive?-.59:run?-.98:-.1
  }
  for(const {s,thigh,shin,foot} of legs){
   const bend=Math.max(0,s*Math.cos(clock))
   thigh.rotation.x=drive?-1.04:run?-s*swing*.69-.24:0
   shin.rotation.x=drive?1.13:run?.17+bend*.95:0
   foot.rotation.x=run?-.3*bend:0
  }
 }}
}
