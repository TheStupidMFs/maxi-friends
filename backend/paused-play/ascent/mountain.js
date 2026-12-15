import {stopAt} from './backcountry.js?v=peak13'
import * as T from '../three.js'
import {clearing,span,bankAt,edgeAt,region,looseLimit,levels,lookouts,wall,landing,width,routes,pitch,peak,clamp} from './climb.js?v=peak9'
const V=(...args)=>new T.Vector3(...args),pi=Math.PI
const sun=V(-.84,.48,.48).normalize()
const rock=['#835852','#936657','#b77d59','#c29072','#98726c','#776476']
const frost=['#e5f3fa','#d9edf7','#f8f9ed']
const pines=['#184349','#17534f','#256454','#417b58','#87a356']
const skyVert=`
 varying vec3 ray;
 void main(){
 ray=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const skyFrag=`
varying vec3 ray;
uniform float night;
uniform float storm;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){
 vec2 u=fract(p);u=u*u*(3.-2.*u);vec2 i=floor(p);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
void main(){
 vec3 d=normalize(ray);float h=max(0.,d.y);
 vec3 col=mix(vec3(1.,.72,.47),vec3(.20,.57,.76),smoothstep(.0,.37,h));
 col=mix(col,vec3(.045,.19,.42),smoothstep(.32,.95,h));
 vec2 p=d.xz/(h+.09)*vec2(1.45,3.);
 float billow=noise(p)*.54+noise(p*2.4)*.24+noise(p*5.)*.13+noise(p*12.)*.09;
 col=mix(col,vec3(1.,.9,.78),smoothstep(.49,.72,billow)*smoothstep(.02,.14,h)*.86);
 float l=max(0.,dot(d,normalize(vec3(-.09,.255,.97))));
 col+=vec3(1.,.61,.2)*(pow(l,20.)*.32+pow(l,230.)*.55+smoothstep(.998,.9985,l));
 float star=step(.997,hash(floor(d.xy*710.)))*smoothstep(.04,.24,h);
 col=mix(col,col*vec3(.22,.26,.48)+vec3(.08,.06,.14)+star*.65,night);
 gl_FragColor=vec4(mix(col,vec3(.17,.24,.38)+.13*billow,storm*.87),1.);
}`
export function mountain(scene){
 let seed=86538
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const pick=a=>a[Math.floor(rand()*a.length)]
 scene.fog=new T.FogExp2('#ebbda8',.00295)
 const sky=new T.Mesh(new T.SphereGeometry(790,48,32),new T.ShaderMaterial({side:T.BackSide,uniforms:{storm:{value:0},night:{value:0}},depthWrite:false,vertexShader:skyVert,fragmentShader:skyFrag}))
 sky.renderOrder=-5;scene.add(sky)
 let xyz=[],colors=[]
 const paint=new T.Color(),normal=V(),edge=V(),cache=new Map()
 const color=c=>{if(!cache.has(c))cache.set(c,new T.Color(c));return cache.get(c)}
 // Bake warm direct light and cool hemispheric fill into the static landscape.
 function tri(a,b,c,tone,shade=1){
  normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize()
  const light=Math.max(0,normal.dot(sun)),ambient=.78+.17*normal.y
  paint.copy(color(tone))
  paint.r*=shade*(ambient*.58+light*.84)
  paint.g*=shade*(ambient*.68+light*.67)
  paint.b*=shade*(ambient*.93+light*.47)
  xyz.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
  for(let j=0;j<3;j++)colors.push(paint.r,paint.g,paint.b)
 }
 const basic=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const stone=basic.clone()
 stone.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 wp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwp=position;')
  s.fragmentShader=`varying vec3 wp;
  float rockHash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float rockNoise(vec2 p){
   vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
   return mix(mix(rockHash(i),rockHash(i+vec2(1,0)),u.x),mix(rockHash(i+vec2(0,1)),rockHash(i+1.),u.x),u.y);
  }
  `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 stoneUV=wp.xy+wp.z*.33;
  stoneUV.y+=wp.x*.31;
  float rough=rockNoise(stoneUV*2.4)*.49+rockNoise(stoneUV*7.)*.28+rockNoise(stoneUV*20.)*.15+rockNoise(stoneUV*58.)*.08;
  float vein=sin(wp.y*6.8+wp.x*2.5+sin(3.*wp.z)+5.*rough);
  float crack=abs(fract(stoneUV.x*.52+rough*.26+sin(stoneUV.y*.8)*.22)-.5);
  float mineral=rockNoise(stoneUV*vec2(2.,15.)+rough*3.);
  diffuseColor.rgb*=.49+rough*.8+.27*mineral;
  diffuseColor.rgb*=.55+.45*smoothstep(.002,.012,crack);
  diffuseColor.rgb+=vec3(.09,.062,.037)*smoothstep(.87,1.,mineral);
  float grain=fract(52.982*fract(dot(floor((wp.xy+wp.z*.5)*90.),vec2(.0671,.00583))));
  diffuseColor.rgb*=.94+.11*grain-.075*smoothstep(.8,1.,vein);`)
 }
 function flush(mat=basic){
  if(!xyz.length)return
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mesh=new T.Mesh(geo,mat);scene.add(mesh);xyz=[];colors=[];return mesh
 }
 function lump(x,y,z,rx,ry,rz,c,n=6,tip=.54){
  const a=[],b=[],start=rand()*pi
  for(let i=0;i<n;i++){
   const t=start+2*pi*i/n,u=Math.cos(t)*rx,v=Math.sin(t)*rz,f=.78+rand()*.26
   a.push(V(x+u*f,y-ry*.65,z+v*f));b.push(V(x+u*tip,y+ry*(.4+.17*rand()),z+v*tip))
  }
  for(let i=0;i<n;i++){
   const j=(i+1)%n
   tri(a[i],b[i],b[j],c);tri(a[i],b[j],a[j],c)
   tri(b[j],b[i],V(x,y+ry*.63,z),c)
   tri(a[i],a[j],V(x,y-ry*.78,z),c,.65)
  }
 }
 function post(x,y,z,h,r,c){lump(x,y+h*.54,z,r,h*.8,r,c,6,.91)}
 function tree(x,y,z,h,ice=false){
  post(x,y,z,h*.83,h*.035,'#563831')
  for(let i=0;i<4;i++){
   let w=h*(.265-i*.039)
   lump(x,y+h*(.36+i*.164),z,w,h*.34,w,pines[i],7,.02)
   if(ice)lump(x,y+h*(.411+i*.164),z,w*.88,h*.31,w*.88,frost[1],6,.015)
  }
 }
 const ridgeStart=scene.children.length
 // Distant alpine ridges. Shared vertices connect the snowline to the valley.
 for(let layer=0;layer<3;layer++){
  const rows=[],N=320
  for(let i=0;i<N;i++){
   const a=i*2*pi/N
   const ridge=Math.sin(9*a+layer*7)*.57+Math.cos(20*a-layer)*.27+rand()*.105
   const h=116-layer*66+ridge*(167-layer*69)
   const r=470-layer*146
   const column=[]
   for(let j=0;j<=9;j++){
    const d=r*(1-.054*j)+rand()*16,t=a+Math.sin(j*.8+i*.12)*.018
    column.push(V(d*Math.sin(t),h-(h+77)*j/9+rand()*9,d*Math.cos(t)))
   }
   rows.push(column)
  }
  for(let i=0;i<N;i++)for(let j=0;j<9;j++){
   const a=rows[i],b=rows[(i+1)%N]
   const tint=y=>y>60+rand()*33?pick(frost):y>28?pick(['#5d6582','#867882','#626d87']):y>0?'#2c585f':'#154449'
   tri(a[j],b[j+1],b[j],tint(a[j].y));tri(a[j],a[j+1],b[j+1],tint(b[j+1].y))
  }
  flush()
 }

 const lake=new T.Mesh(new T.CircleGeometry(470,90),new T.MeshBasicMaterial({color:0x16869a}))
 lake.rotation.x=-pi/2;lake.position.y=-47;scene.add(lake)
 for(let i=0;i<600;i++){
  const x=rand()*240-120,z=rand()*240-120
  tri(V(x,-46.9,z),V(x+rand()*7,-46.9,z),V(x+1,-46.9,z+.35),i%4?'#68cecc':'#fedfbd')
 }
 for(let i=0;i<63;i++){
  const a=rand()*6.28,d=42+rand()*97,x=Math.sin(a)*d,z=Math.cos(a)*d
  if(z<39&&z>-32&&Math.abs(x)<36)continue
  const h=12+rand()*67
  lump(x,-48,z,10+rand()*12,h,14,'#264b55',8,.42)
  for(let j=0;j<6;j++)tree(x+rand()*7-3,-48+.55*h,z+rand()*6-3,3+rand()*8)
 }
 flush()
 const ridges=scene.children.slice(ridgeStart)
 const bands=new Map()
 const faces=[
  rock,
  ['#5c3840','#a44c37','#e69c57','#bf6d40','#86372c','#ce855f'],
  ['#344c66','#436987','#649fb0','#95cbd4','#608da6','#4b7889'],
  ['#54404a','#8f6643','#d69036','#f7bf6a','#b68150','#886343'],
  ['#273647','#394956','#616875','#7d8389','#595769','#453e54'],
  ['#473b68','#635288','#9179ab','#b0a3cd','#75709f','#585485'],
  ['#6882a0','#899aba','#b9cade','#dfecfb','#a5bfd0','#788eac']
 ]
 const face=n=>[0,1,2,3,4,6,2,5,4,1,3,2,5,1,4,5,3,1,6,5,6][region(n)]
 function build(n){
  seed=86538+Math.imul(n,101391)
  const first=scene.children.length,ice=n<12?n>4:[2,5,6].includes(face(n))
  const trees=n<5||(n>=12&&n<300&&!ice)
  if(n<levels)cliff(n,ice)
  ledge(n,ice,trees)
  bands.set(n,scene.children.slice(first))
 }
 let center=-10
 function stream(y){
  const at=clamp(Math.floor(y/pitch),0,levels)
  if(at===center)return
  center=at
  for(const [n,meshes] of bands)if(Math.abs(n-at)>2){
   for(const m of meshes){scene.remove(m);m.geometry.dispose()}
   bands.delete(n)
  }
  for(let n=Math.max(0,at-2);n<=Math.min(levels,at+2);n++)if(!bands.has(n))build(n)
 }
 // The cliffs use exactly the collision profile at each ledge.
 function cliff(n,ice){
  const w=width(n),floor=n*pitch
  const strata=n>=12?faces[face(n)]:n>=9?['#333251','#4f476a','#71669b','#9887ac','#746396','#434464']:
   n>=5?['#48516c','#596583','#8296ad','#94a9bf','#738ba4','#586981']:
   n>=3?['#523948','#724c55','#9e6357','#b57964','#836070','#66536a']:rock
  const columns=[]
  for(let i=0;i<=24;i++){
   const col=[]
   for(let j=0;j<=30;j++){
    const x=w*((i+(i&&i!==24?rand()*.57-.28:0))/12-1)
    const y=floor+(j+(j&&j!==30?rand()*.56-.28:0))*pitch/30
    col.push(V(x,y,wall(n,y,x)-rand()*.115))
   }
   columns.push(col)
  }
  for(let i=0;i<24;i++)for(let j=0;j<30;j++){
   const a=columns[i],b=columns[i+1]
   const c=strata[clamp(Math.floor(2.5+1.28*Math.sin(j*.65+i*.28)+rand()*1.7-.7+(n%12)*.13),0,5)]
   tri(a[j],b[j],b[j+1],c);tri(a[j],b[j+1],a[j+1],c,.88+rand()*.18)
  }
  for(let i=0;i<340;i++){
   const x=(rand()*2-1)*w,y=floor+rand()*20
   lump(x,y,wall(n,y,x)-.16,.18+rand()*.84,.12+rand()*.8,.12+rand()*.27,pick(strata),5,.76)
   if(ice&&y>87&&Math.sin(x*2+y*.7)>Math.max(-.35,(111-y)/26))lump(x,y+.29,wall(n,y,x)-.06,.52,.16,.27,pick(frost),6,.48)
  }
  for(const s of [-1,1]){
   for(let j=0;j<30;j++){
    const a=columns[s<0?0:24],u=a[j],v=a[j+1],b=V(s*w*.78,u.y,u.z-19),c=V(s*w*.78,v.y,v.z-19)
    tri(u,v,c,rock[0]);tri(u,c,b,rock[1])
   }
   for(let i=0;i<24;i++){
    const x=s*(w+.2+rand()*2.7),y=floor+rand()*18
    lump(x,y,wall(n,y,x)-4-rand()*6,1+rand()*3,6+rand()*10,4,pick(rock),7,.61)
   }
  }
  flush(stone)
  for(const q of routes[n]){
   const {x,y,z,rest,step}=q
   if(q.loose)flush(stone)
   const r=rest?.87:step?.48:.35
   lump(x-.08,y-.34,z-.34,r*1.37,.54,.47,'#5c3936',7,.61)
   lump(x,y-.19,z-.23,r*1.08,.32,r*.48+.34,'#693e38',7,.86)
   for(let f=0;f<4;f++)lump(x+(rand()-.5)*r*1.9,y-.18-rand()*.26,z-.11,.125,.15,.13,pick(rock),5)
   if(rest&&!ice)for(let f=0;f<7;f++)lump(x+.64-rand()*.24,y+.05,z-.15,.08,.28*rand(),.05,pick(pines),4,.14)
   lump(x,y-.09,z-.055,r,.21,r*.32+.22,q.loose?'#cd3521':q.bridge?'#225dcc':rest?'#42c6a8':step?'#ff9341':'#eeb779',8,.82)
   lump(x,y+.02,z,.72*r,.057,.18,q.loose?'#ff8561':q.bridge?'#75deff':rest?'#b5ffe5':step?'#ffcf70':'#fff2cc',7,.94)
   if(q.loose){
    for(let j=-1;j<=1;j++)lump(x+.06*j,y+.032,z+.07*j,.026,.028,.074,'#531f1b',4)
    flush(stone).userData.weak=q
   }
  }
  flush(stone)

 }
 function ledge(n,ice,trees){
  const y=n*pitch,z=landing(n),open=clearing(n),meadow=trees&&open
  const stop=stopAt(n)
  function reserved(x,d){
   if(!stop||x*stop.side<0)return false
   const lake=stop.i===0,dx=Math.abs(x)-span(n,stop.side)+(lake?5.26:2.81)
   return Math.abs(dx)<(lake?4.28:2.6)&&Math.abs(d-(n?-1:8.82))<(lake?4.3:3.1)
  }
  const tint=ice?'#e2efff':meadow?'#9dba68':n>300?'#aa8d7d':'#c79d72'
  // Sample a continuous rim. Keep the lip directly over the previous
  // climbing line thin, with heavier buttresses under the side trails.
  const left=-span(n,-1),right=span(n,1),count=Math.ceil((right-left)*1.65)
  let prev
  function rim(x){
   const floor=V(x,y,z+edgeAt(n,x)),rear=V(x,y,z+bankAt(n,x))
   const outer=clamp((Math.abs(x)-width(n))/3,0,1)
   const depth=n?1.15+outer*(9+rand()*7):63
   const base=x*(1-.56*outer)
   return [rear,floor,V(base,y-depth,floor.z-1-outer*3),V(base,y-depth,rear.z+1)]
  }
  for(let i=0;i<=count;i++){
   const x=left+(right-left)*i/count,row=rim(x)
   if(prev){
    tri(prev[0],prev[1],row[1],tint);tri(prev[0],row[1],row[0],tint)
    for(let j=1;j<=3;j++){
     const k=(j+1)%4,c=pick(ice?faces[6]:rock)
     tri(prev[j],prev[k],row[k],c);tri(prev[j],row[k],row[j],c,.78)
    }
   }
   if(i===0||i===count){
    tri(row[0],row[1],row[2],rock[1]);tri(row[0],row[2],row[3],rock[2])
   }
   prev=row
  }
  flush(stone)
  // A light, winding track links the approach, the two overlooks and the wall.
  function path(length,sample,r,reverse=false){
   let a,b
   for(let i=0;i<=length;i++){
    const [x,d,dx,dz]=sample(i/length)
    const w=r*(.87+.26*rand())*(reverse?-1:1),level=y+(dx?.014:.023),c=V(x+dx*w,level,z+d+dz*w),e=V(x-dx*w,level,z+d-dz*w)
    if(a){
     const sand=ice?'#c5d7eb':'#d7ad77'
     tri(a,b,e,sand);tri(a,e,c,sand)
    }
    if(meadow)for(const v of [c,e]){
     for(let j=0;j<4;j++){
      const a=v.x+(rand()-.5)*.68,b=v.z+(rand()-.5)*.65
      lump(a,y+.018,b,.058+rand()*.18,.033,.1+rand()*.14,pick(['#dbc094','#bab474','#c49b63']),4)
     }
    }
    a=c;b=e
   }
  }
  if(!n)path(42,t=>[1.1*Math.sin(2*pi*t),.6+t*30,1,0],1.47)
  for(const s of [-1,1]){
   const w=span(n,s)
   if(open)path(Math.ceil(w*1.7),t=>[s*(w-1.1)*t,n?2.03+.51*Math.sin(t*8):13+3*Math.sin(t*6+s)*t,0,1],n?.65:1.05,s>0)
   // Group trees near the banks, leaving long views over the valley.
   for(let i=0;i<(open?16:4);i++){
    const x=s*(width(n)*.9+rand()*(w-width(n)*.9)),d=bankAt(n,x)
    lump(x,y-.45,z+d,1.1+rand(),.85+rand(),1.18,pick(ice?faces[6]:rock))
    if(trees&&i%2===0&&!reserved(x,d))tree(x,y,z+d+.24,2.6+rand()*4.1,n>2)
   }
   if(open){
    for(let i=0;i<(n?14:41);i++){
     const x=s*(width(n)+rand()*(w-width(n))),d=edgeAt(n,x)
     lump(x,y-.7,z+d-.14,.55+rand()*.8,1.18,.73,pick(ice?faces[6]:rock))
    }
    // A single pennant marks each outer viewpoint.
    const x=s*(w-1.25),d=n?3.4:13+3*Math.sin(6+s)+1.8
    post(x,y,z+d,2.45,.05,'#4e3627')
    tri(V(x,y+2.45,z+d),V(x,y+1.86,z+d),V(x-s*1.14,y+2.15,z+d-.16),'#ffd340',1.5)
    for(let j=0;j<4;j++)lump(x,y+.11+j*.19,z+d,.54-j*.075,.21,.46-j*.07,pick(rock))
   }
  }
  for(let i=0;i<(n?open?200:69:870);i++){
   const x=left+rand()*(right-left),d=bankAt(n,x),zz=d+rand()*(edgeAt(n,x)-d)
   if(reserved(x,zz)||Math.abs(x)<2.1||open&&Math.abs(zz-(n?2:13))<(n?1.28:3.5))continue
   if(trees&&rand()<.79){
    for(let j=0;j<4;j++){
     const dx=rand()*.27
     tri(V(x+dx,y,z+zz),V(x+dx+.07,y,z+zz),V(x+.52*dx,y+.12+rand()*.32,z+zz+.1),pick(['#ca9e3d','#92a13a','#65915a']))
    }
   }else lump(x,y,z+zz,.04+rand()*.16,.035,.12,ice?pick(frost):pick(rock),4)
  }
  if(!n){
   for(const s of [-1,1]){
    for(let i=0;i<24;i++){
     const x=s*(3+rand()*20),d=8+rand()*13
     if(reserved(x,d)||Math.abs(d-13)<2.7)continue
     const blooms=pick(['#ffe56a','#f3fbf0','#ee854a'])
     for(let j=0;j<9;j++){
      const u=x+rand()*1.7,v=d+rand()*1.5,h=.09+rand()*.15
      tri(V(u,y,v),V(u+.047,y,v),V(u+.04,y+h,v),pines[2])
      lump(u+.04,y+h,v,.065,.053,.061,blooms,4)
     }
    }
    for(let i=0;i<15;i++){
     const x=s*(13+rand()*12),d=i<9?1.1+rand()*3:edgeAt(n,x)-1
     if(!reserved(x,d))tree(x,y,z+d,2.4+rand()*5)
    }
   }
  }
  flush()
  const x=n===levels?-1.42:-2.95
  post(x,y,z+1.74,n===levels?4:2.5,.047,'#30283a')
  const h=y+(n===levels?4:2.48)
  tri(V(x,h,z+1.74),V(x,h-.83,z+1.74),V(x+1.36,h-.38,z+1.55),'#ff4321',1.65)
  if(n<levels){
   for(const side of [-1,1])post(side*.74,y,wall(n,y,side*.74)+.38,.83,.064,'#f97023')
  }
  flush()
 }
 const beacons=lookouts.map(({n,x})=>{
  const y=n*pitch,z=landing(n)+2
  for(let i=0;i<4;i++)lump(x,y+.15+i*.22,z,.49-i*.068,.25,.39-i*.06,i===2?'#ffc13a':'#49445a',7,.74)
  flush()
  const m=new T.Mesh(new T.OctahedronGeometry(.23),new T.MeshBasicMaterial({color:0xffdc43}))
  m.position.set(x,y+1.27,z);scene.add(m);return m
 })
 const birds=[]
 for(let j=0;j<7;j++){
  const m=new T.Mesh(new T.ConeGeometry(.31,2.4,3),new T.MeshBasicMaterial({color:0x302846}))
  m.rotation.z=pi/2;scene.add(m);birds.push(m)
 }
 const count=410,points=new Float32Array(count*3)
 for(let i=0;i<points.length;i++)points[i]=rand()*25-12.5
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(points,3))
 const dust=new T.Points(geometry,new T.PointsMaterial({color:0xfff0bb,size:.027,transparent:true,opacity:.75,depthWrite:false}));scene.add(dust)
 const stormColor=new T.Color(0x889bbc)
 let previous=0
 return (camera,time,weather=0,stamps=0,storm=0,reduced=false,player)=>{
  sky.material.uniforms.storm.value=storm
  scene.fog.density=.00295+storm*.043
  scene.fog.color.setHex(0xebbda8).lerp(stormColor,storm)
  dust.material.color.setHex(storm>0?0xeaf6ff:0xfff0bb)
  beacons.forEach((m,i)=>{
   m.rotation.y=time*1.66;m.position.y=lookouts[i].n*pitch+1.29+.09*Math.sin(time*3)
   m.material.color.set(stamps&(1<<i)?0x56ffda:0xffdc43)
  })
  const motion=Math.min(6,60*(time-previous));previous=time
  dust.material.size=storm*.07+(weather===-1?.061:camera.position.y>89?.048:.027)
  stream(camera.position.y)
  for(const mesh of bands.get(player.n)||[]){
   const q=mesh.userData.weak
   if(!q)continue
   const shaking=player.hold===q&&player.mode==='cling'
   const drop=player.broken===q?player.clock:0
   const tremor=shaking&&!reduced?.018+.06*player.clock/looseLimit(player.n):0
   mesh.position.set(tremor*Math.sin(time*41),-5*drop*drop,drop*1.4)
  }
  // Keep the distant skyline around the current ridge, independently of the local cliffs.
  const lift=Math.max(0,camera.position.y-65)
  for(const ridge of ridges){
   ridge.position.set(0,lift-(ridge===lake?47:0),-lift*.39)
   ridge.rotation.y=lift*.00041
  }
  sky.material.uniforms.night.value=Math.pow(Math.sin(Math.PI*camera.position.y/3000),4)
  sky.position.copy(camera.position)
  birds.forEach((m,i)=>{
   let t=time*.095+i*.08
   m.position.set(Math.cos(t)*36,60+lift+i*1.6+10*Math.sin(t*.8),Math.sin(t)*32+14-lift*.39)
   m.rotation.y=-t-pi/2;m.rotation.x=.4*Math.sin(time*2+i)
  })
  dust.position.copy(camera.position)
  for(let i=0;i<count;i++){
   const k=i*3
   points[k]=((points[k]+12.5+(reduced?.012:storm*.14+(weather===-1?.103:.017))*motion)%25)-12.5
   points[k+1]=((points[k+1]+37.5-motion*(reduced?.008:storm*.085+(camera.position.y>78?.026:.006)))%25)-12.5
  }
  geometry.attributes.position.needsUpdate=true
 }
}
