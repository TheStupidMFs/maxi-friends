// Keep one timestamp per account. Never store post bodies, follow lists or plan details.
import {returnPicks, isPublicPost} from './return-picks.js?v=pulse1'
import {upcomingEvent} from './return-event.js?v=1'
import {modal} from './dialog.js'
import {stamp} from './living.js'

export function recapFor(posts, owner, previous, now = Date.now()) {
  const {cursor,items} = returnPicks(posts,owner,previous,now)
  return items.length ? {cursor,post:items[0].post} : {cursor}
}

const node=(tag,cls,text)=>{
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text)el.textContent=text
  return el
}
const arrow='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>'
const compact=(s,n)=>{
  const text=s.trim().replace(/\s+/g,' ')
  const chars=Array.from(text)
  return chars.length>n?chars.slice(0,n-1).join('')+'…':text
}

export function postLink({post,reason},host,valid){
  const link=node('a','return-post')
  link.href='/?post='+post.id+'&thread=1'
  // Keep the recap and any unsent draft in place when a conversation is
  // already on the Floor. A post outside this feed uses its normal permalink.
  link.onclick=e=>{
    if(!valid()){e.preventDefault();return}
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.defaultPrevented)return
    const row=host.closest('.floor-main')?.querySelector('.feed .floor-post[data-post="'+post.id+'"]')
    const replies=row?.querySelector('button.reply-action[aria-haspopup="dialog"]:not(:disabled)')
    if(!replies||!replies.getClientRects().length||!row.querySelector('a.post-author[href="/people/'+post.employeeId+'"]'))return
    e.preventDefault()
    link.focus({preventScroll:true})
    replies.click()
  }
  const name=compact(post.author,42)
  const avatar=node('span','return-face',Array.from(name)[0])
  avatar.setAttribute('aria-hidden','true')
  // Only reuse an image already displayed by this person's link on the Floor.
  const image=host.closest('.floor-main')?.querySelector('a[href="/people/'+post.employeeId+'"] img')
  if(image?.complete&&image.naturalWidth){
    const copy=image.cloneNode(false)
    copy.removeAttribute('id')
    copy.alt=''
    avatar.replaceChildren(copy)
  }
  const text=node('div','return-text')
  const line=node('div','return-byline')
  line.append(node('strong','',name),node('small','',reason))
  const dt=new Date(stamp(post.createdAt))
  const time=node('time','',dt.toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))
  time.dateTime=dt.toISOString()
  text.append(line,node('p','',compact(post.body,136)),time)
  link.append(avatar,text)
  link.insertAdjacentHTML('beforeend',arrow)
  return link
}

function openList(host,items,owner,valid,finish){
  const d=modal('Your catch-up')
  d.classList.add('return-dialog')
  d.querySelector('header button').innerHTML='<svg aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg>'
  const area=d.querySelector('section')
  const event=node('a','return-event')
  event.href='/calendar'
  event.hidden=true
  event.innerHTML='<span aria-hidden="true"><svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 15h4"/></svg></span><div><small>Next on your calendar</small><strong></strong></div>'+arrow
  const done=node('button','return-done','Back to the Floor')
  done.type='button'
  done.onclick=finish
  area.append(event,...items.map(item=>postLink(item,host,valid)),done)
  // A private appointment can move or be checked off from another tab.
  // Read the local Calendar only while this member is looking at the list.
  const controller=new AbortController()
  const opts={signal:controller.signal}
  let timer
  d.addEventListener('close',()=>{controller.abort();clearTimeout(timer)},{once:true})
  import('../daily-plans.js?v=nav3').then(({plans})=>{
    function agenda(){
      clearTimeout(timer)
      if(!valid()||!d.open)return
      const now=Date.now(),next=upcomingEvent(plans(owner),now)
      if(!next&&document.activeElement===event)d.querySelector('header button').focus()
      event.hidden=!next
      event.querySelector('strong').textContent=next?.when||''
      timer=setTimeout(agenda,next?Math.min(next.at-now,60000):60000)
    }
    if(!d.open||!valid())return
    window.addEventListener('mf-plans',agenda,opts)
    window.addEventListener('focus',agenda,opts)
    window.addEventListener('storage',e=>{if(!e.key||e.key==='mf.plans.v1.'+owner)agenda()},opts)
    agenda()
  }).catch(()=>{}) // The threads still work without Calendar.
  return d
}

