import QR from '../assets/profile-qr.js'
export const sizes={Post:[1600,900],Square:[1080,1080],Story:[1080,1920]}
export const looks={Electric:['#153ecd','#fffdf1','#ffdc38','#0a206f'],Paper:['#fff7e4','#101d43','#ec3224','#ffdb45'],Midnight:['#101836','#fff7dc','#89f4c4','#243764']}
export function code(url){
 const qr=new QR(0,0);qr.addData(url);qr.make()
 const n=qr.getModuleCount(),canvas=document.createElement('canvas')
 canvas.width=canvas.height=(n+8)*16
 const g=canvas.getContext('2d')
 g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height)
 g.fillStyle='#07152e'
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))g.fillRect((x+4)*16,(y+4)*16,16,16)
 return canvas
}
export function wrap(text,measure,max,limit){
 const lines=[];let line=''
 for(const word of text.trim().split(/\s+/)){
  if(line&&measure(line+' '+word)>max){lines.push(line);line=''}
  if(line)line+=' '
  for(const ch of word){
   if(line&&measure(line+ch)>max){lines.push(line);line=''}
   line+=ch
  }
 }
 if(line)lines.push(line)
 if(lines.length>limit){
  let last=Array.from(lines[limit-1])
  while(last.length&&measure(last.join('')+'…')>max)last.pop()
  lines[limit-1]=last.join('')+'…'
 }
 return lines.slice(0,limit)
}
export async function image(src){
 if(!src)return
 const img=new Image();img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';img.src=src
 const timeout=setTimeout(()=>img.removeAttribute('src'),4000)
 try{await img.decode();return img}catch{return null}finally{clearTimeout(timeout)}
}
export function paint(canvas,data,art,options,t=0){
 const [w,h]=sizes[options.shape],story=h>w,wide=w>h
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const g=canvas.getContext('2d'),[bg,ink,pop,shade]=looks[options.look],pad=wide?85:68
 const rect=(x,y,a,b,c)=>{g.fillStyle=c;g.fillRect(x,y,a,b)}
 const circle=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 const font=(size,big=false)=>g.font=big?size+'px MaxiDisplay, Impact, sans-serif':'bold '+size+'px Arial, sans-serif'
 const text=(s,x,y,color,max)=>{g.fillStyle=color;g.fillText(s,x,y,max)}
 const cover=(img,x,y,a,b)=>{const z=Math.max(a/img.naturalWidth,b/img.naturalHeight);g.save();g.beginPath();g.rect(x,y,a,b);g.clip();g.drawImage(img,x+(a-img.naturalWidth*z)/2,y+(b-img.naturalHeight*z)/2,img.naturalWidth*z,img.naturalHeight*z);g.restore()}
 rect(0,0,w,h,bg)
 const top=story?175:62,foot=h-(story?345:190),hero=art.photo||art.avatar,split=!!hero&&wide
 if(art.banner){cover(art.banner,0,0,w,h);rect(0,0,w,h,bg+'ee')}
 g.save();g.translate(w,0);g.rotate(-.33)
 for(const [i,c] of [shade,pop,shade].entries())rect((wide?-480:-355)+i*48+38*Math.sin(t*2*Math.PI),-260,36,h*1.8,c)
 g.restore()
 const fade=g.createLinearGradient(0,top+76,0,top+(hero&&!wide?350:170))
 fade.addColorStop(0,bg+'00');fade.addColorStop(1,bg)
 rect(0,0,w,h,fade)
 g.fillStyle=ink;g.globalAlpha=.16
 for(let y=12;y<h;y+=24)for(let x=w-325;x<w;x+=24)circle(x,y,1.1+(x-w+325)/160,ink)
 g.globalAlpha=1
 const label=(data.label||'MAXI FRIENDS')+(options.custom?'  /  CUSTOM CAPTION':'')
 rect(pad,top,164,76,'#fff8df')
 if(art.logo)g.drawImage(art.logo,pad+13,top+14,138,48)
 else{font(42,true);text('MAXI',pad+14,top+54,'#ef2618',130)}
 font(27);text(label,pad+193,top+49,ink,w-2*pad-193-(wide?380:220))
 let start=top+107
 if(hero){
  const r=wide?224:story?216:121,cx=wide?w-pad-r:w/2,cy=wide?h*.48:start+r+20
  circle(cx,cy,r+16,pop)
  g.save();g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.clip()
  const zoom=r*(1+.028*Math.sin(t*2*Math.PI))
  cover(hero,cx-zoom,cy-zoom,zoom*2,zoom*2);g.restore()
  if(!wide)start=cy+r+30
 }
 const max=w-pad*2-(split?535:0)
 const measure=s=>g.measureText(s).width
 const sub=options.caption
 const title=data.headline+(data.target?' '+data.target:'')
 let px=wide?153:story?195:126,lines,detail,dy
 do{
  font(px,true);lines=wrap(title,measure,max,story?7:4)
  dy=Math.min(wide?46:43,px*.58);font(dy)
  detail=sub?wrap(sub,measure,max,story?5:3):[]
  if(lines.length*px+detail.length*dy*1.24+42<foot-start)break
  px-=4
 }while(px>35)
 const middle=start+(foot-start-lines.length*px-detail.length*dy*1.24)/2
 g.save()
 if(t>0){const rise=(1-Math.min(1,t*4))**3;g.translate(0,rise*42);g.globalAlpha=1-rise*.6}
 font(px,true)
 lines.forEach((s,i)=>text(s,pad,middle+px*(i+.8),ink,max))
 font(dy)
 detail.forEach((s,i)=>text(s,pad,middle+lines.length*px+dy*(i*1.24+1.15),ink,max))
 g.restore()
 rect(pad,foot,w-pad*2,3,ink+'70')
 const qr=options.qr?Math.floor(art.qr.width/16)*Math.max(1,Math.floor(148/(art.qr.width/16))):0
 if(qr){g.imageSmoothingEnabled=false;g.drawImage(art.qr,w-pad-qr,foot+18,qr,qr);g.imageSmoothingEnabled=true}
 font(46);text(data.author,pad,foot+74,ink,w-pad*2-qr-18)
 font(26);text('MAXIFRIENDS.COM    /    '+options.cta,pad,foot+125,ink,w-pad*2-qr-18)
 const speed=Math.sin(t*2*Math.PI)*28
 rect(0,h-20,w,20,pop);rect(w*.68+speed,h-20,w*.14,20,'#f42d21')
}
