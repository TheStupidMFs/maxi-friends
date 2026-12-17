const {api,esc:e}=window.MF
let end
export const disconnect=()=>end?.()
export async function listen(room,id,valid){
 disconnect()
 if(!room||!window.AudioContext)throw Error('Audio is unavailable in this browser.')
 const ctx=new AudioContext()
 let turn=0,sock,mic,worklet,source,speaking=false,waiting=false,ended=false,next=0,watchdog
 const dlg=document.createElement('dialog')
 dlg.className='sx-room'
 dlg.setAttribute('aria-label','Audio room')
 dlg.innerHTML=`<h2>${e(room.title)}</h2><p role="status">Connecting…</p><div class="roster"></div><p>One person at a time. Your mic switches off after 60 seconds or when you leave this tab.</p>
 <div class="actions"><button class="talk" disabled>Take mic</button><button class="resume" hidden>Resume sound</button><button class="exit">Leave</button></div>`
 const find=s=>dlg.querySelector(s),say=s=>find('[role=status]').textContent=s
 const talk=find('.talk')
 const send=x=>{if(sock?.readyState===1)sock.send(x)}
 function mute(inform=true){
  if(inform&&(speaking||waiting))send('mute')
  turn++
  waiting=speaking=false
  worklet?.disconnect();source?.disconnect()
  mic?.getTracks().forEach(t=>t.stop())
  worklet=mic=source=null
  talk.textContent='Take mic'
  talk.classList.remove('active')
 }
 function close(reason){
  if(ended)return
  ended=true
  clearTimeout(watchdog)
  mute();sock?.close()
  ctx.close().catch(()=>{})
  document.removeEventListener('visibilitychange',away)
  talk.disabled=true
  find('.resume').hidden=true
  if(reason){say(reason);find('.exit').textContent='Close'}
 }
 function leave(){
  close()
  dlg.close()
  dlg.remove()
  if(end===leave)end=null
 }
 function away(){if(document.hidden)mute()}
 end=leave
 find('.exit').onclick=leave
 dlg.oncancel=ev=>{ev.preventDefault();leave()}
 document.body.append(dlg)
 dlg.showModal()
 document.addEventListener('visibilitychange',away)
 const resume=()=>ctx.resume().catch(()=>say('Tap Resume sound to listen.'))
 ctx.onstatechange=()=>{find('.resume').hidden=ended||ctx.state==='running'}
 find('.resume').onclick=resume
 resume()
 let ready=false
 talk.onclick=async()=>{
  if(speaking||waiting)return mute()
  if(!navigator.mediaDevices?.getUserMedia||!ctx.audioWorklet)return say('Speaking needs a browser with microphone support.')
  const rev=++turn
  waiting=true
  talk.textContent='Cancel'
  try{
   await resume()
   if(!ready){await ctx.audioWorklet.addModule('/seasons/encoder.js');ready=true}
   if(ended||rev!==turn||!waiting)return
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1},video:false})
   if(ended||rev!==turn||!waiting||document.hidden){stream.getTracks().forEach(t=>t.stop());return}
   mic=stream
   stream.getAudioTracks()[0].onended=()=>mute()
   source=ctx.createMediaStreamSource(stream)
   worklet=new AudioWorkletNode(ctx,'maxi-mic',{numberOfInputs:1,numberOfOutputs:0})
   worklet.port.onmessage=ev=>{if(rev===turn&&speaking&&sock?.bufferedAmount<16000)send(ev.data)}
   source.connect(worklet)
   send('talk')
  }catch{if(turn!==rev)return;mute();say('Microphone unavailable. You can keep listening.')}
 }
 try{
  const {key}=await api('/seasons/audio',{action:'ticket',room:room.id})
  if(ended||!valid())return leave()
  sock=new WebSocket('wss://maxi-friends-beta.foolyonsol.workers.dev/seasons/socket?room='+encodeURIComponent(room.id),['maxiaudio',key])
  sock.binaryType='arraybuffer'
  watchdog=setTimeout(()=>close('Connection timed out. Please rejoin.'),16000)
  sock.onclose=ev=>close(ev.reason||'Disconnected. Please rejoin.')
  sock.onerror=()=>close('Unable to connect. Please rejoin.')
  sock.onmessage=ev=>{
   if(ended)return
   if(typeof ev.data!=='string'){
    if(ctx.state!=='running'||ev.data.byteLength!==1600)return
    const samples=new Int16Array(ev.data),buffer=ctx.createBuffer(1,samples.length,16000)
    const channel=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++)channel[i]=samples[i]/32768
    const sound=ctx.createBufferSource()
    sound.buffer=buffer;sound.connect(ctx.destination)
    if(next>ctx.currentTime+.4)return
    if(next<ctx.currentTime)next=ctx.currentTime+.09
    sound.start(next);next+=buffer.duration
    return
   }
   clearTimeout(watchdog)
   const {roster,speaker}=JSON.parse(ev.data)
   if(speaker===id&&!mic)send('mute')
   if(speaker===id&&mic){
    waiting=false;speaking=true;talk.textContent='Mute';talk.classList.add('active')
   }else if(speaking||speaker&&waiting)mute(false)
   talk.disabled=!!speaker&&speaker!==id
   const current=roster.find(x=>x.id===speaker)
   say(current?current.name+' is speaking':'Listening · Mic off')
   find('.roster').innerHTML=roster.map(p=>`<div class="between"><strong>${e(p.name)}${p.host?' · Host':''}</strong>${id===room.owner&&!p.host?'<button data-kick="'+p.id+'">Remove</button>':''}</div>`).join('')
  }
  find('.roster').onclick=ev=>{if(ev.target.dataset.kick&&confirm('Remove this listener from the room?'))send('kick:'+ev.target.dataset.kick)}
 }catch(err){close(err.message)}
}
