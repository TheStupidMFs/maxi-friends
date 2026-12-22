import {preview,strip} from './people.js'
const {api,token}=window.MF
const $=s=>document.querySelector(s)
const fetchProfile=id=>api('/community/profile'+(id?'?id='+Number(id):''))
const popup=document.createElement('dialog')
popup.className='cm-peek'
popup.setAttribute('aria-label','Profile preview')
popup.innerHTML='<button aria-label="Close preview" class="cm-exit">×</button><div class="cm-content"></div>'
document.body.append(popup)
const content=popup.querySelector('.cm-content')
let seq=0,waiting,closing,anchor
function hide(){
 clearTimeout(waiting)
 clearTimeout(closing)
 if(popup.open)popup.close()
 seq++
 anchor=null
}
function later(){
 clearTimeout(waiting)
 clearTimeout(closing)
 if(anchor)closing=setTimeout(hide,220)
}
async function open(id,origin){
 hide()
 const request=seq,session=token()
 content.textContent='Loading profile…'
 popup.classList.toggle('cm-floating',!!origin)
 if(origin){
  anchor=origin
  const r=origin.getBoundingClientRect()
  popup.style.left=Math.min(window.innerWidth-366,Math.max(10,r.left))+'px'
  popup.style.top=Math.max(10,Math.min(innerHeight-400,r.bottom+4))+'px'
  // A non-modal preview should never take focus from the page.
  popup.setAttribute('open','')
 }else{
  popup.style.left=popup.style.top=''
  popup.showModal()
 }
 try{
  const {profile,viewer}=await fetchProfile(id)
  if(seq===request&&session===token())content.innerHTML=preview(profile,viewer)
 }catch{if(seq===request)content.textContent='This profile is unavailable.'}
}
document.addEventListener('error',ev=>{if(ev.target.matches?.('.cm-face img'))ev.target.remove()},true)
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-do="peek"]')
 if(b)return open(b.dataset.arg)
 if(popup.open&&(ev.target===popup||ev.target.closest('.cm-exit,.cm-peek a,.cm-peek [data-shake]')||anchor&&!popup.contains(ev.target)))hide()
})
document.addEventListener('click',ev=>{
 if(ev.target.closest('.cm-peek [data-shake]'))hide()
},true)
document.addEventListener('keydown',ev=>{if(ev.key==='Escape')hide()})
document.addEventListener('pointerover',ev=>{
 if(ev.pointerType!=='mouse'||innerWidth<800||document.querySelector('dialog:modal'))return
 if(popup.contains(ev.target))return clearTimeout(closing)
 const a=ev.target.closest('a[href^="/people/"]')
 const id=a?.pathname.match(/^\/people\/(\d+)\/?$/)?.[1]
 if(!id||a===anchor||a.contains(ev.relatedTarget))return
 clearTimeout(waiting)
 waiting=setTimeout(()=>open(id,a),420)
})
document.addEventListener('pointerout',ev=>{
 const a=ev.target.closest('.cm-peek,a[href^="/people/"]')
 if(a&&!a.contains(ev.relatedTarget))later()
})
window.addEventListener('scroll',()=>{if(anchor)hide();else clearTimeout(waiting)},{passive:true})
window.addEventListener('hashchange',hide)
window.addEventListener('storage',ev=>{if(!ev.key||ev.key==='maxi.employee.session.v1')hide()})
function decorate(){
 const bar=$('.gs-new')
 if(bar&&!bar.querySelector('.cm-short'))bar.insertAdjacentHTML('beforeend','<a class="cm-short" href="/community/#calls">+ Conviction</a>')
 for(const post of document.querySelectorAll('.floor-post[data-post]:not([data-cm])')){
  const body=post.querySelector('p')
  if(!body)continue
  post.dataset.cm='1'
  if(body.textContent.startsWith('Conviction · ')&&Number(post.dataset.post)>0)
   body.insertAdjacentHTML('afterend','<a class="cm-short" href="/community/#calls?post='+Number(post.dataset.post)+'">Check Conviction record</a>')
 }
 const hub=$('.ps-hub:not([data-cm])')
 if(hub){
  const path=location.pathname,own=/^\/profile\/?$/.test(path),id=path.match(/^\/people\/(\d+)/)?.[1],session=token()
  if(!id&&!own)return
  hub.dataset.cm='1'
  fetchProfile(id).then(({profile:p})=>{
   if(path!==location.pathname||!hub.isConnected||session!==token())return
   const details=hub.querySelector('.ps-extras')||hub.querySelector('.ps-details')
   const banner=$('.ps-ready .default-profile-banner')
   if(banner&&p.customized)banner.dataset.theme=p.theme
   if(p.interests.length||p.feature||p.earned.length||p.stats.open||p.stats.decided||p.stats.unscored||p.theme!=='Cobalt')details.insertAdjacentHTML('beforeend',strip(p))
   else details.insertAdjacentHTML('beforeend','<a class="cm-short" href="/community/#calls?owner='+Number(p.id)+'">Conviction record</a>')
   if(own)details.insertAdjacentHTML('beforeend','<a class="cm-short" href="/community/#profile">Banner &amp; badges</a>')
  }).catch(()=>{})
 }
}
if($('#root')){
 let scheduled=false
 new MutationObserver(()=>{
  if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;decorate()})}
 }).observe($('#root'),{childList:true,subtree:true})
 decorate()
}
