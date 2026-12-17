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
 d.classList.add('mx-clipper')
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
  panel.innerHTML='<p role="status">Checking available footage…</p>'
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
   <div class="mx-trim">
    <b>Clip length</b>
    <div class="mx-cut">${[15,30,60].map(n=>`<button data-sec="${n}" ${n>limit?'disabled':''}>${n}s</button>`).join('')}</div>
    <div class="mx-range" aria-live="polite"></div>
    <details><summary>Fine-tune timing</summary>
     <label>Length <output></output><input id="mx-length" type="range" min="5" max="${limit}" value="${Math.min(limit,30)}"></label>
     <label>Move clip earlier <output></output><input id="mx-back" type="range" min="0" value="0"></label>
     <small>Timing starts when you open this tool. Move back up to five minutes to account for playback delay.</small>
     <button data-now>Reset to live</button>
    </details>
    <div class="mx-actions"><button data-make>Preview clip</button></div>
   </div>
   <div class="mx-result" role="status"></div>`
  const get=s=>panel.querySelector(s),len=get('#mx-length'),back=get('#mx-back'),result=get('.mx-result')
  const trim=get('.mx-trim'),make=get('[data-make]'),range=get('.mx-range')
  get('.mx-live span').textContent=channel.displayName
  const time=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
  const update=()=>{
   clear()
   result.replaceChildren()
   make.disabled=false
   make.textContent='Preview clip'
   back.max=Math.min(300,shot.edge)-Number(len.value)
   back.disabled=+back.max===0
   for(const el of [len,back]){
    el.previousElementSibling.value=el.value+'s'
    el.setAttribute('aria-valuetext',el.value+' seconds')
   }
   range.textContent=+back.value?len.value+'s clip ending '+time(+back.value)+' before you tapped Clip':'Last '+len.value+' seconds before you tapped Clip'
   for(const b of panel.querySelectorAll('[data-sec]'))b.setAttribute('aria-pressed',b.dataset.sec===len.value)
  }
  len.oninput=back.oninput=update
  for(const b of panel.querySelectorAll('[data-sec]'))b.onclick=()=>{len.value=b.dataset.sec;update()}
  get('[data-now]').onclick=begin
  update()
  make.onclick=async ev=>{
   clear()
   active=new AbortController()
   const {signal}=active,button=ev.currentTarget
   const {name,url}=rangeFor(shot,+len.value,+back.value)
   button.disabled=true
   result.replaceChildren()
   button.textContent='Preparing preview…'
   try{
    const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])})
    if(!res.ok||!res.headers.get('content-type')?.includes('video/mp4'))throw Error()
    const blob=await res.blob()
    if(signal.aborted)return
    if(!blob.size)throw Error()
    local=URL.createObjectURL(blob)
    trim.hidden=true
    d.querySelector('header b').textContent='Clip preview'
    result.innerHTML='<video controls playsinline muted preload="metadata" aria-label="Clip preview"></video><div class="mx-actions"><a>Download MP4</a></div><button data-edit>Edit timing</button><small>To post on X, attach the downloaded video.</small>'
    const video=get('video')
    video.onerror=()=>{video.replaceWith('Preview unavailable here. Save the MP4 to play it on your device.')}
    video.src=local
    get('[data-edit]').onclick=()=>{
     video.removeAttribute('src')
     video.load()
     d.querySelector('header b').textContent='Clip this moment'
     trim.hidden=false
     update()
     make.focus()
    }
    const save=get('.mx-actions a')
    save.href=local;save.download=name
    const files=navigator.share&&navigator.canShare&&typeof File==='function'?[new File([blob],name,{type:'video/mp4'})]:null
    if(files&&navigator.canShare({files})){
     const share=document.createElement('button')
     share.textContent='Share clip'
     share.onclick=()=>navigator.share({files}).catch(e=>{if(e.name!=='AbortError')get('.mx-result small').textContent='Save the MP4 to share it manually.'})
     save.after(share)
    }
    d.scrollTop=0
    save.focus({preventScroll:true})
   }catch{
    if(!signal.aborted){button.disabled=false;button.textContent='Try again';result.textContent='Couldn’t load the clip. Try a shorter length or choose Reset to live under Fine-tune timing.'}
   }
  }
 }
 begin()
}
