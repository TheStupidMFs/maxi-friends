import {nearBranch} from './routes.js?v=br3'
import * as T from '../three.js'
import {batch,texture,unlit} from './model.js?v=br3'

// A distant painted horizon and a near row of palms give the boulevard depth.
export function sunset(scene,route,lit,rand){
 const sky=new T.Mesh(new T.SphereGeometry(192,32,20),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 dir;void main(){
   dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  }`,
  fragmentShader:`varying vec3 dir;void main(){
   vec3 d=normalize(dir);
   float v=max(0.,d.y);
   vec3 c=mix(vec3(1.,.43,.13),vec3(.91,.07,.21),smoothstep(.00,.16,v));
   c=mix(c,vec3(.22,.032,.39),smoothstep(.14,.44,v));
   c=mix(c,vec3(.029,.016,.177),smoothstep(.36,.8,v));
   float sun=distance(d,normalize(vec3(.044,.244,-1.)));
   c+=vec3(1.,.28,.027)*exp(-sun*7.);
   if(sun<.094 && (v>.24||mod(v,.015)>.003))c=vec3(1.,.92,.49);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`
 }))
 sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky)
 const ridge=batch(),foliage=batch(),signs=batch()
 for(let i=0;i<36;i++){
  const a=i*Math.PI/18
  ridge.ball(i%2?0x533060:0x392057,-60+268*Math.cos(a),-2,274*Math.sin(a),55,18+rand()*24,46)
 }
 ridge.ball(0x492855,0,-4,-226,102,34,24)
 ridge.mesh(scene,new T.MeshBasicMaterial({vertexColors:true,fog:false}))
 const hill=texture(1536,192,c=>{
  c.fillStyle='#fff9da';c.font='1000 169px Arial';c.textAlign='center'
  c.fillText('HOLLYWOOD',768,166,1430)
 })
 const letters=new T.Mesh(new T.PlaneGeometry(96,12.3),new T.MeshBasicMaterial({map:hill,transparent:true,alphaTest:.28,fog:false}))
 letters.position.set(0,32.2,-202);scene.add(letters)
 const atlas=texture(1024,1024,c=>{
  const names=['MAXI CINEMA','★  SUNSET  ★','RC MOTORS','F O O L Y','VINE STREET','STUDIO 09','BOX OFFICE','★  MAXI  ★']
  names.forEach((s,i)=>{
   c.save();c.translate(0,128*i)
   c.fillStyle=['#33184d','#af1358','#293072','#331733'][i%4];c.fillRect(0,0,1024,128)
   c.shadowBlur=11;c.shadowColor='#ff4d4a'
   c.fillStyle=i%3?'#fff8bc':'#ffdf3c';c.font='italic 1000 84px Arial';c.textAlign='center';c.fillText(s,512,94,894)
   for(const y of [9,118])for(let x=12;x<1024;x+=25){
    c.beginPath();c.arc(x,y,5,0,7);c.fill()
   }
   c.restore()
  })
 })
 const pos=(s,x,y)=>{const p=route.at(s,x);return [p.x,y,p.z]}
 for(let side of [-1,1])for(let i=0;i<40;i++){
  const s=(i+.4)*route.length/40
  const p=route.at(s,side*11.6),h=10+rand()*10
  const point=(x,y,z)=>[p.x+x*Math.cos(p.a)-z*Math.sin(p.a),y,p.z+x*Math.sin(p.a)+z*Math.cos(p.a)]
  if(nearBranch(route,p.x,p.z,3.9))continue
  const peak=point(side*(rand()-.5)*2,h,0)
  lit.rod(0x391c39,point(0,0,0),peak,.45,.24)
  for(let j=0;j<11;j++){
   const a=j*2.4,sag=j%3*1.28
   const tip=(d,y,w)=>[peak[0]+d*Math.cos(a)-w*Math.sin(a),h+y,peak[2]+d*Math.sin(a)+w*Math.cos(a)]
   const col=[0x1d203b,0x2f2442,0x39284d][j%3]
   for(let k=0;k<7;k++){
    const leaf=(t,w)=>tip(5.4*t,Math.sin(t*3)*1.9-t*sag,w)
    const n=k/7,z=(k+1)/7,w=.73*Math.sin(n*3.1)+.15
    foliage.quad(col,leaf(n,0),leaf(n,-w),leaf(z,-w*.79),leaf(z,0))
    foliage.quad(col,leaf(n,0),leaf(n,w),leaf(z,w*.79),leaf(z,0))
   }
  }
  // Brass-edged pavement stars.
  for(const offset of [0,5,10,15]){
   const middle=pos(s+offset,side*9.35,.265)
   for(let j=0;j<5;j++){
    const ray=(a,r)=>pos(s+offset+Math.sin(a)*r,side*9.35+Math.cos(a)*r,.27)
    const a=j*Math.PI*.4
    lit.quad(0xff8b89,middle,ray(a-.628,.57),ray(a,1.45),ray(a+.628,.57))
   }
  }
  if(i>4&&i%6===2)continue
  const tall=6+Math.floor(rand()*7)
  const box=(c,x,y,z,w,h,d)=>lit.box(c,...point(x*side,y,z),w,h,d,0,-p.a)
  const [cx,,cz]=point(10*side,0,0)
  if(nearBranch(route,cx,cz,12)||route.map.some((m,n)=>n%5===0&&Math.hypot(m.x-cx,m.y+cz)<21))continue
  box([0x713460,0x4b2959,0x312451,0x302139][i%4],10,tall/2,0,9,tall,19)
  box(0x21183d,5.3,2,0,.5,4,18)
  for(let j=-3;j<=3;j++)box(j%2?0xffaa71:0x9e417c,5,2,j*2.5,.15,2.9,2)
  box(0xffb030,5.2,tall,0,.7,.19,19.3)
  box(0x301735,4.2,5,0,3.1,2.55,19.2)
  const face=(k,y)=>point(side*2.59,y,k*side*9.47)
  const row=(i+(side>0?4:0))%8
  signs.quad(0xffffff,face(-1,3.82),face(1,3.82),face(1,6.16),face(-1,6.16),[0,.876-row/8,1,.999-row/8])
 }
 foliage.mesh(scene,unlit)
 signs.mesh(scene,new T.MeshBasicMaterial({map:atlas,vertexColors:true,side:T.DoubleSide}))
 for(let j=0;j<12;j++){
  const s=route.length*.574+3.2*j,a=route.at(s)
  for(const side of [-1,1])lit.box(0x3c244a,...pos(s,side*8.6,3.85),1.18,8,.55,0,-a.a)
  lit.box(0x261933,a.x,8,a.z,18.4,.66,1.28,0,-a.a)
  lit.box(j%2?0xff3b90:0xffdc58,a.x,7.65,a.z,16,.14,.38,0,-a.a)
 }
}
