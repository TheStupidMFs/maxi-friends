// Rooftop overlooking the city. Each layer has the same pixel grid. Only the
// coffee steam, screen, lights and distant flyers need a fresh frame.
const days = [
 ['#ff957d','#ffcf9c','#ffeda2','#f3a381','#be6a76','#78416b','#493066','#ff7249','#fffade','#ffb940'],
 ['#54b9ff','#81deff','#efffcd','#74c5db','#5889b2','#3e5b93','#293974','#45cad5','#fffce6','#57e6cb'],
 ['#201256','#592ca1','#ff6595','#793fa2','#54278c','#281b61','#160f39','#ed527c','#ffeda9','#b675fe']
]
const ink='#161533',brown='#753744',gold='#ffcd31',paper='#fff7d8',mint='#65f4c8',hot='#fc4a43'
function brush(el) {
 const g=el.getContext('2d')
 function box(x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
 function line(x,y,u,v,c,d=1){
  const n=Math.max(1,Math.abs(x-u),Math.abs(y-v))
  for(let i=0;i<=n;i++)box(x+(u-x)*i/n,y+(v-y)*i/n,d,d,c)
 }
 function disk(x,y,r,c){
  for(let j=-r;j<=r;j++){
   const a=Math.round(Math.sqrt(r*r-j*j))
   box(x-a,y+j,2*a+1,1,c)
  }
 }
 function glow(x,y,r,c){
  const halo=g.createRadialGradient(x,y,0,x,y,r)
  halo.addColorStop(0,c+'af');halo.addColorStop(1,c+'00')
  box(x-r,y-r,2*r,2*r,halo)
 }
 function grad(y,h,colors){
  const blend=g.createLinearGradient(0,y,0,y+h)
  colors.forEach((c,k)=>blend.addColorStop(k/(colors.length-1),c))
  box(0,y,el.width,h,blend)
 }
 function sprite(x,y,rows,colors,mag=1){
  rows.forEach((row,j)=>[...row].forEach((key,i)=>{
   if(colors[key])box(x+i*mag,y+j*mag,mag,mag,colors[key])
  }))
 }
 return {g,box,line,disk,glow,grad,sprite}
}
export const period=hour=>hour>=5&&hour<12?0:hour>=12&&hour<18?1:2
export function rooftop(root){
 const sky=root.querySelector('.sky'), glass=root.querySelector('.glass')
 const art=document.createElement('canvas'), desk=document.createElement('canvas')
 const H=134
 let W=304,mode=0,x=0,pal=days[0],timer=0,onscreen=true
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function drawBackdrop(){
  const {g,box,line,disk,glow,grad}=brush(art)
  let seed=152
  const random=n=>{seed=(Math.imul(seed,48271)+37)>>>0;return Math.floor(n*seed/4294967296)}
  const [top,skyline,mist,far,hill,mid,near,rim,light]=pal
  grad(0,97,[top,skyline,mist])
  const sx=x-38,sy=[40,23,27][mode]
  if(mode===2){
   for(let k=0;k<118;k++)box(random(W),random(54),1,1,['#9857ec','#d7abff','#fff8dc'][random(3)])
  }
  glow(sx,sy,38,light)
  disk(sx,sy,mode===0?19:14,light)
  if(mode===2){disk(sx-6,sy-4,12,'#502d98');disk(sx-4,sy-5,11,'#502d98')}
  if(mode===0)for(let i=0;i<4;i++)box(sx-22,sy+4+i*4,43,1,'#ffb07a')
  function cloud(a,b,n){
   const c=['#fff0c3','#fcfff6','#9851b5'][mode]
   const base=['#ffc58d','#c9faff','#7839af'][mode]
   box(a,b,n,2,c);box(a+6,b-2,n-17,2,c);box(a+10,b-5,n-28,4,c)
   box(a+14,b-7,7,3,c);box(a-5,b+2,n+12,1,base)
   box(a+n+5,b-1,7,1,c);box(a-10,b+1,5,1,c)
  }
  cloud(-13,19,45);cloud(sx-36,sy+9,42);cloud(W-38,39,44)
  cloud(Math.floor(W*.35),9,34)
  // Far hills and hazy towers
  for(let i=0;i<W;i+=3){
   const y=Math.round(73+7*Math.cos(.053*i)+4*Math.sin(.095*i)+random(2))
   box(i,y,3,30,far)
  }
  for(let i=-6;i<W;){
   const w=5+random(12), y=64+random(22)
   box(i,y,w,34,hill);box(i+2,y-3,w-4,5,hill)
   if(random(3)===0)box(i+3,y-8,1,11,hill)
   i+=w+random(4)
  }
  for(let i=-5;i<W;){
   const w=11+random(14),y=78+random(21)
   box(i,y,w,112-y,mid);box(i+3,y-4,w-7,5,mid)
   box(i,y,w,1,rim);box(i+w-3,y,3,112-y,near)
   for(let j=i+2;j<i+w-4;j+=4)for(let k=y+4;k<110;k+=5)
    box(j,k,2,2,random(5)===1?light:near)
   i+=w+random(4)
  }
  // Slim spire, stepped ribs, antennas and warm windows
  const tx=x-54
  box(tx,40,1,26,near);box(tx-2,49,5,8,mid)
  box(tx-5,55,11,7,near);box(tx-9,60,19,43,near);box(tx-9,60,19,2,rim)
  for(let i=0;i<4;i++)box(tx-8+4*i,63,2,35,i===0?rim:mid)
  box(tx-1,39,3,2,hot)
  // Palm leaves are stepped silhouettes, with light along the tops.
  function palm(a,b,d,cap){
   for(let j=0;j<cap;j+=2){
    const u=a+d*(Math.sin(j*.05)*4+j*.11)
    box(u-2,b+j,4,2,near);box(u-2,b+j,1,2,mid)
   }
   for(const side of [-1,1])for(const [s,t] of [[6,-13],[15,-7],[21,2],[15,13],[7,17]]){
    for(let j=0;j<=s;j++){
     const u=j/s,k=t*u-23*u*(1-u)
     const px=a+side*j,py=b+k
     box(px,py,1,1+5*(1-u),near)
     if(j%3===0)box(px,py,1,7*(1-u),near)
     if(t===-7||t===-13)box(px,py,1,1,mid)
    }
   }
   disk(a,b+2,3,near)
  }
  palm(W-8,35,1,83);palm(W-22,65,1,53);palm(-4,62,-1,61)
  // Cable and festival bulbs in the corner
  for(let j=0;j<80;j++){
   const y=11-((j-35)**2)/94
   box(W-1-j,y,1,1,ink)
   if(j%10===2){
    box(W-2-j,y,2,4,ink);if(mode===2)glow(W-1-j,y+4,9,gold)
    box(W-2-j,y+3,3,3,mode===2?gold:paper);box(W-1-j,y+6,1,1,paper)
   }
  }
  // Tiled rooftop wall, string of city highlights
  box(0,104,W,30,ink);box(0,105,W,3,pal[9]);box(0,108,W,3,mid)
  box(0,111,W,23,near)
  for(let k=0;k<3;k++)for(let j=k%2*12-24;j<W;j+=25){
   box(j,114+7*k,24,6,mid);box(j+1,115+7*k,23,5,near)
   if(random(4)===0)box(j+8,116+7*k,8,1,mid)
  }
  // Quiet background behind text
  const haze=g.createLinearGradient(0,0,W*.57,0)
  const mistColor=['#ffc893','#8be0ff','#311773'][mode]
  haze.addColorStop(0,mistColor+'b9');haze.addColorStop(.5,mistColor+'8a');haze.addColorStop(1,mistColor+'00')
  box(0,0,W*.58,104,haze)
  // Padded red chair
  box(x-32,71,64,59,ink);box(x-29,66,58,59,ink);box(x-26,64,52,60,ink)
  box(x-30,73,60,56,'#972741');box(x-27,69,54,43,hot)
  box(x-28,73,3,34,'#ff8452');box(x+25,73,3,34,'#f43d45')
 }
 function drawDesk(){
  const {box,line,sprite}=brush(desk),edge=x-66
  box(edge,109,W,25,ink);box(edge+2,111,W,4,'#ffc961')
  box(edge+2,114,W,3,'#d47246');box(edge+2,119,W,15,'#914043')
  box(edge+6,120,W,2,brown);box(edge+3,119,3,17,'#f57e45')
  for(let i=edge+7;i<W;i+=15){box(i,119,2,16,ink);box(i+2,119,1,16,'#e06246')}
  box(x-53,111,80,2,brown)
  // The monitor changes with the scene
  const a=x-60
  box(a,82,45,29,ink);box(a+2,80,41,32,ink);box(a+2,82,41,27,'#b8bade')
  box(a+3,83,39,25,'#515283');box(a+4,84,37,22,ink)
  box(a+5,85,35,20,'#2c2351');box(a-3,109,52,5,ink);box(a-1,110,48,2,'#f2ddde')
  box(a+19,110,10,2,'#8185a9')
  if(mode===0){
   for(let i=0;i<3;i++)box(a+5,88+i*6,35,1,'#4b3563')
   ;[4,6,5,8,12,10,7,9,14,16].forEach((h,i,seq)=>{
    const col=h<seq[i-1]?'#ff736a':mint
    box(a+7+i*3,103-h,1,6,col);box(a+6+i*3,104-h,3,3,col)
   })
  }
  if(mode===2){
   sprite(a+15,88,['..yy.....yy..','...yy...yy...','..ppppppppp..','.ppppppppppp.','pp.wwpppww.pp','pp.wwpppww.pp','ppppppppppppp','p.ppppppppp.p','p.p.......p.p','...pp...pp...'],{p:'#ff6caa',w:paper,y:gold})
   for(const [u,v] of [[8,93],[34,89],[10,100],[31,98]])box(a+u,v,1,1,paper)
  }
  // MAXI diner mug and saucer
  const m=x+25
  box(m-3,109,28,4,ink);box(m-1,110,24,1,paper)
  box(m+14,94,10,12,ink);box(m+16,96,6,8,paper);box(m+16,98,4,4,ink)
  box(m,92,18,18,ink);box(m+1,94,16,13,'#b62c3c');box(m+2,94,13,11,hot)
  box(m-1,91,20,4,ink);box(m+1,92,16,2,paper)
  sprite(m+4,97,['yy.....yy','yyy...yyy','yyyy.yyyy','yy.yyy.yy','yy..y..yy','yy.....yy','yy.....yy'],{y:gold})
  if(mode===1){ // Movable mic on the desk
   line(x+23,109,x+15,86,ink,3);line(x+14,85,x+21,78,ink,3)
   box(x+12,75,11,12,ink);box(x+14,72,7,17,ink);box(x+14,75,7,8,'#706391')
   for(let j=0;j<3;j++)box(x+14,76+2*j,7,1,'#a8a1b7')
   box(x+16,85,3,2,hot)
  }
 }
 const b=brush(sky),f=brush(glass)
 function frame(){
  const t=reduced.matches?0:Math.floor(performance.now()/140)
  b.g.drawImage(art,0,0)
  f.g.clearRect(0,0,W,H);f.g.drawImage(desk,0,0)
  for(let j=0;j<3;j++){
   const i=(t+j*7)%23
   f.g.globalAlpha=.94-i/27
   for(let k=0;k<4;k++)f.box(x+29+4*j+2*Math.sin((i+k)*.55),89-i-k,2,2,paper)
  }
  f.g.globalAlpha=1
  // Distant birds at sunrise, a small airplane later, blinking stars at night.
  const a=(t+W*.44)%(W+60)-30
  if(mode===0){
   for(const [u,v] of [[a,20],[a-10,17],[a-15,23]]){
    const q=t%6<3?2:-1
    b.line(u,v,u-3,v-q,pal[6]);b.line(u,v,u+3,v-q,pal[6])
   }
   f.box(x-24,87,3,3,t%6<3?paper:mint)
  } else if(mode===1){
   b.box(a-32,15,30,1,'#ffffff80')
   b.sprite(a,12,['w..ww.....','ww..ww....','wwwwwwwww.','wwwwwwwwww','...ww.....','..ww......'],{w:paper})
   for(let i=0;i<15;i++){
    const h=Math.abs(Math.floor(Math.sin(t*.46+i*.4)*Math.cos(t*.24+i)*9))+1
    f.box(x-52+2*i,95-h,1,h*2,i%3===0?gold:mint)
   }
  }else{
   for(let i=0;i<5;i++){
    const r=Math.round((1+Math.sin(t*.42+i*2))*1.3)
    const sx=(x-64+i*23)%W,sy=9+i*13%49
    b.box(sx-r,sy,2*r+1,1,paper);b.box(sx,sy-r,1,2*r+1,paper)
   }
   f.box(x-47,102-(t%14),1,3,mint);f.box(x-29,88+t%14,1,3,gold)
  }
 }
 const control=root.querySelector('.roof-motion')
 let paused=false
 try{paused=localStorage.getItem('mf.roof.paused')==='1'}catch{}
 if(control)control.onclick=()=>{
  paused=!paused
  try{localStorage.setItem('mf.roof.paused',paused?'1':'0')}catch{}
  update()
 }
 function update(){
  clearInterval(timer)
  if(control){
   control.hidden=reduced.matches
   control.setAttribute('aria-label',paused?'Play rooftop animation':'Pause rooftop animation')
   control.querySelector('path').setAttribute('d',paused?'M6 4L15 10L6 16Z':'M7 5v10M13 5v10')
  }
  if(onscreen&&!document.hidden){
   frame()
   if(!paused&&!reduced.matches)timer=setInterval(frame,140)
  }
 }
 function paint(m){
  mode=m;pal=days[m]
  W=Math.max(198,Math.round(root.clientWidth/Math.max(1,root.clientHeight)*H))
  x=Math.round(W*.763)
  for(const el of [sky,glass,art,desk]){el.width=W;el.height=H}
  drawBackdrop();drawDesk();update()
 }
 const resize=new ResizeObserver(()=>paint(mode))
 resize.observe(root)
 const visibility=new IntersectionObserver(([entry])=>{onscreen=entry.isIntersecting;update()})
 visibility.observe(root)
 document.addEventListener('visibilitychange',update)
 reduced.addEventListener('change',update)
 return {paint,dispose(){
  clearInterval(timer)
  resize.disconnect();visibility.disconnect()
  document.removeEventListener('visibilitychange',update)
  reduced.removeEventListener('change',update)
 }}
}
