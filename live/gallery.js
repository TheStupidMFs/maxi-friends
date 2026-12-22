import {copyLink,readClip,readyClipLink} from './share.js?v=branded1'
const root=document.querySelector('#clips')
const grid=root.querySelector('.clips-grid'),search=root.querySelector('input'),more=root.querySelector('button'),status=root.querySelector('p')
const esc=window.MF.esc
let items=[],next=null,request,timer,dialog
const at=ts=>new Date(ts).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
function show(item){
  const stage=document.querySelector('video#cloudflare-player')
  const resume=stage&&!stage.paused
  if(resume)stage.pause()
  const d=document.createElement('dialog')
  dialog=d
  d.className='clip-view'
  d.setAttribute('aria-label','Clip player')
  d.innerHTML=`<div><strong></strong><button aria-label="Close clip">Close</button></div>
  <iframe title="Clip player" allow="autoplay; fullscreen" allowfullscreen></iframe>
  <div><button data-copy>Copy link</button><a target="_blank" rel="noopener">Open clip</a>
  <button data-prev>Previous</button><button data-next>Next</button></div><small role="status"></small>`
  const get=s=>d.querySelector(s)
  function play(x){
    item=x
    const link=readyClipLink(item.url)
    get('[data-copy]').onclick=e=>copyLink(link(),e.target,get('small'))
    const i=items.indexOf(item)
    get('strong').textContent=item.name+' · '+item.seconds+'s'
    get('iframe').src=item.url+'&play=1'
    get('a').href=item.url
    get('small').textContent=''
    get('[data-prev]').disabled=i<1
    get('[data-next]').disabled=i===items.length-1&&!next
    get('[data-next]').hidden=get('[data-prev]').hidden=items.length===1&&!next
  }
  get('button').onclick=()=>d.close()
  get('[data-prev]').onclick=()=>play(items[items.indexOf(item)-1])
  get('[data-next]').onclick=async e=>{
    const i=items.indexOf(item)+1
    if(i===items.length&&next){
      get('[data-next]').disabled=true
      await load(true)
      if(!d.open)return
      get('[data-next]').disabled=!items[i]&&!next
    }
    if(items[i])play(items[i])
    else get('small').textContent=next?'Couldn’t load clips. Try again.':'You’ve reached the last clip.'
  }
  d.onclose=()=>{
    d.remove()
    dialog=null
    if(resume&&stage.isConnected)stage.play().catch(()=>{})
    expire()
  }
  document.body.append(d)
  d.showModal()
  play(item)
}
function draw(){
  grid.replaceChildren()
  for(const item of items){
    const card=document.createElement('article')
    card.innerHTML=`<button aria-label="Play ${esc(item.name)} clip, ${item.seconds} seconds">
      <img loading="lazy" alt=""><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 8L24 16 12 24Z" fill="currentColor"/></svg><b>${item.seconds}s</b></button>
      <div><a href="/people/${Number(item.creator)}/">${esc(item.name)}</a><time>${esc(at(item.created))}</time></div>`
    const image=card.querySelector('img')
    image.onerror=()=>image.hidden=true
    image.src=item.image
    card.querySelector('button').onclick=()=>show(item)
    grid.append(card)
  }
  status.textContent=items.length?'':search.value?'No clips found for that creator.':'No clips yet this week. Share a clip from a live stream to add it here.'
  more.hidden=!next
}
function expire(){
  if(dialog||request)return
  const fresh=items.filter(i=>i.expires>Date.now())
  if(fresh.length!==items.length){items=fresh;draw()}
}
async function load(append=false){
  request?.abort()
  const controller=request=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),14000)
  more.disabled=true
  if(!append){
    next=null
    items=[]
    grid.replaceChildren()
    more.hidden=true
    status.textContent='Loading clips…'
  }
  try{
    const params=new URLSearchParams({q:search.value.trim()})
    if(append)params.set('before',next)
    const response=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/stream/clips?'+params,{signal:controller.signal,cache:'no-store'})
    const data=await response.json()
    if(request!==controller)return
    if(!response.ok||!data.success)throw Error()
    const fresh=data.items.filter(x=>readClip(x.url)&&x.expires>Date.now())
    items=append?items.concat(fresh):fresh
    next=data.next
    draw()
  }catch{
    if(request!==controller)return
    status.textContent='Clips are unavailable right now. '
    const retry=document.createElement('button')
    retry.textContent='Try again'
    retry.onclick=()=>load(append)
    status.append(retry)
  }finally{
    clearTimeout(timeout)
    if(request===controller){request=null;more.disabled=false}
  }
}
more.onclick=()=>load(true)
search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>load(),240)}
document.querySelector('#browse-clips').onclick=()=>{
  if(!request&&!items.length&&!search.value)load()
  root.focus({preventScroll:true})
}
setInterval(()=>{if(!document.hidden){expire();if(!items.length&&!search.value&&!request&&!dialog)load()}},60000)
load()
