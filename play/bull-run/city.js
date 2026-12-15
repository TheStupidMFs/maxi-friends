import {nearBranch} from './routes.js?v=br3'
import {sunset} from './sunset.js?v=br3'
import * as T from '../three.js'
import {batch,texture,group,unlit} from './model.js?v=br3'
import {route as ny,half} from './motor.js?v=br3'
const white=0xffffff
const paints=[0xff1461,0xa440ff,0x23dcff,0xff9828,0x345aff,0xff3364]
function rng(){
 let seed=1604
 return ()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
}
// One atlas keeps storefronts, marquees and office towers in a single draw.
function facades(){
 const rand=rng()
 return texture(2048,2048,c=>{
  for(let i=0;i<16;i++){
   c.save();c.translate(i%4*512,Math.floor(i/4)*512)
   const color='#'+paints[i%6].toString(16).padStart(6,'0')
   c.fillStyle='#0b1029';c.fillRect(0,0,512,512)
   const text=(s,y,h,fill='#fff')=>{
    c.font='italic 1000 '+h+'px Arial, sans-serif'
    c.fillStyle=fill;c.textAlign='center';c.fillText(s,256,y,464)
   }
   if(i<4){
    for(let j=0;j<22;j++)for(let k=0;k<14;k++){
     c.fillStyle=rand()>.55?['#6063ae','#628ac8','#efc199','#aa8aff'][i]:'#202852'
     c.globalAlpha=.2+rand()*.72
     c.fillRect(3+36*k,5+23*j,32,14)
    }
    c.globalAlpha=1
    for(let k=0;k<14;k+=3){c.fillStyle='#111431';c.fillRect(k*36,0,4,512)}
   }else{
    const bg=c.createLinearGradient(0,0,460,512)
    bg.addColorStop(0,color);bg.addColorStop(1,'#120658')
    c.fillStyle=bg;c.fillRect(0,0,512,512)
    c.beginPath();c.rect(0,0,512,512);c.clip()
    for(let j=0;j<28;j++){
     c.fillStyle='rgba(15,0,55,.16)'
     c.beginPath();c.moveTo(256,256);c.arc(256,256,410,j*.225,j*.225+.11);c.fill()
    }
    if(i===5||i===10){
     let v=365
     for(let j=0;j<25;j++){
      const last=v;v+=rand()*115-64
      c.fillStyle=v>last?'#ff2830':'#38ffd7'
      c.fillRect(j*22,Math.min(last,v),15,Math.abs(last-v)+3);c.fillRect(j*22+7,v-56,2,125)
     }
    }
    const [tag,main,sub]=[
     ['T I M E S','NYC','S Q U A R E'],['THE FLOOR','MAXI','M A R K E T S'],
     ['M F   R A C I N G','09','SATOSHI'],['N E W  Y O R K','42nd','BROADWAY'],
     ['R C   S E R I E S','BULL','R U N'],['WEST SIDE','★','HOLLYWOOD'],
     ['24 / 7','₿','BITCOIN'],['MAXI MART','OPEN','ALL NIGHT'],
     ['STUPID','MFs','R A C I N G'],['MIDTOWN','LIVE','MAXI FM'],
     ['T I M E S','S Q','7th AVE'],['PIT LANE','>>>','FULL SPEED']
    ][i-4]
    c.shadowBlur=14;c.shadowColor='#09012e'
    text(tag,95,50);text(main,350,278);text(sub,453,60,i%2?'#ffff67':'#ffffff')
    c.shadowBlur=0;c.fillStyle='#00042d33'
    for(let j=0;j<512;j+=5)c.fillRect(0,j,512,2)
    c.strokeStyle=color;c.lineWidth=13;c.strokeRect(2,2,508,508)
   }
   c.restore()
  }
 })
}
const survey=route=>(s,x,y)=>{const p=route.at(s,x);return [p.x,y,p.z]}
function road(scene,route){
 const pt=survey(route)
 const b=batch(),n=Math.ceil(route.length)
 for(let j=0;j<n;j++){
  const s=j*route.length/n,t=(j+1)*route.length/n
  b.quad(white,pt(s,-half,0),pt(s,half,0),pt(t,half,0),pt(t,-half,0),[-half,s,half,t])
 }
 const mat=new T.ShaderMaterial({
  uniforms:{west:{value:route.west}},
  vertexShader:`varying vec2 coord;
  void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform bool west;varying vec2 coord;
  float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
  void main(){
   float x=coord.x,s=coord.y,y=abs(x);
   float grit=hash(floor(coord*vec2(24.,70.)));
   float ripple=hash(floor(vec2(x*1.8,s*30.)));
   float u=x+.15*ripple+.06*grit+.075*sin(s*7.+x*5.);
   float a=.5+.5*cos(u*2.48+.33*sin(.3*s));
   float b=.5+.5*sin(s*.175+u*.87);
   vec3 neon=mix(vec3(.005,.32,.78),vec3(.88,.014,.22),smoothstep(-.4,.42,sin(x*.74+s*.052)));
   float sheen=(.13+.85*pow(a,5.)+.32*pow(b,5.))*(.05+grit*.35+.25*ripple)*(.22+.92*b*b);
   vec3 col=vec3(.012,.016,.039)+grit*.014+neon*(sheen*(.42+y*.115)+.67*exp((y-7.6)*2.8));
   if(west)col=col*.59+vec3(.09,.021,.033)*(.52+grit*.4+sheen*1.5);
   float line=1.-smoothstep(.054,.075,abs(y-2.54));
   if(mod(s,6.)<2.8)col+=vec3(.45,.48,.6)*line;
   if(abs(y-6.82)<.085)col+=vec3(.85,.65,.17);
   if(abs(mod(s+5.,108.)-10.)<1.9&&mod(x+10.,1.35)<.7)col+=vec3(.32,.33,.4);
   if(s<1.4)col=vec3(.018+.84*mod(floor((x+7.6)/.7)+floor(s/.7),2.));
   float d=gl_FragCoord.z/gl_FragCoord.w;
   gl_FragColor=vec4(mix(col,west?vec3(.34,.089,.15):vec3(.043,.045,.17),1.-exp(-.000135*d*d)),1.);
   #include <colorspace_fragment>
  }`
 })
 b.mesh(scene,mat)
}
export function city(scene,route=ny){
 const pt=survey(route)
 scene.background=new T.Color(0x242059);scene.fog=new T.FogExp2(0x373978,.011)
 const rand=rng(),lit=batch(),sign=batch(),stuff=batch()
 const billboard=(tile,p,q,h,t,tint=white)=>{
  const u=tile%4*.25,v=.75-Math.floor(tile/4)*.25
  const at=(a,y)=>[a[0],y,a[2]]
  sign.quad(tint,at(p,h),at(q,h),at(q,t),at(p,t),[u+.002,v+.002,u+.248,v+.248])
 }
 road(scene,route)
 lit.box(0x111431,80,-.42,0,710,.76,710)
 if(route.west){
  scene.fog=new T.FogExp2(0xb34d78,.008)
  sunset(scene,route,lit,rand)
 }else for(let i=0;i<48;i++){
  const a=i*Math.PI/24,b=(i+1)*Math.PI/24
  const skyline=d=>[85+264*Math.cos(d),0,264*Math.sin(d)]
  for(let j=0;j<2+i%3;j++)billboard(i%4,skyline(a),skyline(b),j*39,(j+1)*39)
 }
 for(let side of [-1,1]){
  const N=Math.ceil(route.length/2)
  for(let i=0;i<N;i++){
   const s=i*route.length/N,t=(i+1)*route.length/N
   function ribbon(a,b,h,j,col){
    lit.quad(col,pt(s,a*side,h),pt(t,a*side,h),pt(t,b*side,j),pt(s,b*side,j))
   }
   const edge=route.at(s,side*half)
   if(nearBranch(route,edge.x,edge.z,1.7))continue
   ribbon(half,half,0,.62,i%2?0x252046:0x4d4983)
   ribbon(half,half,.45,.55,side>0?0xff398a:0x45efff)
   ribbon(half,half+.3,.62,.64,i%3?0xece7ff:0xff4074)
   ribbon(half+.3,half+13,.23,.23,0x272841)
   if(i%3===0&&Math.abs(route.at(s).k)>.012&&side*route.at(s).k<0){
    for(const dir of [-1,1])lit.rod(0xffeb42,pt(s-.78,8*side,1.35+dir*.57),pt(s,8*side,1.35),.14,.14,4)
   }
  }
  if(route.west)continue
  for(let j=0;j<49;j++){
   const s=(j+.26)*route.length/49
   const x=(17+rand()*4)*side
   const p=route.at(s,x),w=7+rand()*4,h=26+Math.floor(rand()*67)
   const point=(dx,dz)=>[p.x+dx*Math.cos(p.a)-dz*Math.sin(p.a),0,p.z+dx*Math.sin(p.a)+dz*Math.cos(p.a)]
   const facade=[point(0,side*w),point(0,-side*w),point(17*side,-side*w),point(17*side,side*w)]
   const [cx,,cz]=point(8*side,0)
   if(!nearBranch(route,cx,cz,14)&&!facade.some(f=>route.map.some((m,k)=>k%6===0&&Math.hypot(m.x-f[0],m.y+f[2])<10))){
    for(let k=0;k<4;k++){
     const a=facade[k],b=facade[(k+1)%4]
     for(let top=0;top<h;top+=30)billboard((j+k)%4,a,b,top,Math.min(top+30,h),k?0x888cb4:0xd2caff)
     lit.rod(paints[(j+k)%6],[a[0],0,a[2]],[a[0],h,a[2]],.12,.12,4)
    }
    billboard(4+Math.floor(rand()*12),point(-side,-side*w*.93),point(-side,side*w*.93),4.2,17+rand()*11)
    if(j%3!==1)billboard(4+Math.floor(rand()*12),point(8*side-8,w+.4),point(8*side+8,w+.4),7,28)
    if(j%2)billboard(4+j%12,point(-side*1.4,-side*w*.7),point(-side*1.4,side*w*.7),29,44)
   }
   const lamp=route.at(s,side*10.8)
   if(nearBranch(route,lamp.x,lamp.z,10))continue
   const cube=(b,c,x,y,z,w,h,d)=>{
    const k=1.63
    b.box(c,lamp.x+k*(x*Math.cos(lamp.a)-z*Math.sin(lamp.a)),k*y,lamp.z+k*(x*Math.sin(lamp.a)+z*Math.cos(lamp.a)),k*w,k*h,k*d,0,-lamp.a)
   }
   cube(lit,0x232745,0,4,0,.2,8,.2);cube(lit,0x8c8baf,-side*1.6,8,0,3.4,.11,.14)
   cube(lit,0xfff3c1,-side*2.94,7.86,0,1.4,.21,.57)
   if(j%4===1){
    cube(stuff,0xffad06,side*2.3,1.04,4,3.6,1.48,8.6)
    cube(lit,0x151632,side*2.3,2.2,4,3.22,1.07,4.76)
    cube(stuff,0xffb808,side*2.3,2.8,4,3.4,.24,4.8)
    cube(lit,0xfffb9e,side*2.3,3.18,4,1.38,.58,.78)
    for(let k of [-1,1]){
     cube(lit,0xfffcce,side*2.3+k*1.08,1.26,8.33,.82,.4,.08)
     cube(lit,0x101025,side*.56,.76,4+k*2.75,.45,1.38,1.4)
    }
   }
  }
 }
 // Broadway's tall stacked screens terminate the view down the starting straight.
 if(!route.west)for(let [s,x] of [[104,-18],[236,-19],[421,21],[642,-21],[787,-20]]){
  const p=route.at(s,x)
  if(nearBranch(route,p.x,p.z,11))continue
  lit.box(0x0f102e,p.x,39,p.z,14,78,14,0,-p.a)
  for(let j=0;j<4;j++){
   const at=d=>[p.x+d*Math.cos(p.a)-7.1*Math.sin(p.a),0,p.z+d*Math.sin(p.a)+7.1*Math.cos(p.a)]
   billboard([4,8,10,6][j],at(-6.85),at(6.85),3+j*17,19+j*17)
  }
 }
 if(!route.west)sign.mesh(scene,new T.MeshBasicMaterial({vertexColors:true,map:facades(),side:T.DoubleSide}))
 archway(scene)
 lit.mesh(scene,unlit);if(!route.west)stuff.mesh(scene)
}
function archway(scene){
 const frame=batch()
 for(const k of [-1,1]){
  frame.box(0x10132e,k*8.5,4,0,1.4,8,1.15)
  frame.box(0xffd811,k*8.5,4,.59,.22,8,.1)
 }
 const arch=texture(1024,192,c=>{
  c.fillStyle='#130f2d';c.fillRect(0,0,1024,192)
  c.fillStyle='#ffda0c'
  for(let x of [0,864])for(let i=0;i<5;i++)for(let j=0;j<6;j++)if((i+j)%2)c.fillRect(x+i*32,j*32,32,32)
  c.font='italic 1000 138px Arial';c.textAlign='center';c.fillText('BULL RUN',512,146,635)
 })
 const a=new T.Mesh(new T.PlaneGeometry(19,3.55),new T.MeshBasicMaterial({map:arch,side:T.DoubleSide}))
 a.position.y=7.8;scene.add(a);a.name="start"
 for(const y of [6,9.65])frame.box(0xffe342,0,y,0,19,.12,.36)
 frame.mesh(a,unlit).position.y=-7.8
}
export function furniture(scene,hazards,route=ny){
 const b=batch(),root=group(scene)
 for(const {kind,s,x,w} of hazards){
  const p=route.at(s,x)
  const at=(dx,y,d)=>[p.x+dx*Math.cos(p.a)+d*Math.sin(p.a),y,p.z+dx*Math.sin(p.a)-d*Math.cos(p.a)]
  if(kind==='ramp'||kind==='pad'){
   const ramp=kind==='ramp',h=ramp?.66:0,col=ramp?0xffba19:0x00f9ef
   const v=(a,d)=>at(a,.055+h*(d+4)/4,d)
   b.quad(ramp?0x8f3926:0x01639c,v(-w,-4),v(w,-4),v(w,0),v(-w,0))
   for(const k of [-1,1]){
    b.quad(col,v(k*w,-4),v(k*(w-.22),-4),v(k*(w-.22),0),v(k*w,0))
    for(let j=-4;j<0;j++){
     const z=j+.04,top=(a,d)=>{const t=v(a,d);t[1]+=.018;return t}
     b.quad(col,top(k*(w-.44),z),top(0,z+.52),top(0,z+.91),top(k*(w-.44),z+.39))
    }
   }
  }else{
   const color=kind==='bear'?0xff2266:kind==='gate'?0xff3921:0xff602a
   b.box(0x17142a,p.x,.56,p.z,w*1.6,1.12,.76,0,-p.a)
   for(let y of [.18,.97])b.box(color,p.x,y,p.z,w*1.62,.26,.81,0,-p.a)
   for(let i=-3;i<=3;i++)b.quad(i%2?color:white,at(i*.46-.28,.31,-.41),at(i*.46+.13,.31,-.41),at(i*.46+.38,.84,-.41),at(i*.46-.03,.84,-.41))
   if(kind==='bear'){
    b.ball(0x9a2441,...at(0,1.85,0),1.12,.96,.65)
    for(let i of [-1,1]){
     b.ball(0xff3260,...at(i*.82,2.56,0),.42,.4,.3)
     b.ball(white,...at(i*.39,2,-.6),.14,.11,.1)
    }
    b.ball(0x240f27,...at(0,1.64,-.59),.32,.21,.2)
   }
  }
 }
 const obj=b.mesh(root,unlit)
 return ()=>{obj.geometry.dispose();root.removeFromParent()}
}
