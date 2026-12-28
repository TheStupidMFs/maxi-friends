(function gallery(){
 const {api,esc:e,token}=window.MF
 const $=id=>document.getElementById(id)
 const cards=$('cards'),status=$('status'),more=$('more'),params=new URLSearchParams(location.search)
 const brand=params.get('brand'),q=(params.get('q')||'').slice(0,60).trim(),account=token()
 const form=document.querySelector('form')
 form.hidden=!!brand
 form.elements.q.value=q
 $('back').hidden=!brand&&!q
 let next=null
 if(brand)$('heading').textContent='Featured brand'
 else if(q)$('heading').textContent='Search results'
 function card(c){
  const a=document.createElement('article')
  a.className=c.theme
  const url=new URL('?brand='+c.id,location.href).href
  const fallback='/assets/maxi-wordmark.svg'
  const image=c.art||fallback
  const cta=c.url&&c.url.startsWith('https://')?`<a href="${e(c.url)}" rel="noopener noreferrer nofollow ugc" target="_blank">${e(c.cta||'Visit website')} ↗</a>`:''
  a.innerHTML=`<div class="head">
   <div class="portrait"><img src="${e(image)}" referrerpolicy="no-referrer" width="96" height="96" alt="" loading="lazy"></div>
   <div><small>Stupid MFs</small><b>${e(c.character)}</b></div>
   </div>
   <div class="identity">${c.logo?`<img width="48" height="48" alt="" src="${e(c.logo)}">`:''}
   <div><small>${e(c.category)}</small><h3>${e(c.name)}</h3></div></div>
   <p>${e(c.description)}</p>
   ${c.highlight?`<p class="note"><small>Creator highlight</small>${e(c.highlight)}</p>`:''}
   <p>By <a href="/people/${c.owner}/">${e(c.host)}</a></p>
   <div class="controls">${!brand?`<a href="${e(url)}">Open card</a>`:''}${cta}<button type="button">Copy link</button></div>`
  const portrait=a.querySelector('.portrait img')
  portrait.onerror=()=>{portrait.onerror=null;portrait.src=fallback}
  a.querySelector('button').onclick=async ev=>{
   const b=ev.currentTarget
   try{await navigator.clipboard.writeText(url);b.textContent='Copied';setTimeout(()=>{b.textContent='Copy link'},1800)}
   catch{window.prompt('Copy the card link',url)}
  }
  return a
 }
 async function load(){
  more.disabled=true
  cards.setAttribute('aria-busy','true')
  try{
   const filters=new URLSearchParams()
   if(brand)filters.set('brand',brand)
   else if(q)filters.set('q',q)
   if(next)filters.set('before',next)
   const data=await api('/shift/collection?'+filters)
   if(account!==token()){location.reload();return}
   for(const c of data.cards)cards.append(card(c))
   next=data.next
   more.hidden=!next
   more.textContent='Load more cards'
   status.textContent=data.partial?'Some ownership checks could not finish. Refresh to try again.':
    cards.childElementCount?'':brand?'This card is unavailable or has been unpublished.':
    next?'No active cards on this page. Try loading more.':q?'No active cards match your search.':'No cards published yet. Activate a public brand in MAXI HQ to feature your character here.'
   if(brand&&data.cards.length)document.title=data.cards[0].name+' · The 2,222 · Maxi Friends'
  }catch{
   status.textContent='We couldn’t check the collection. Please try again.'
   more.hidden=false;more.textContent='Retry'
  }finally{more.disabled=false;cards.removeAttribute('aria-busy')}
 }
 more.onclick=load
 addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
 load()
})()
