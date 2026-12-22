const $=s=>document.querySelector(s)
const card=$('#card'),front=$('#front'),back=$('#back'),holder=$('#holder')
const logo=new Image()
logo.src='/assets/maxi-wordmark.svg'
let photo,identity
export async function prepare(person){
 identity=person
 const src=person.image
 if(/^(data:image\/(?:jpeg|png|webp|gif);base64,|\/assets\/|https:\/\/)/i.test(src)){
  const img=new Image()
  img.crossOrigin='anonymous'
  img.referrerPolicy='no-referrer'
  img.src=src
  await Promise.race([img.decode().then(()=>photo=img).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,3000))])
 }
 await logo.decode()
}
const ink='#101d45',blue='#1438aa'
const tau=2*Math.PI
function draw(canvas,tier,level,reverse,preview,count){
 const c=canvas.getContext('2d')
 c.clearRect(0,0,canvas.width,canvas.height)
 c.save();c.scale(1.6,1.6)
 const rect=(x,y,w,h,r,fill,line,lw=1)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(line){c.lineWidth=lw;c.strokeStyle=line;c.stroke()}}
 const gradient=(x,y,w,h,colors)=>{const g=c.createLinearGradient(x,y,w,h);colors.forEach((s,j)=>g.addColorStop(j/(colors.length-1),s));return g}
 const circle=(x,y,r,fill,line,lw=1)=>{c.beginPath();c.arc(x,y,r,0,tau);if(fill){c.fillStyle=fill;c.fill()}if(line){c.lineWidth=lw;c.strokeStyle=line;c.stroke()}}
 const path=(pts,color,width,fill)=>{c.beginPath();for(const p of pts)c.lineTo(...p);if(fill){c.fillStyle=fill;c.fill()}c.strokeStyle=color;c.lineWidth=width;c.stroke()}
 const text=(label,x,y,size,weight=700,fill=ink,track=0,font='Arial')=>{c.fillStyle=fill;c.font=weight+' '+size+'px '+font;c.letterSpacing=track+'px';c.fillText(label,x,y,x===61||x===66?462:880)}
 const metal=gradient(0,0,950,690,['#b77821','#f4cb67','#fff3b4','#f6ce6c','#da9735','#f8d881','#ffeec5','#ca8730'])
 const foil=gradient(585,130,920,492,['#4c40b1','#82e8f6','#e3ffd7','#ffc29e','#b6a2ff','#a2f9ff','#ffec9f','#8167d3'])
 const tone=level===4?foil:metal
 const dark=level===4||level===0
 const writing=dark?'#ffebae':ink
 const enamel=gradient(0,0,900,600,level===4?['#070e35','#1f2b52','#06123e','#1d3468','#050d2d']:['#092387','#1f53e7','#153db8','#071860'])
 rect(0,0,1000,625,50,dark?enamel:metal)
 c.clip()
 for(let i=0;i<1250;i++){
  c.fillStyle=i%3?'#ffffff0d':'#200f0009';c.fillRect(0,i/2,1000,.6)
 }
 for(let j=0;j<74;j++){
  const pts=[]
  for(let k=-1;k<112;k++)pts.push([k*10,272+265*Math.sin(k*.042+j*.013)+j*4])
  path(pts,dark?'#fff8b117':'#89511232',1.2)
 }
 for(let j=0;j<48;j++){
  const pts=[]
  for(let k=0;k<110;k++)pts.push([k*10,133+184*Math.cos(k*.046-j*.014)+j*5])
  path(pts,dark?'#a9d8ff1f':'#ffface61',1)
 }
 rect(3,3,994,619,48,null,'#523f236e',6)
 rect(6,6,988,613,45,null,'#fffdd692',3)
 rect(19,19,962,587,34,null,writing,1.5)
 if(level>=2)rect(25,25,950,575,30,null,writing,1)
 function brand(x,y){
  const mark=document.createElement('canvas');mark.width=560;mark.height=200
  const m=mark.getContext('2d');m.drawImage(logo,0,0,560,196);m.globalCompositeOperation='source-in';m.fillStyle=writing;m.fillRect(0,0,560,200)
  c.drawImage(mark,x,y,216,77);if(level||tier.label==='MAXI+')text('+',x+211,y+52,69,900,writing)
 }
 if(reverse){
  rect(0,65,1000,91,0,ink)
  text('MAXI FRIENDS    /    MEMBERSHIP',60,122,27,700,'#ffe299',2)
  text(tier.title,60,255,58,800,writing,-2)
  text(preview?'Sample card · '+tier.range:count?'Stupid MFs verified · '+count:'Maxi Friends community',62,327,32,700,writing)
  text(count+' business license'+(count===1?'':'s'),62,381,32,700,writing)
  text(preview?'View your membership to see your current benefits.':'Manage your card at maxifriends.com/membership',62,462,25,600,writing)
  rect(60,500,880,1,0,writing);text(preview?'PREVIEW   •   NO ACCESS VALUE':'MEMBER CARD   •   MAXI FRIENDS',62,556,20,700,writing,2)
  text('MAXI',802,559,36,900,writing,-1)
  c.restore();return
 }
 brand(59,54)
 text('MEMBER CARD',66,164,21,700,writing,4)
 c.textAlign='right';text(tier.stamp,935,85,23,800,writing,3);c.textAlign='left'
 // Etched security rosette, aligned to the avatar.
 const X=751,Y=321,R=level===0?148:166+level*5
 circle(X,Y,R+13,dark?'#ffffff11':'#fff2b762',writing,1.5)
 for(let ring=0;ring<22+level*4;ring++){
  const pts=[]
  for(let j=0;j<=780;j++){
   const a=tau*j/780,r=R-14+17*Math.cos(a*(16+level*2)+ring*.21)-ring*.65
   pts.push([X+r*Math.cos(a),Y+r*Math.sin(a)])
  }
  path(pts,dark?'#ffe38bbb':'#6f40009e',1.15)
 }
 circle(X,Y,R-32,ink,writing,1)
 circle(X,Y,R-35,null,level>=2?foil:metal,6)
 for(let j=0;j<90;j++){
  c.save();c.translate(X,Y);c.rotate(j*tau/90);rect(-1,R-48,2,j%5?5:9,1,tone);c.restore()
 }
 const rad=R-55
 circle(X,Y,rad+2,null,'#fff3bc',3)
 c.save();circle(X,Y,rad,'#ffdd50');c.clip()
 if(photo){
  const w=photo.naturalWidth,h=photo.naturalHeight,n=Math.min(w,h)
  c.drawImage(photo,(w-n)/2,(h-n)/2,n,n,X-rad,Y-rad,rad*2,rad*2)
 }else{
  c.textAlign='center'
  text(Array.from(identity.name)[0].toUpperCase(),X,Y+44,126,900,ink)
 }
 c.restore()
 if(level>=2){
  c.save();c.translate(X,Y+R-35);c.rotate(-.095)
  rect(-93,-24,186,48,24,blue,ink,3)
  c.fillStyle=level===4?'#abf5ff':'#ffde67'
  const stars=level===4?5:level
  for(let j=0;j<stars;j++){
   c.beginPath()
   for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,r=k%2?7:16;c.lineTo((j-(stars-1)/2)*33+Math.cos(a)*r,Math.sin(a)*r)}
   c.fill()
  }
  c.restore()
 }
 if(level>=3)for(const [x,y,s] of [[549,224,25],[918,427,34],[582,456,14],[929,192,13]]){
  c.save();c.translate(x,y);c.scale(s,s);c.beginPath();c.moveTo(0,-1.5);c.quadraticCurveTo(.08,-.12,1,0);c.quadraticCurveTo(.08,.12,0,1.5);c.quadraticCurveTo(-.08,.12,-1,0);c.quadraticCurveTo(-.08,-.12,0,-1.5);c.fillStyle='#fffef5';c.fill();c.restore()
 }
 // Foil chip with an inset MAXI monogram.
 const chip=gradient(68,215,180,313,['#e9afe3','#c5f4ff','#ffe8a0','#b5abf4','#e7fcff'])
 rect(65,225,122,90,16,chip,'#634511',2)
 rect(99,242,54,56,11,null,ink,1.4)
 for(let j=0;j<3;j++)for(const a of [65,153])rect(a,250+j*18,34,1,0,ink)
 for(const a of [111,141]){rect(a,226,1,16,0,ink);rect(a,298,1,16,0,ink)}
 text('M',111,281,34,900,ink,-1)
 for(let j=0;j<4;j++){c.beginPath();c.arc(185,270,28+j*10,-.65,.65);c.strokeStyle=writing;c.lineWidth=4;c.lineCap='round';c.stroke()}
 text(identity.name,61,435,identity.name.length>13?53:83,800,writing,-2)
 text(identity.handle,66,477,29,500,writing)
 rect(66,512,868,1,0,writing)
 text('MF   /   '+identity.number,66,568,27,700,writing,3,'monospace')
 c.textAlign='right';text(preview?'PREVIEW    •    MAXI FRIENDS':'MAXI FRIENDS',934,566,20,700,writing,2)
 c.restore()
}
export function paint(tier,level,preview,count){
 reset()
 card.classList.remove('flip')
 card.setAttribute('aria-pressed','false')
 draw(front,tier,level,false,preview,count)
 draw(back,tier,level,true,preview,count)
 card.setAttribute('aria-label','Flip '+tier.title+(preview?' preview':'')+' card')
}
function flip(){
 reset()
 card.setAttribute('aria-pressed',String(card.classList.toggle('flip')))
}
card.onclick=flip;$('#flip').onclick=flip
function reset(){card.classList.remove('moving');card.style.removeProperty('--rx');card.style.removeProperty('--ry')}
holder.onpointermove=ev=>{
 if(ev.pointerType!=='mouse'||card.classList.contains('flip')||matchMedia('(prefers-reduced-motion:reduce)').matches)return
 const r=holder.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width,y=(ev.clientY-r.top)/r.height
 card.classList.add('moving')
 for(const [key,value] of Object.entries({x:x*100+'%',y:y*100+'%',rx:(.5-y)*13+'deg',ry:(x-.5)*15+'deg'}))card.style.setProperty('--'+key,value)
}
holder.onpointerleave=holder.onpointercancel=reset
holder.onpointerup=e=>{if(e.pointerType!=='mouse')reset()}
export function cardImage(){
 const side=card.classList.contains('flip')?back:front
 return {side:side.id,src:side.toDataURL('image/png')}
}
