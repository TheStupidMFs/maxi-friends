export function recorder(stream){
 const video=stream.getVideoTracks().length
 const types=video?['video/webm;codecs=vp8,opus','video/mp4','video/webm']:['audio/webm;codecs=opus','audio/mp4','audio/webm']
 const mimeType=types.find(t=>MediaRecorder.isTypeSupported(t))
 return new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:2200000,audioBitsPerSecond:128000})
}
function draw(c,v,x,y,w,h,center=.5){
 if(!v.videoWidth||v.readyState<2)return
 const scale=Math.max(w/v.videoWidth,h/v.videoHeight)
 const sw=w/scale,sh=h/scale
 c.drawImage(v,Math.max(0,Math.min(v.videoWidth-sw,v.videoWidth*center-sw/2)),(v.videoHeight-sh)/2,sw,sh,x,y,w,h)
}
export function mix(audio,ctx){
 const dest=ctx.createMediaStreamDestination(),sources=new Map()
 const canvas=document.createElement('canvas')
 canvas.width=1280;canvas.height=720
 const c=canvas.getContext('2d')
 const stream=audio?new MediaStream():canvas.captureStream(24)
 stream.addTrack(dest.stream.getAudioTracks()[0])
 function paint(){
  const all=[...sources.values()],n=all.length
  c.fillStyle='#0a142d';c.fillRect(0,0,1280,720)
  const w=n>1?640:1280,h=n>2?360:720
  all.forEach(({video,name},i)=>{
   const x=i%2*w,y=Math.floor(i/2)*h
   draw(c,video,x,y,w,h)
   c.fillStyle='#101d41dd';c.fillRect(x+16,y+h-60,Math.min(440,30+c.measureText(name).width),44)
   c.font='bold 24px Arial';c.fillStyle='white';c.fillText(name,x+28,y+h-30,410)
  })
 }
 const timer=audio?null:setInterval(paint,1000/24)
 function remove(id){sources.get(id)?.node?.disconnect();sources.delete(id)}
 return {stream,remove,add(id,video,name){
  remove(id)
  let node
  if(video.srcObject.getAudioTracks().length){node=ctx.createMediaStreamSource(video.srcObject);node.connect(dest)}
  sources.set(id,{video,name,node})
 },close(){clearInterval(timer);stream.getTracks().forEach(t=>t.stop());for(const id of sources.keys())remove(id)}}
}
export function preview(canvas,v,vertical,text,center){
 const w=vertical?540:960,h=vertical?960:540
 if(canvas.width!==w){canvas.width=w;canvas.height=h}
 const c=canvas.getContext('2d')
 c.fillStyle='#0a142d';c.fillRect(0,0,w,h)
 draw(c,v,0,0,w,h,center)
 if(text){
  c.font='bold 30px Arial';c.textAlign='center'
  const width=Math.min(w-20,c.measureText(text).width+28)
  c.fillStyle='#091331cc';c.fillRect((w-width)/2,h*.79,width,52)
  c.fillStyle='white';c.fillText(text,w/2,h*.79+36,width-16)
 }
}
