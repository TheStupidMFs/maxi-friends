import {source,clip,trackPlayer} from './live/clip.js?v=shield1'
import {channelPlan, matchesChannel, showTime} from './live/guide.js?v=2'

const API = 'https://maxi-friends-beta.foolyonsol.workers.dev'
const FALLBACK = '/assets/maxi.svg'
const SESSION = 'maxi.employee.session.v1'
const params = new URLSearchParams(location.search)
let requested = params.get('channel')
const $ = selector => document.querySelector(selector)
const shell = $('.live-layout'), main = $('.live-main')
const escapeHtml = MF.esc
let activeUid = '', directoryKey = '', loading = false, lastConfirmed = 0
let chatTimer = 0, lastMessageId = 0
let plan, view = 'all', chatOpen = true, theater = false, theaterChat = false

function updateMode() {
  const show = !!activeUid && (theater ? theaterChat : chatOpen)
  document.body.classList.toggle('theater',theater)
  document.body.classList.toggle('mf-popout',!!activeUid && params.get('pop')==='1')
  shell.classList.toggle('has-channel',!!activeUid)
  shell.classList.toggle('chat-hidden',!show)
  $('#toggle-chat').hidden = $('#theater').hidden = !activeUid
  $('#toggle-chat').setAttribute('aria-expanded',String(show))
  $('#theater').setAttribute('aria-pressed',String(theater))
  $('#theater span').textContent = theater ? 'Exit theater' : 'Theater'
  if (!show && $('.live-chat')?.contains(document.activeElement)) $('#toggle-chat').focus()
}
function toggleChat(){
  if (theater) theaterChat = !theaterChat
  else chatOpen = !chatOpen
  updateMode()
  if (!shell.classList.contains('chat-hidden')) {
    const log = $('.chat-log')
    if(log && $('.chat-jump').hidden) log.scrollTop=log.scrollHeight
    refreshChat?.()
  }
}
$('#toggle-chat').onclick = toggleChat
$('#theater').onclick = () => {
  theater = !theater
  theaterChat = false
  updateMode()
  window.scrollTo(0,0)
}
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && theater && !document.querySelector('dialog[open]')) {
    $('#theater').click()
    $('#theater').focus()
  }
})
$('#browse-guide').onclick=event=>{
  event.preventDefault()
  $('#guide').focus({preventScroll:true})
  $('#guide').scrollIntoView({block:'start'})
}

async function load(){
  if (loading || document.hidden) return
  loading = true
  try {
    const response = await fetch(API+'/stream/channels',{cache:'no-store',signal:AbortSignal.timeout(11000)})
    const data = await response.json()
    if (!response.ok || !data.success || !Array.isArray(data.channels)) throw Error()
    const next = channelPlan(data.channels,requested,activeUid)
    // A short interruption in signal checks should not eject a viewer.
    if (activeUid && next.target?.uid===activeUid && next.target.inputState==='checking' && !next.target.isLive) throw Error()
    const key = planKey(next)
    if (key!==directoryKey) {
      plan = next
      renderStage()
      renderGuide()
      directoryKey = key
    }
    document.body.classList.toggle('clips-first', !requested && !next.live.length)
    lastConfirmed = Date.now()
    $('#air-count').textContent = next.live.length+' on air'
    $('.live-player-badge')?.replaceChildren('LIVE')
  } catch {
    $('#air-count').textContent = 'Checking…'
    if (activeUid && Date.now()-lastConfirmed<90000) {
      $('.live-player-badge')?.replaceChildren('CHECKING SIGNAL')
      return
    }
    directoryKey=''
    stopPlayer()
    $('#browse-guide').hidden=$('#guide').hidden=true
    main.innerHTML='<div class="standby"><span>MAXI LIVE</span><h2>Reconnecting…</h2><p>We’ll check the channels again automatically.</p><button class="mf-action">Retry now</button></div>'
    main.querySelector('button').onclick=load
  } finally { loading=false }
}

