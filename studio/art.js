import {sizes,wrap} from '../media/design.js'
export function paint(canvas,o,t=1){
 const [w,h]=sizes[o.shape]
 canvas.width=w;canvas.height=h
 const g=canvas.getContext('2d'),paper=o.look==='Paper',night=o.look==='After dark',street=o.look==='Street'
 const color=o.color,ink=paper?'#101d41':'#fffbed',accent=paper?'#1639c4':'#ffdc38'
 const unit=Math.min(w,h),pad=unit*.065,mid=h*.50
 const font=o.font==='Classic'?'Georgia':o.font==='Mono'?'monospace':'Maxi, Arial'
 const bg=paper?'#fff7e4':night?'#0a122a':street?'#201a20':color
 g.fillStyle=bg;g.fillRect(0,0,w,h)
 const grad=g.createLinearGradient(0,0,w,h)
 grad.addColorStop(0,paper?'#fff8dc':'#061343a8');grad.addColorStop(1,paper?'#fff7e400':'#0a124300')
 g.fillStyle=grad;g.fillRect(0,0,w,h)
 g.save();g.translate(.79*w,.48*h);g.rotate(-.24+.06*t)
 for(let i=-7;i<8;i++){
  g.fillStyle=street?color:ink;g.globalAlpha=.11;g.fillRect(-w*.19,i*unit*.082,w*.65,unit*.038)
 }
 g.restore()
 // A pale custom accent can hide the cream lettering on Electric layouts.
 // Shade only the copy area, leaving the chosen color visible on the right.
 if(o.look==='Electric'){
  const channels=color.slice(1).match(/../g).map(h=>parseInt(h,16)/255)
  const light=channels.reduce((l,c,i)=>l+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4),0)
  if(light>.16){
   const shade=g.createLinearGradient(w*.61,0,w*.88,0)
   const opacity=Math.min(.66,(light-.16)*1.65)
   shade.addColorStop(0,'rgba(6,19,55,'+opacity+')');shade.addColorStop(1,'rgba(6,19,55,0)')
   g.fillStyle=shade;g.fillRect(0,0,w,h)
  }
 }
 const x=o.x*w,y=o.y*h,r=unit*.224*o.zoom*(.92+.08*t)
 g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=paper?color:accent;g.fill()
 if(o.photo){
  g.save()
  if(!o.cut){g.clip();const scale=2*r/Math.min(o.photo.width,o.photo.height),a=o.photo.width*scale,b=o.photo.height*scale;g.drawImage(o.photo,x-a/2,y-b/2,a,b)}
  else{const scale=2.3*r/Math.max(o.photo.width,o.photo.height),a=o.photo.width*scale,b=o.photo.height*scale;g.drawImage(o.photo,x-a/2,y-b/2,a,b)}
  g.restore()
 }else{
  g.save();g.clip();g.translate(x,y);g.rotate(-.35);g.fillStyle=paper?'#fff':'#10204a'
  for(let i=-1;i<=1;i++)g.fillRect(-r*.75,i*r*.34-r*.1,r*1.5,r*.2)
  g.restore()
 }
 g.fillStyle=ink;g.font='bold '+unit*.032+'px monospace'
 g.fillText(o.tag.toUpperCase(),pad,pad+unit*.025,w*.7)
 const width=o.shape==='Post'?w*.55:w*.51,words=o.title.trim().split(/\s+/)
 let size=unit*.113*(o.typeSize||1),lines
 do{
  g.font='900 '+size+'px '+font
  lines=wrap(o.title,s=>g.measureText(s).width,width,6)
  if(lines.length*size<h*.48&&lines.join(' ')===words.join(' '))break
  size-=3
 }while(size>unit*.045)
 g.save();g.shadowColor=paper?'transparent':'#0006';g.shadowBlur=12
 const pos=o.align==='Right'?1:o.align==='Center'?.5:0
 g.textAlign=pos===1?'right':pos?'center':'left'
 lines.forEach((s,i)=>g.fillText(s,pad+width*pos,mid+(i-lines.length/2+.8)*size+(1-t)*50,width))
 g.restore()
 g.fillStyle=paper?'#0b1b42':'#0b1739';g.fillRect(0,h-unit*.18,w,unit*.18)
 g.fillStyle='white';g.font='bold '+unit*.048+'px '+font;g.fillText(o.name,pad,h-unit*.105,w-unit*.3)
 g.fillStyle='#ffdf4a';g.font='bold '+unit*.028+'px Arial';g.fillText(o.cta,pad,h-unit*.047,w-unit*.3)
 if(o.qr)g.drawImage(o.qr,w-unit*.187,h-unit*.164,unit*.148,unit*.148)
}
export function cutFlat(img){
 const c=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(img.width,img.height))
 const w=c.width=Math.max(1,Math.round(img.width*scale)),h=c.height=Math.max(1,Math.round(img.height*scale))
 const g=c.getContext('2d');g.drawImage(img,0,0,w,h)
 const pixels=g.getImageData(0,0,w,h),d=pixels.data,stack=new Int32Array(w*h),seen=new Uint8Array(w*h)
 let n=0
 function add(i){
  if(seen[i])return
  seen[i]=1
  const p=4*i
  if(Math.abs(d[p]-d[0])+Math.abs(d[p+1]-d[1])+Math.abs(d[p+2]-d[2])<75){d[p+3]=0;stack[n++]=i}
 }
 add(0)
 while(n){const i=stack[--n];if(i%w)add(i-1);if(i%w<w-1)add(i+1);if(i>=w)add(i-w);if(i<w*(h-1))add(i+w)}
 g.putImageData(pixels,0,0);return c
}
export async function animate(opts,type){
 const c=document.createElement('canvas'),parts=[]
 paint(c,opts,0)
 const stream=c.captureStream(24)
 try{
  const recorder=new MediaRecorder(stream,{mimeType:type})
  await new Promise((resolve,reject)=>{
   recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
   recorder.onstop=resolve;recorder.onerror=reject;recorder.start()
   const start=performance.now()
   function draw(){
    if(recorder.state!=='recording')return
    const t=Math.min(1,(performance.now()-start)/3500)
    paint(c,opts,t)
    if(t===1)recorder.stop();else requestAnimationFrame(draw)
   }
   draw();setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},4100)
  })
  if(!parts.length)throw Error('Try saving a PNG instead.')
  return new Blob(parts,{type})
 }finally{stream.getTracks().forEach(track=>track.stop())}
}