export function showRecap(host, posts, owner, prefs={}, current=()=>true) {
  const slot=host.querySelector('.roof-pick')
  if(!slot||!Number.isSafeInteger(owner)||owner<=0)return
  const key='mf.floor.seen.'+owner
  let panel,card,items,disposed=false
  const opening=document.querySelector('dialog.opening-shift[open]')
  const valid=()=>!disposed&&slot.isConnected&&host.contains(slot)&&current()
  let latest=posts
  function close(){
    if(disposed)return
    disposed=true
    opening?.removeEventListener('close',present)
    const focused=panel?.open||card?.matches(':focus-within')
    panel?.close()
    card?.remove()
    slot.hidden=false
    if(focused&&slot.isConnected&&current())slot.querySelector('.roof-feature:not([hidden])')?.focus({preventScroll:true})
    if(card&&slot.isConnected)slot.dispatchEvent(new Event('maxi:recap-change',{bubbles:true}))
    latest=items=panel=card=null
  }
  function present(){
    if(!valid()||document.hidden||new URLSearchParams(location.search).has('post'))return close()
    try{
      const previous=Number(localStorage.getItem(key)),now=Date.now()
      const result=returnPicks(latest,owner,previous,now,prefs)
      items=result.items
      if(items.length&&(slot.matches(':focus-within,:hover')||window.scrollY>20||
        slot.dataset.spot!=='pad'||document.querySelector('dialog[open]')))return close()
      if(!Number.isSafeInteger(previous)||previous<=0||previous>now||result.cursor>previous)
        localStorage.setItem(key,String(result.cursor||now))
    }catch{return close()}
    if(!items.length)return close()
    card=node('section','roof-recap')
    card.setAttribute('aria-label','While you were away')
    card.dataset.postIds=items.map(i=>i.post.id).join(',')
    card.innerHTML='<button class="return-open" type="button" aria-haspopup="dialog"><i aria-hidden="true"></i><span><small>Since last visit</small><strong><span></span><b></b></strong></span><em>Catch up</em></button>'+
      '<button class="return-dismiss" type="button" aria-label="Dismiss and show Arcade" title="Dismiss and show Arcade"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg></button>'
    card.querySelector('strong span').textContent=compact(items[0].post.author,36)
    card.querySelector('strong b').textContent=items.length>1?' + '+(items.length-1)+' more':' posted'
    card.querySelector('.return-dismiss').onclick=close
    card.querySelector('.return-open').onclick=()=>{
      if(!unchanged())return close()
      if(!panel?.open)panel=openList(host,items,owner,unchanged,close)
    }
    slot.before(card)
    slot.hidden=true
    slot.dispatchEvent(new Event('maxi:recap-change',{bubbles:true}))
  }
  function unchanged(){
    if(!valid())return false
    return items.every(({post})=>{
      const live=latest.find(p=>p?.id===post.id)
      return isPublicPost(live,owner)&&live.employeeId===post.employeeId&&live.body===post.body&&
        live.author===post.author&&live.createdAt===post.createdAt&&live.following===post.following
    })
  }
  // If the opening bell is on top, don't mark anything seen behind it.
  if(opening)opening.addEventListener('close',present,{once:true})
  else present()
  return rows=>{
    if(disposed)return
    if(!Array.isArray(rows)||!valid())return close()
    latest=rows
    if(items&&!unchanged())close()
  }
}