function stopPlayer(){
  activeUid=''
  clearInterval(chatTimer)
  refreshChat=null
  theater=false
  updateMode()
}
function planKey(next){
  return JSON.stringify([next.ordered,next.upcoming.map(c=>c.uid),next.selected?.uid,requested])
}

// Switch from the last confirmed directory, keeping the viewer's search and filters.
function tune(uid){
  requested=uid
  document.body.classList.toggle('clips-first', !requested && !plan.live.length)
  plan=channelPlan(plan.ordered,requested,'')
  renderStage()
  renderGuide()
  directoryKey=planKey(plan)
  window.scrollTo(0,0)
  $('#stage').focus({preventScroll:true})
}
$('#channel-results').addEventListener('click',event=>{
  const link=event.target.closest('.channel-link')
  if(!link || event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return
  if(!plan || Date.now()-lastConfirmed>20000)return
  const url=new URL(link.href)
  const uid=url.searchParams.get('channel')
  if(!uid)return
  event.preventDefault()
  history.pushState(null,'',url)
  tune(uid)
})
window.addEventListener('popstate',()=>{
  const uid=new URLSearchParams(location.search).get('channel')
  if(uid===requested)return
  if(!plan || Date.now()-lastConfirmed>20000){location.reload();return}
  tune(uid)
})

function channelLink(item){return '/live/?channel='+encodeURIComponent(item.uid)}
function viewerButtons(item,playing){
  const buttons=document.createElement('div')
  buttons.className='mf-buttons'
  buttons.innerHTML='<button class="mf-action follow-live">Get alerts</button><button class="mf-action" title="Copy channel link">Copy link</button>'
  const url=location.origin+channelLink(item)
  MF.alerts(buttons.firstChild,item.employeeId)
  buttons.lastChild.onclick=async event=>{
    const b=event.currentTarget
    try{await navigator.clipboard.writeText(url);b.textContent='Copied!';setTimeout(()=>b.textContent='Copy link',2200)}
    catch{window.prompt('Copy channel link',url)}
  }
  if(playing){
    const pop=document.createElement('button')
    pop.className='mf-action'
    pop.textContent='Pop out'
    pop.onclick=()=>window.open(url+'&pop=1','_blank','noopener,width=800,height=450')
    buttons.append(pop)
    if(source(item)){
      const cut=document.createElement('button')
      cut.className='mf-action mx-clip'
      cut.textContent='Clip'
      cut.onclick=()=>clip(item,$('#cloudflare-player'))
      buttons.prepend(cut)
    }
  }
  if(item.employeeId)buttons.insertAdjacentHTML('beforeend','<button data-shake="'+Number(item.employeeId)+'"></button>')
  return buttons
}
// A viewer can save an upcoming show locally without becoming its host.
async function saveShow(button,creator){
  const session=MF.token()
  if(!session)return MF.login()
  button.disabled=true
  try{
    const [{person},{edit}]=await Promise.all([MF.api('/shift/state'),import('./daily-plans.js?v=nav3')])
    if(!button.isConnected)return
    if(!person?.id||session!==MF.token()||window.MFAccount?.current()===false)throw Error()
    const starts=new Date(creator.nextShow)
    if(+starts<=Date.now())throw Error()
    const name=creator.displayName||'Creator'
    edit(person.id,{starts,type:'Stream',channel:creator.uid,
      title:('Watch '+name+(creator.title?' · '+creator.title:'')).slice(0,80)})
  }catch{
    if(button.isConnected)button.textContent='Couldn’t open Calendar · Retry'
  }finally{button.disabled=false}
}
let spotlight=''
// The service uses “Live” as a default category, even while a channel is offline.
const categoryLabel=c=>!c.category||/^live$/i.test(c.category.trim())?'Community':c.category
function renderStage(){
  const {live,selected:channel,target,upcoming,ordered}=plan
  if(!channel){
    stopPlayer()
    const creator=requested?target:ordered.find(c=>c.uid===spotlight)||upcoming[0]||ordered[0]
    const scheduled=creator&&upcoming.includes(creator)
    const checking=creator?.inputState==='checking'
    const title=requested&&!target?'Channel unavailable':creator?creator.displayName||'Creator':'Between broadcasts'
    const note=scheduled?showTime(creator.nextShow):live.length?'Other creators are on air now.':
      requested&&!target?'Check the channel link or browse the guide.':creator?'':'Explore recent clips or start your own broadcast.'
    const tag=scheduled?(creator===upcoming[0]?'UP NEXT':'SCHEDULED'):checking?'CHECKING SIGNAL':creator?'OFFLINE · CREATOR SPOTLIGHT':'MAXI LIVE'
    main.innerHTML=`<section class="standby signal">
      <div class="spotlight-body">
        <div class="signal-avatar">${creator?creatorPhoto(creator,128):''}</div>
        <div class="signal-copy">
          <div class="signal-head">
            <span>${tag}</span>
            <h2>${escapeHtml(title)}</h2>
            ${creator?'<strong>'+escapeHtml(scheduled&&creator.title||categoryLabel(creator))+'</strong>':''}
          </div>
          ${note?'<p>'+escapeHtml(note)+'</p>':''}
        </div>
        <div class="tune">
          ${scheduled?'<button type="button" id="save-show" aria-haspopup="dialog">Add to calendar</button>':''}
          ${!requested&&ordered.length>1?'<button type="button" id="surf">Next creator</button>':''}
          <a class="standby-link" href="${requested?'/live/':creator?'#guide':'/creator-studio/'}">${live.length?'Watch live':requested?'Browse Live':creator?'Channel guide' :'Go live'}</a>
          ${!creator&&!requested?'<a href="#clips">Browse clips</a>':''}
        </div>
      </div>
    </section>`
    if(creator)main.querySelector('.signal-copy').append(viewerButtons(creator,false))
    if($('#save-show'))$('#save-show').onclick=event=>saveShow(event.currentTarget,creator)
    if($('#surf'))$('#surf').onclick=()=>{
      spotlight=ordered[(ordered.indexOf(creator)+1)%ordered.length].uid
      renderStage()
      $('#surf')?.focus({preventScroll:true})
    }
    return
  }
  const name=escapeHtml(channel.displayName || 'Creator')
  const same=activeUid===channel.uid && $('#cloudflare-player')
  if(!same){
    activeUid=channel.uid
    const profile='/people/'+Number(channel.employeeId)
    main.innerHTML=`<div class="watch-shell">
      <div class="watch-content">
        <div class="player-wrap"><iframe id="cloudflare-player" referrerpolicy="origin" title="${name} live on Maxi Friends" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><div class="live-player-badge">LIVE</div></div>
        <div class="stream-info">
          <a class="stream-avatar" href="${profile}"><img width="28" height="28" alt="${name} profile"></a>
          <div><p><a href="${profile}"><b>${name}</b></a><span class="category"></span></p><h2 id="stream-title"></h2></div>
        </div>
        <details class="creator-about"><summary>About ${name}</summary><p></p><a href="${profile}">View profile</a></details>
      </div>${chatMarkup(channel)}</div>`
    trackPlayer($('#cloudflare-player'),channel)
    $('.stream-info').after(viewerButtons(channel,true))
    updateMode()
    if(params.get('pop')!=='1') startChat(channel)
  }
  const image=$('.stream-avatar img')
  if(image.getAttribute('src')!==(channel.avatarUrl||FALLBACK))image.src=channel.avatarUrl||FALLBACK
  image.alt=(channel.displayName||'Creator')+' profile'
  $('.stream-info p b').textContent=channel.displayName||'Creator'
  $('.category').textContent=channel.category||'Live'
  $('#stream-title').textContent=channel.title||`${channel.displayName||'A creator'} is live`
  $('.creator-about summary').textContent='About '+(channel.displayName||'the creator')
  $('.creator-about p').innerHTML=MF.linkCoins(channel.notificationMessage||'')
  $('.creator-about p').hidden=!channel.notificationMessage
}

const search=$('#find-channel'), genre=$('#genre')
function renderGuide(){
  $('#browse-guide').hidden=$('#guide').hidden=false
  const current=genre.value
  const categories=[...new Set(plan.ordered.map(categoryLabel))].sort()
  genre.replaceChildren(new Option('Category',''),...categories.map(c=>new Option(c,c)))
  genre.value=categories.includes(current)?current:''
  genre.hidden=categories.length<2
  const upcoming=new Set(plan.upcoming)
  $('#channel-results').innerHTML=plan.ordered.map(item=>{
    const watching=item.uid===activeUid, onAir=item.isLive===true, scheduled=upcoming.has(item)
    const status=watching?'Watching':onAir?'Live':scheduled?'Upcoming':item.inputState==='checking'?'Checking':'Offline'
    const name=escapeHtml(item.displayName||'Creator')
    const line=scheduled?showTime(item.nextShow):onAir?item.title:''
    return `<article class="channel-row ${onAir?'on-air':''} ${watching?'watching':''}">
      ${creatorPhoto(item,44)}
      <a class="channel-link" href="${watching?'#stage':channelLink(item)}">
        <div><b>${name}</b><small>${escapeHtml(categoryLabel(item))}</small></div>
        <div class="show-desc">${scheduled?'<b>'+escapeHtml(item.title)+'</b>':''}${escapeHtml(line)}</div>
        <span class="channel-status">${watching?'<i aria-hidden="true"></i>':''}${status}</span>
      </a>
      <button data-shake="${Number(item.employeeId)}"></button>
    </article>`
  }).join('')
  const back=$('.watching .channel-link')
  if(back)back.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    history.replaceState(history.state,'','#stage')
    window.scrollTo(0,0)
    $('#stage').focus({preventScroll:true})
  }
  applyGuide()
}
function applyGuide(){
  if(!plan)return
  const allowed=new Set(view==='live'?plan.live:view==='upcoming'?plan.upcoming:plan.ordered)
  let shown=0
  Array.from($('#channel-results').children).forEach((row,i)=>{
    const c=plan.ordered[i]
    row.hidden=!allowed.has(c)||!matchesChannel({...c,category:categoryLabel(c)},search.value,genre.value)
    if(!row.hidden)shown++
  })
  const empty=$('#guide-empty')
  empty.hidden=!!shown
  $('#channel-results').hidden=!shown
  $('#guide-reset').hidden=!plan.ordered.length || !!shown
  empty.querySelector('[role=status]').textContent=search.value.trim()||genre.value?'No channels match these filters.':view==='upcoming'?'No upcoming shows scheduled.':view==='live'?'No one is on air right now.':'No public channels yet.'
  for(const btn of document.querySelectorAll('[data-view]'))btn.setAttribute('aria-pressed',String(btn.dataset.view===view))
}
$('#guide-reset').onclick=()=>{
  view='all'
  search.value=genre.value=''
  applyGuide()
  search.focus()
}
search.oninput=genre.onchange=applyGuide
for(const btn of document.querySelectorAll('[data-view]'))btn.onclick=()=>{view=btn.dataset.view;applyGuide()}

