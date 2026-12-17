import {modal} from '../moments/dialog.js'
const uid=x=>/^[a-f0-9]{32}$/i.test(x)
export function source(channel){
 if(!channel.isLive||channel.enabled===false||!uid(channel.uid)||!/^[a-z0-9]+$/i.test(channel.customerCode||'')||channel.audience&&channel.audience!=='Everyone')return null
 return 'https://customer-'+channel.customerCode+'.cloudflarestream.com'
}
export function windowFor(channel,headers){
 const video=headers.get('stream-media-id'),offset=headers.get('preview-start-seconds')
 if(!source(channel)||!uid(video)||channel.uid===video||!offset||!Number.isFinite(+offset)||+offset<0)throw Error()
 // A 1s preview locates the end of the most recent playable segment.
 return {video,edge:Math.floor(+offset)+1,origin:source(channel)}
}
export function rangeFor({edge,video,origin},length,back){
 if(![edge,length,back].every(Number.isSafeInteger)||length<5||length>60||back<0||length+back>Math.min(edge,300))throw Error()
 const start=edge-length-back
 const name='MAXI-'+video.slice(0,8)+'-'+start+'-'+length+'.mp4'
 return {name,url:origin+'/'+video+'/clip.mp4?time='+start+'s&duration='+length+'s&filename='+name}
}
export function clip(channel){
 if(!source(channel))return
 const d=modal('Clip this moment'),panel=d.querySelector('section')
 let active,local
 function clear(){
  active?.abort()
  if(local)URL.revokeObjectURL(local)
  local=null
 }
 d.addEventListener('close',clear)
 async function begin(){
  clear()
  active=new AbortController()
  const {signal}=active
  panel.innerHTML='<p role="status">Finding the live edge…</p>'
  try{
   const r=await fetch(source(channel)+'/'+channel.uid+'/manifest/video.m3u8?duration=1s',{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
   if(signal.aborted)return
   if(!r.ok)throw Error()
   const shot=windowFor(channel,r.headers)
   if(shot.edge<5)throw Error()
   editor(shot)
  }catch{
   if(signal.aborted)return
   panel.innerHTML='<p role="status">No clip available yet. Check that the channel is still live and try again in a few seconds.</p><button>Retry</button>'
   panel.querySelector('button').onclick=begin
  }
 }
 function editor(shot){
  const limit=Math.min(60,shot.edge)
  panel.innerHTML=`<div class="mx-live"><b>MAXI LIVE</b><span></span></div>
   <div class="mx-cut">${[15,30,60].map(n=>`<button data-sec="${n}" ${n>limit?'disabled':''}>${n}s</button>`).join('')}</div>
   <label>Length <output></output><input id="mx-length" type="range" min="5" max="${limit}" value="${Math.min(limit,30)}"></label>
   <label>End before tap <output></output><input id="mx-back" type="range" min="0" value="0"></label>
   <small>Adjust for playback delay. The last five minutes are available while live. Save the MP4 before the broadcast ends.</small>
   <div class="mx-actions"><button data-make>Prepare clip</button><button data-now>Use latest</button></div>
   <div class="mx-result" role="status"></div>`
  const get=s=>panel.querySelector(s),len=get('#mx-length'),back=get('#mx-back'),result=get('.mx-result')
  get('.mx-live span').textContent=channel.displayName
  const update=()=>{
   clear()
   result.replaceChildren()
   get('[data-make]').disabled=false
   back.max=Math.min(300,shot.edge)-Number(len.value)
   back.disabled=+back.max===0
   for(const el of [len,back])el.previousElementSibling.value=el.value+'s'
   for(const b of panel.querySelectorAll('[data-sec]'))b.setAttribute('aria-pressed',b.dataset.sec===len.value)
  }
  len.oninput=back.oninput=update
  for(const b of panel.querySelectorAll('[data-sec]'))b.onclick=()=>{len.value=b.dataset.sec;update()}
  get('[data-now]').onclick=begin
  update()
  get('[data-make]').onclick=async ev=>{
   clear()
   active=new AbortController()
   const {signal}=active,button=ev.currentTarget
   const {name,url}=rangeFor(shot,+len.value,+back.value)
   button.disabled=true
   result.textContent='Preparing '+len.value+' seconds…'
   try{
    const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])})
    if(!res.ok||!res.headers.get('content-type')?.includes('video/mp4'))throw Error()
    const blob=await res.blob()
    if(signal.aborted)return
    if(!blob.size)throw Error()
    local=URL.createObjectURL(blob)
    result.innerHTML='<video controls playsinline muted preload="metadata" aria-label="Clip preview"></video><div class="mx-actions"><a>Download MP4</a></div><small>Attach the saved video to your post on X.</small>'
    const video=get('video')
    video.onerror=()=>{video.replaceWith('Preview unavailable here. Save the MP4 to play it on your device.')}
    video.src=local
    const save=get('.mx-actions a')
    save.href=local;save.download=name
    const files=[new File([blob],name,{type:'video/mp4'})]
    if(navigator.share&&navigator.canShare?.({files})){
     const share=document.createElement('button')
     share.textContent='Share clip'
     share.onclick=()=>navigator.share({files}).catch(e=>{if(e.name!=='AbortError')get('.mx-result small').textContent='Save the MP4 to share it manually.'})
     save.after(share)
    }
    save.scrollIntoView({block:'nearest'})
   }catch{
    if(!signal.aborted){button.disabled=false;result.textContent='Couldn’t prepare this clip. Try a shorter length or refresh with Use latest.'}
   }
  }
 }
 begin()
}
