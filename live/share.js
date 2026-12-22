import {checkedPreview} from '../media/links.js'
const base='https://maxifriends.com/live/clip/?id='
export function clipLink({video,start,length}){
  if(!/^[a-f0-9]{32}$/.test(video)||!Number.isSafeInteger(start)||start<0||!Number.isInteger(length)||length<5||length>60)throw Error('Invalid clip')
  return base+[video,start,length].join('.')
}
export function readClip(link){
  if(typeof link!=='string'||!link.startsWith(base))return null
  const [video,s,l]=link.slice(base.length).split('.')
  const value={video,start:Number(s),length:Number(l)}
  try{return clipLink(value)===link?value:null}catch{return null}
}
export function publicClipLink(link){
  if(!readClip(link))throw Error('Invalid clip')
  return link
}
// Legacy social cards remain reachable, separate from the clipboard URL.
export function clipPreviewURL(link){
  return 'https://maxi-friends-beta.foolyonsol.workers.dev/media/clip/'+publicClipLink(link).slice(base.length)
}
export function readyClipLink(link){
  let current=publicClipLink(link)
  checkedPreview(clipPreviewURL(link),link).then(value=>{current=value})
  return ()=>current
}
export async function copyLink(url,button,status){
  try{
    await navigator.clipboard.writeText(url)
    status.textContent='Clip link copied.'
  }catch{
    const input=document.createElement('input')
    input.readOnly=true
    input.value=url
    input.setAttribute('aria-label','Clip link')
    input.style.cssText='display:block;width:100%;box-sizing:border-box;padding:10px;font-size:16px;margin-top:6px'
    status.replaceChildren('Copy this link',input)
    input.focus()
    input.select()
  }
}
export function shareTools(panel,cut,channel,signal){
  const url=clipLink(cut),zone=document.createElement('section')
  zone.className='clip-share'
  zone.innerHTML=`<div class="mx-actions"><button data-copy>Copy link</button><button data-graphic>Share graphic</button><button data-floor>Share to Floor</button></div>
    <small role="status" data-copy-note></small><small data-retain>Sharing lists this clip publicly for up to 7 days if storage allows.</small>
    <form hidden><strong></strong><label>Caption (optional)<textarea rows="2" maxlength="420" placeholder="What happened?"></textarea></label>
    <div class="mx-actions"><button type="submit">Post to Floor</button><button type="button" data-cancel>Cancel</button></div></form>
    <small data-post-note role="status"></small>`
  panel.querySelector('[data-edit]').before(zone)
  const get=s=>zone.querySelector(s),form=get('form'),post=get('[type=submit]'),note=get('[data-post-note]')
  get('textarea').style.cssText='display:block;box-sizing:border-box;resize:vertical;width:100%;font:16px/1.4 Arial;border:1px solid #bac4dc;border-radius:10px;padding:10px;margin-top:5px'
  get('strong').style.cssText='display:block;color:#173da8;margin:12px 0'
  const retention=get('[data-retain]')
  let pending,timer
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
  function showStatus(info,attempt=0){
    if(signal.aborted)return
    clearTimeout(timer)
    if(info.archive)retention.textContent='Available until '+new Date(info.expires).toLocaleString()
    else if(info.state==='temporary')retention.textContent='Temporary link · only available while the recording is online.'
    else if(attempt>=6)retention.textContent='Seven-day copy pending. Check the clip link for updates.'
    else{
      retention.textContent='Saving a seven-day copy…'
      timer=setTimeout(async()=>{
        try{showStatus(await window.MF.api('/stream/clip?id='+url.slice(base.length)),attempt+1)}
        catch{retention.textContent='Could not confirm a seven-day copy. Check the clip link.'}
      },8000)
    }
  }
  get('[data-graphic]').onclick=async()=>{
    try{
      const media=await import('../media/share.js')
      if(!signal.aborted)await media.share('clip',null,{url,length:cut.length,author:channel.username?'@'+channel.username:channel.displayName||'MAXI Live'})
    }catch{get('[data-copy-note]').textContent='Could not open the graphic. Use Copy link instead.'}
  }
  get('[data-copy]').onclick=e=>{
    copyLink(url,e.currentTarget,get('[data-copy-note]'))
    if(pending)return
    retention.textContent='Saving a seven-day copy…'
    pending=fetch('https://maxi-friends-beta.foolyonsol.workers.dev/stream/clip',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clip:url}),keepalive:true
    }).then(async r=>{
      if(!r.ok)throw Error()
      const info=await r.json()
      showStatus(info)
    }).catch(()=>{pending=null;retention.textContent='Temporary link · could not confirm a seven-day copy.'})
  }
  get('[data-cancel]').onclick=()=>{form.hidden=true;note.textContent='';get('[data-floor]').focus()}
  get('[data-floor]').onclick=()=>{
    if(!window.MF?.token()){
      const login=document.createElement('button')
      login.textContent='Sign in'
      login.onclick=()=>{panel.closest('dialog')?.close();window.MF.login()}
      note.replaceChildren('Sign in to post to the Floor. ',login)
      return
    }
    form.hidden=false
    get('strong').textContent='Clipped from '+(channel.username?'@'+channel.username:channel.displayName)+' · '+cut.length+'s'
    get('textarea').focus()
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(post.disabled)return
    post.disabled=true
    note.textContent='Posting…'
    try{
      const data=await window.MF.api('/floor/posts',{body:get('textarea').value.trim(),clip:url})
      if(signal.aborted)return
      showStatus(data.clip||{})
      form.hidden=true
      get('[data-floor]').disabled=true
      const link=document.createElement('a')
      link.href='/?post='+data.id+'&thread=1'
      link.textContent='View post'
      note.replaceChildren('Shared to the Floor. ',link)
    }catch(err){note.textContent=err.message;post.disabled=false}
  }
}

// Only allow our own canonical clip pages in a post.
export function clipAttachment(h,url){
  if(!readClip(url))return null
  return h('div',{style:{margin:'10px 0'}},
    h('iframe',{className:'floor-post-image',loading:'lazy',src:url,title:'Maxi Live clip',allowFullScreen:true,
      style:{display:'block',width:'100%',height:'auto',aspectRatio:'16 / 9',border:0,borderRadius:14,background:'#101933'}}),
    h('a',{href:url,style:{display:'inline-block',padding:'10px 0',fontWeight:700,color:'#1745c5'}},'Open clip'))
}