let refreshChat


function creatorPhoto(item, size=42) {
  const id=Number(item?.employeeId)
  const photo=`<img width="${size}" height="${size}" src="${escapeHtml(item?.avatarUrl || FALLBACK)}" alt="${escapeHtml(item?.displayName || 'Creator')}">`
  return Number.isSafeInteger(id) && id>0 ? `<a class="creator-photo" href="/people/${id}" aria-label="${escapeHtml(item.displayName)} profile">${photo}</a>` : photo
}


function chatMarkup(channel){
  return `<aside id="room-chat" class="live-chat" data-channel="${escapeHtml(channel.uid)}">
    <header><div><i></i><b>Live chat</b></div><button class="chat-close" type="button" aria-label="Hide chat">×</button></header>
    <div class="chat-messages"><div class="chat-log" role="log" aria-live="polite" tabindex="0"><div class="chat-state">Opening chat…</div></div>
      <button class="chat-jump" hidden>New messages</button></div>
    <div class="chat-status" role="status"></div>
    <form class="chat-composer">
      <textarea maxlength="280" rows="2" placeholder="Say something…" aria-label="Chat message"></textarea>
      <div><span class="chat-count">0/280</span><button type="submit">Send</button></div>
    </form>
  </aside>`
}

async function chatFetch(url, options) {
  const session = localStorage.getItem(SESSION);
  const response = await fetch(url, {signal:AbortSignal.timeout(12000),...options});
  window.MFAccount?.checkResponse(session,response);
  return response;
}

