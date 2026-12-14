// Static backdrop drawn at layout time, outside the moving 3D arena.
export function horizon(c,k,w,h){
 const [night,light,brand]=[
  ['#062243','#16879d','MAGPIE  /  COMET PIER'],
  ['#110d23','#663568','●  KONRAD    LIVE    24/7'],
  ['#1c0834','#912183','FOOLY   ★   AFTER HOURS'],
  ['#102726','#38624a','LABIA    /    TOWEL EXPRESS'],
  ['#290d23','#c13b17','BEAN   •   DAILY STREAK'],
  ['#0a1238','#4733a9','ICYEURO   /   CLIP CUP'],
  ['#100e23','#75542e','MAXI   /   GENESIS VAULT']
 ][k]
 const bg=c.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)*.58)
 bg.addColorStop(0,light);bg.addColorStop(1,night)
 c.fillStyle=bg;c.fillRect(0,0,w,h)
 function rect(x,y,a,b,color){c.fillStyle=color;c.fillRect(x,y,a,b)}
 function ring(x,y,r,color,width){
  c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.arc(x,y,r,0,7);c.stroke()
 }
 if(k===0){
  for(let i=0;i<390;i++)rect(i*79%w,i*313%h,10+i%27,1+i%3,i%3?'#8affff25':'#01133135')
  for(let x=18;x<w;x+=98)ring(x,h*.85+Math.sin(x)*16,10,'#ff8f655c',6)
 }else if(k===1){
  for(let y=6;y<h;y+=72)for(let x=6;x<w;x+=133){
   rect(x,y,126,66,'#0e0d22');rect(x+4,y+4,118,58,'#26204b')
   rect(x+10,y+10,6,6,'#ff427a')
   for(let j=0;j<21;j++)rect(x+10+j*5,y+51,3,-8-22*Math.abs(Math.sin((x+y+j)*.4)),j%4?'#7752ec':'#73e9de')
  }
 }else if(k===2){
  c.globalCompositeOperation='screen'
  for(let i=0;i<9;i++){
   c.beginPath();c.moveTo(w*i/8,0);c.lineTo(w*(8-i)/8-80,h);c.lineTo(w*(8-i)/8+80,h)
   c.fillStyle=i%2?'#36dfff33':'#fe54e933';c.fill()
  }
  c.globalCompositeOperation='source-over'
  for(let i=0;i<180;i++)rect(i*131%w,i*337%h,3,3,'#ffc9ff9a')
 }else if(k===3){
  for(let y=0;y<h;y+=88){
   rect(0,y+72,w,6,'#95db9566')
   for(let x=0;x<w;x+=48)for(let j=0;j<4;j++){
    rect(x,y+9+j*16,42,14,['#679a91','#9e7952','#934e60','#466898'][(x/48+j)%4])
    rect(x+31,y+9+j*16,4,14,'#ffffff66')
   }
  }
 }else if(k===4){
  for(let i=0;i<300;i++){
   const x=i*127%w,y=i*277%h
   ring(x,y,3+i%18,'#ff974222',4);rect(x,y,3,5,'#ffc65099')
  }
 }else if(k===5){
  for(let y=0;y<h;y+=25)for(let x=0;x<w;x+=14){
   rect(x,y+18,14,5,'#170f38')
   rect(x+2,y,8,7,'#ffddb68a');rect(x,y+8,12,10,['#845ccc','#663b76','#fbc852','#e75688'][(y/25+x/14)%4])
  }
 }else{
  for(let r=60;r<Math.hypot(w,h)*.6;r+=40){
   ring(w/2,h/2,r,'#0003',22);ring(w/2,h/2,r+12,'#feca5366',2)
  }
  for(let i=0;i<20;i++){
   c.save();c.translate(w/2,h/2);c.rotate(i*Math.PI/10);rect(-6,0,12,Math.hypot(w,h),'#140d2244');c.restore()
  }
 }
 rect(0,0,w,h,"#09062766")
 if(h>610&&w/h<.8){
  const y=Math.round(h*.159)
  rect(0,y-13,w,26,'#100e24ed')
  c.textAlign='center';c.fillStyle='#fff3c5';c.font='italic 900 13px Arial';c.fillText(brand,w/2,y+5)
 }
}
