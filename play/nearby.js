// Short mono PCM packets go only to other opted-in visitors within five world units.
export function nearby({send,me,people,muted,notice,renderButton,voicePrompt,voiceHint,canTalk}){
 let context,stream,processor,source,epoch=0
 const queue=new Map()
 const button=document.createElement('button')
 button.id='nearby';button.hidden=true
 document.getElementById('squareHead').append(button)
 function update(){
  button.hidden=!me.id
  button.textContent=context?'Mic on · Leave':'Voice off'
  button.classList.toggle('hot',!!context)
  renderButton?.(button,!!context)
 }
 function forget(id){
  const item=queue.get(id)
  if(item){for(const s of item.nodes)s.stop();queue.delete(id)}
 }
 function stop(){
  epoch++;send({type:'listen',on:false})
  stream?.getTracks().forEach(t=>t.stop())
  processor?.disconnect();source?.disconnect()
  context?.close().catch(()=>{})
  stream=context=processor=source=null;queue.clear();update()
 }
 button.onclick=async()=>{
  if(context)return stop()
  if(!confirm(voicePrompt||'Turn on nearby voice? Other voice participants within five steps can hear your microphone. Your audio travels through MAXI World. Tap Mic on to stop.'))return
  const version=++epoch
  try{
   context=new AudioContext()
   update()
   await context.resume()
   if(epoch!==version)return
   const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
   if(epoch!==version||!me.id){mic.getTracks().forEach(t=>t.stop());return}
   stream=mic
   stream.getAudioTracks()[0].onended=()=>{if(version===epoch)stop()}
   source=context.createMediaStreamSource(stream)
   processor=context.createScriptProcessor(4096,1,1)
   let packet='',step=0,sum=0,count=0
   processor.onaudioprocess=event=>{
    if(version!==epoch||!me.id||canTalk&&!canTalk())return
    for(const sample of event.inputBuffer.getChannelData(0)){
     sum+=sample;count++;step+=12000
     if(step<context.sampleRate)continue
     step-=context.sampleRate
     const x=Math.round(Math.min(1,Math.max(-1,sum/count))*127)+128
     sum=count=0;packet+=String.fromCharCode(x)
     if(packet.length===1024){send({type:'audio',data:btoa(packet)});packet=''}
    }
   }
   source.connect(processor);processor.connect(context.destination)
   send({type:'listen',on:true});notice(voiceHint||'Nearby voice on. Tap Mic on to leave.')
  }catch{if(version===epoch){stop();notice('Microphone unavailable. Check your browser permission.')}}
 }
 function play({id,data}){
  const p=people.get(id)
  if(!context||!stream||!p||muted.has(id)||document.hidden)return
  const distance=Math.hypot(p.x-me.x,p.z-me.z)
  if(distance>=5)return
  let raw
  try{raw=atob(data)}catch{return}
  if(raw.length!==1024)return
  const item=queue.get(id)||{at:0,nodes:new Set()}
  if(item.at>context.currentTime+.32)return
  const buffer=context.createBuffer(1,1024,12000),a=buffer.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=(raw.charCodeAt(i)-128)/128
  const s=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner()
  s.buffer=buffer;pan.pan.value=(p.x-me.x)/5;gain.gain.value=.8*(1-distance/5)
  s.connect(gain).connect(pan).connect(context.destination)
  const at=Math.max(item.at,context.currentTime+.018)
  item.at=at+buffer.duration;item.nodes.add(s);queue.set(id,item)
  s.onended=()=>item.nodes.delete(s);s.start(at)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&context)stop()})
 addEventListener('pagehide',stop)
 return {update,stop,play,forget}
}