function authHeaders() {
  const token = localStorage.getItem(SESSION);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchChat(channel, append = false) {
  const log = document.querySelector('.chat-log');
  if (!log || activeUid !== channel.uid) return;
  const firstId=Number(log.querySelector('[data-message-id]')?.dataset.messageId)
  const cursor=append && lastMessageId ? '&afterId='+lastMessageId+(firstId?'&firstId='+firstId:'') : ''
  const response = await chatFetch(`${API}/stream/chat?channel=${encodeURIComponent(channel.uid)}${cursor}`, { headers: authHeaders(), cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw new Error(data.error || 'Chat is unavailable.');
  if (!log.isConnected || activeUid !== channel.uid) return;
  document.querySelector('.live-chat')?.classList.toggle('can-moderate', Boolean(data.viewer?.canModerate));
  const messages = Array.isArray(data.messages) ? data.messages : [];
  const jump = $('.chat-jump')
  const pinned = !append || log.scrollHeight-log.clientHeight-log.scrollTop<32
  const logTop = log.getBoundingClientRect().top
  const anchor = !pinned && [...log.children].find(el=>el.getBoundingClientRect().bottom>logTop)
  const top = anchor && anchor.getBoundingClientRect().top
  if (append && (data.removedIds?.length || data.activeIds)) {
    const active = Array.isArray(data.activeIds) ? new Set(data.activeIds) : null
    const removed = new Set(data.removedIds)
    for (const item of log.querySelectorAll('[data-message-id]')) {
      const id=Number(item.dataset.messageId)
      if (active ? !active.has(id) : removed.has(id)) item.remove()
    }
  }
  let added = false
  if (!append || log.querySelector('.chat-state')) log.innerHTML = '';
  messages.forEach(message => {
    if (log.querySelector(`[data-message-id="${Number(message.id)}"]`)) return;
    added = true
    log.insertAdjacentHTML('beforeend', messageMarkup(message, Boolean(data.viewer?.canModerate)));
    lastMessageId = Math.max(lastMessageId, Number(message.id || 0));
  });
  if (!log.children.length) log.innerHTML = '<div class="chat-state">Chat is quiet. Say what’s up.</div>';
  while(log.childElementCount>250) log.firstElementChild.remove()
  if (anchor?.isConnected) log.scrollTop+=anchor.getBoundingClientRect().top-top
  if (!log.querySelector('[data-message-id]')) jump.hidden=true
  if (added && pinned) {
    log.scrollTop=log.scrollHeight
    jump.hidden=true
  } else if (added) jump.hidden=false
  const composer = document.querySelector('.chat-composer');
  if (composer) {
    composer.classList.toggle('guest', !data.viewer?.signedIn);
    const textarea = composer.querySelector('textarea');
    const restricted = data.viewer?.signedIn && data.viewer.canSend === false
    textarea.disabled = Boolean(restricted)
    textarea.placeholder = restricted ? 'Chat is read-only for you in this channel.' : data.viewer?.signedIn ? 'Say something…' : 'Sign in to join the chat'
    textarea.readOnly = !data.viewer?.signedIn || Boolean(restricted)
    const send = composer.querySelector('button')
    send.disabled = Boolean(restricted) || composer.dataset.sending==='1'
    send.textContent = restricted ? 'Read only' : data.viewer?.signedIn?'Send':'Sign in to chat'
  }
}

function messageMarkup(message, canModerate) {
  const avatar = escapeHtml(message.avatarUrl || FALLBACK);
  const badge = message.verified ? '<em title="Maxi Verified">MAXI</em>' : '';
  const time = message.createdAt ? new Date(`${message.createdAt}Z`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  return `<article class="chat-message" data-message-id="${Number(message.id)}"><a href="/people/${Number(message.employeeId)}"><img src="${avatar}" alt=""></a><div><header><a href="/people/${Number(message.employeeId)}"><b>${escapeHtml(message.displayName)}</b></a>${badge}<time>${escapeHtml(time)}</time></header><p>${MF.linkCoins(message.body)}</p></div>${canModerate ? `<button class="chat-delete" type="button" data-delete="${Number(message.id)}" aria-label="Delete message">×</button>` : ''}</article>`;
}

function startChat(channel) {
  clearInterval(chatTimer);
  lastMessageId = 0;
  const chat = document.querySelector('.live-chat');
  const form = chat?.querySelector('.chat-composer');
  const textarea = form?.querySelector('textarea');
  const status = chat?.querySelector('.chat-status');
  const log=chat.querySelector('.chat-log'),jump=chat.querySelector('.chat-jump')
  chat.querySelector('.chat-close').onclick=toggleChat
  jump.onclick=()=>{log.scrollTop=log.scrollHeight;jump.hidden=true;log.focus({preventScroll:true})}
  log.onscroll=()=>{if(log.scrollHeight-log.clientHeight-log.scrollTop<32)jump.hidden=true}
  textarea.onkeydown=event=>{
    if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&!matchMedia('(pointer: coarse)').matches){
      event.preventDefault()
      if(!form.querySelector('button').disabled)form.requestSubmit()
    }
  }
  textarea?.addEventListener('input', () => { chat.querySelector('.chat-count').textContent = `${textarea.value.length}/280`; });
  textarea?.addEventListener('click', () => {
    if (textarea.readOnly || !localStorage.getItem(SESSION)) {
      sessionStorage.setItem('maxi.auth.return', `/live/?channel=${channel.uid}`);
      if(window.maxiSignIn)return window.maxiSignIn()
      sessionStorage.setItem('maxi.guest.signin', '1');
      location.assign('/');
    }
  });
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    if (textarea.readOnly || !localStorage.getItem(SESSION)) return textarea.click();
    const message = textarea.value.trim();
    if (!message) return;
    if (textarea.disabled || form.dataset.sending==='1') return
    form.dataset.sending='1'
    form.querySelector('button').disabled = true;
    delete status.dataset.poll
    status.textContent = '';
    try {
      const response = await chatFetch(`${API}/stream/chat`, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: channel.uid, message }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || 'Message could not be sent.');
      if(textarea.value.trim()===message)textarea.value=''
      chat.querySelector('.chat-count').textContent=textarea.value.length+'/280'
      if(chat.isConnected){jump.click();textarea.focus({preventScroll:true});poll()}
    } catch (error) { status.textContent = error.message; }
    finally { delete form.dataset.sending; form.querySelector('button').disabled = textarea.disabled; }
  });
  chat?.addEventListener('click', async event => {
    const button = event.target.closest('[data-delete]');
    if (!button) return;
    button.disabled = true;
    try {
      const response = await chatFetch(`${API}/stream/chat/moderate`, { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: channel.uid, action: 'delete', messageId: Number(button.dataset.delete) }) });
      if (!response.ok || !(await response.json()).success) throw new Error('Message could not be removed.');
      button.closest('.chat-message')?.remove();
      poll()
    } catch (error) { status.textContent = error.message; button.disabled = false; }
  });
  let busy=false,loaded=false
  async function poll(){
    if(busy || !chat.isConnected || document.hidden || shell.classList.contains('chat-hidden'))return
    busy=true
    try{
      await fetchChat(channel,loaded)
      loaded=true
      if(status.dataset.poll){status.textContent='';delete status.dataset.poll}
    }catch{
      if(!loaded)log.textContent='Waiting for chat…'
      if(!status.textContent){status.textContent='Reconnecting to chat…';status.dataset.poll='1'}
    }finally{busy=false}
  }
  refreshChat=poll
  poll()
  chatTimer=setInterval(poll,2500)
}

load()
document.addEventListener('visibilitychange',()=>{load();refreshChat?.()})
setInterval(load,10000)
