'use strict'
const $=s=>document.querySelector(s)
const page=$('#room'),panel=$('#panel'),dialog=$('dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const action=(a,label,n=0,cls='')=>`<button type="button" data-do="${a}" data-id="${n}" class="${cls}">${esc(label)}</button>`
const token=()=>localStorage.getItem('maxi.employee.session.v1')
const session=token(),params=new URLSearchParams(location.search)
const room=Number(params.get('room'))||0,invite=location.hash.slice(1)
let data,index,reply=0,older=[],pending=false,revision=0,timer,stamp='',sentSeen=0
const url='/groups/?room='
const go=id=>location.assign(url+id)
function reset(){
 revision++;data=index=null;dialog.close();document.body.replaceChildren();location.reload()
}
addEventListener('storage',()=>{if(session!==token())reset()})
addEventListener('pageshow',e=>{if(e.persisted)reset()})
function feedback(msg){
 const el=dialog.open?$('#notice'):$('#status')
 el.hidden=false;el.textContent=msg
 clearTimeout(timer);timer=setTimeout(()=>{el.textContent='';el.hidden=true},4500)
}
async function api(args={},write=false){
 const r=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/gather/rooms'+(write?'':'?'+new URLSearchParams(args)),{
  method:write?'POST':'GET',headers:{Authorization:'Bearer '+session,...write?{'Content-Type':'application/json'}:{}},
  body:write?JSON.stringify(args):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)
 })
 if(session!==token()){reset();throw Error('Account changed.')}
 const result=await r.json().catch(()=>null)
 if(!r.ok||!result?.success)throw Object.assign(Error(result?.error||'Team chats are temporarily unavailable.'),{status:r.status})
 return result
}
const write=(action,other={})=>api({room,action,...other},true)
const modal=html=>{panel.innerHTML=html+'<p id="notice" role="status"></p>';if(!dialog.open)dialog.showModal()}
const mine=()=>index.mine.map(x=>`<a class="tile ${x.id===room?'current':''}" href="${url+x.id}"><b class="badge">${esc(Array.from(x.name)[0].toUpperCase())}</b><span>${esc(x.name)}<small>${x.role}${x.muted?' · Muted':''}</small></span>${x.requests?'<em>'+x.requests+' requests</em>':!x.muted&&x.unread?'<em>'+x.unread+'</em>':''}</a>`).join('')
async function home(){
 index=await api()
 $('#list').innerHTML=mine()||'<p>Your chats will appear here.</p>'
 if(room)return
 if(invite){
  page.innerHTML='<div class="landing"><small>INVITATION</small><h2>Join a team chat</h2><p>Send a request to the team admins. You’ll see the conversation here once approved.</p>'+action('join','Request access',0,'primary')+'</div>'
  return
 }
 page.innerHTML=`<div class="landing"><small>MAXI FRIENDS / NETWORK</small><h2>${index.mine.length?'Bring your people together.':'Start your first team chat.'}</h2>
 <p>Bring your team into a private chat. Anyone with an account can request to join a listed chat.</p>
 ${action('new','Create a team chat',0,'primary')} <a href="/teams/">Browse projects</a>
 <h3>Discover teams</h3>${index.explore.map(x=>`<div class="who"><div><b>${esc(x.name)}</b><p>${esc(x.about)}</p></div>${x.role?'Requested':action('join','Request access',x.id)}</div>`).join('')||'<p>No listed chats yet. Private groups stay off this list.</p>'}</div>`
 if(params.has('new')){history.replaceState(null,'','/groups/');params.delete('new');settings(true)}
}
async function checkCreation(form){
 const status=form.querySelector('[data-access]')
 try{
  const {canCreate}=await api({access:'create'})
  if(!form.isConnected||!dialog.open)return
  if(canCreate===false){
   status.innerHTML='Verify a Stupid MF NFT or join MAXI+ to create a chat. <a href="/membership/">Explore MAXI+</a>'
   form.querySelector('button').disabled=true
  }else status.textContent=canCreate===true?'Team chat access included.':''
 }catch{
  status.textContent='We’ll check your access again when you create the chat.'
 }
}
function settings(create){
 const r=create?{}:data.details
 modal(`<h2>${create?'New team chat':'Team settings'}</h2>
 <form id="setup"><label>Name<input name="name" maxlength="48" required placeholder="The Breakfast Club" value="${esc(r.name)}"></label>
 <label>About<textarea name="about" maxlength="180" placeholder="What brings you together?">${esc(r.about)}</textarea></label>
 ${create&&index.origins.length?`<label>Link to a project<select name="source"><option value="">Independent group</option>${index.origins.map(s=>`<option value="${esc(s.key)}">${esc(s.name)}</option>`).join('')}</select></label><small>Project members still need approval.</small>`:''}
 <label><input name="listed" type="checkbox" ${r.listed?'checked':''}> List in Discover</label>
 <p>Off means invite only. Listing shares the name and description. Only approved members see messages and history.</p>
 ${create?'<p role="status" data-access>Checking team chat access…</p>':''}
 <button class="primary">${create?'Create chat':'Save changes'}</button></form>`)
 if(create)checkCreation($('#setup'))
 $('#setup').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,values=Object.fromEntries(new FormData(form)),submit=form.querySelector('button')
  submit.disabled=true
  try{
   const res=await write(create?'create':'settings',{...values,listed:values.listed==='on'})
   if(create)go(res.room)
   else{dialog.close();await refresh();await home()}
  }catch(err){feedback(err.message)}finally{submit.disabled=false}
 }
}
const admin=()=>['owner','admin'].includes(data.me.role)
function members(){
 const {details:r,me,members}=data,owner=me.role==='owner'
 const link=r.invite?location.origin+'/groups/#'+r.invite:''
 const source=index.origins.find(x=>x.key===r.source)
 modal(`<h2>${esc(r.name)}</h2><p>${esc(r.about)}</p><small>${r.listed?'Listed':'Invite only'}${source?' · '+esc(source.name):''}</small>
 ${admin()?`<h3>Invite friends</h3>${r.expires>Date.now()?`<input aria-label="Invite link" readonly value="${esc(link)}">${action('copy','Copy invite link')}<small>Expires ${new Date(r.expires).toLocaleDateString()}. Approval required.</small>`:'Link expired.'} ${owner?action('rotate','Replace link'):''}`:''}
 <h3>Members & requests</h3>${members.map(p=>`<div class="who"><div>${p.public?'<a href="/people/'+p.person+'">'+esc(p.name)+'</a>':esc(p.name)}<small>${p.role}</small></div><span>${p.role==='pending'?action('approve','Approve',p.person)+action('reject','Decline',p.person):p.role==='member'&&admin()?(owner?action('promote','Make admin',p.person):'')+action('remove','Remove',p.person,'danger'):owner&&p.role==='admin'?action('demote','Demote',p.person):''}</span></div>`).join('')}
 ${action('mute',me.muted?'Unmute':'Mute alerts')} ${owner?action('edit','Edit team'):action('leave','Leave chat',0,'danger')}`)
}
function board(){
 const items=data.board
 const section=(kind,title,empty)=>{
  const rows=items.filter(i=>i.kind===kind).sort((a,b)=>a.starts-b.starts)
  return '<h3>'+title+'</h3>'+(rows.map(i=>`<div class="who"><div>${i.path?'<a href="'+esc(i.path)+'">'+esc(i.label)+'</a><small>'+esc(i.path)+'</small>':esc(i.label)+'<small>'+new Date(i.starts).toLocaleString()+'</small>'}</div>${admin()||i.author===data.viewer?action('unboard','Remove',i.id):''}</div>`).join('')||'<p>'+empty+'</p>')
 }
 modal(`<h2>Team board</h2><p>Shared with members of this chat.</p>
 <form id="add-item"><label>Add to board<select name="kind"><option value="market">Market chart</option><option value="live">Live channel</option>${admin()?'<option value="event">Team event</option>':''}</select></label>
 <label>Title<input name="label" required maxlength="64"></label>
 <label id="link-box">MAXI Friends link<input name="link" type="url" required maxlength="320" placeholder="https://maxifriends.com/markets/…"></label>
 <label hidden id="time-box">Local start time<input name="time" type="datetime-local"></label>
 <button class="primary">Add to board</button></form>
 ${section('event','Events','No scheduled events.')}${section('market','Shared watchlist','Save a link from a token chart.')}${section('live','Watch together','Add a channel link from Live.')}`)
 const form=$('#add-item')
 form.elements.kind.onchange=()=>{
  const event=form.elements.kind.value==='event'
  $('#link-box').hidden=event;$('#time-box').hidden=!event
  form.elements.link.disabled=event;form.elements.time.required=event
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const values=Object.fromEntries(new FormData(form))
  form.querySelector('button').disabled=true
  try{
   await write('board',{...values,starts:Date.parse(values.time)})
   await refresh()
   if(dialog.open)board()
  }catch(err){feedback(err.message)}finally{form.querySelector('button').disabled=false}
 }
}
function body(text){
 return text.split(/(https:\/\/(?:www\.)?maxifriends\.com\/[^\s]+|\$[A-Za-z0-9]{1,16}\b)/g).map((s,i)=>{
  if(i%2===0)return esc(s)
  if(s.startsWith('$'))return '<a href="/markets/?search='+s.slice(1)+'">'+s+'</a>'
  try{
   const u=new URL(s)
   if(/^\/(markets|live|calendar|c|communities|people)(\/|$)/.test(u.pathname))return '<a href="'+esc(u.pathname+u.search+u.hash)+'">'+esc(s)+'</a>'
  }catch{}
  return esc(s)
 }).join('')
}
const quote=m=>m?esc(m.name+' · '+m.body.slice(0,100)):'Earlier message'
function draw(force=false){
 const {chat,me,details:r,viewer,members}=data
 if(!page.classList.contains('open')){
  document.body.classList.add('inchat');page.className='open'
  page.innerHTML=`<div class="row top"><a class="back" href="/groups/" aria-label="All chats">Back</a><div><h2></h2><small></small></div>${action('boardView','Board')}${action('members','Members')}</div>
   <div id="pin" hidden></div><div class="scroll"><div id="chat" role="log"></div></div>
   <footer><div id="reply" hidden></div><form class="compose"><textarea rows="1" aria-label="Message" maxlength="800" placeholder="Write a message…" required></textarea><button class="primary">Send</button></form></footer>`
  $('.compose').onsubmit=send
  const input=$('.compose textarea')
  input.oninput=()=>{input.style.height='48px';input.style.height=input.scrollHeight+'px'}
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();$('.compose').requestSubmit()}}
 }
 $('.top h2').textContent=r.name
 $('.top small').textContent=members.filter(x=>x.role!=='pending').length+' members · '+(r.listed?'Listed':'Private')
 const num=members.filter(x=>x.role==='pending').length
 $('[data-do="members"]').textContent=num?'Requests ('+num+')':'Members'
 const all=[...older,...chat],byId=new Map(all.map(m=>[m.id,m]))
 const pin=data.pinned||byId.get(r.pin)
 $('#pin').hidden=!pin
 if(pin)$('#pin').innerHTML='Pinned · '+quote(pin)
 const key=JSON.stringify([all,me.role,r.pin])
 if(key===stamp&&!force)return
 const box=$('.scroll'),bottom=box.scrollHeight-box.scrollTop-box.clientHeight<90
 stamp=key
 $('#chat').innerHTML=(all.length>=60&&all.length%60===0?action('older','Earlier messages'):'')+
 (all.map(m=>`<article class="${m.author===viewer?'self':''}"><small>${esc(m.name)} · ${new Date(m.created).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small><div class="bubble">${m.reply?'<div class="quote">'+quote(byId.get(m.reply))+'</div>':''}${body(m.body)}</div>
 <div class="tools"><button data-do="heart" data-id="${m.id}" aria-label="Like" aria-pressed="${!!m.liked}">${m.liked?'Liked':'Like'} ${m.hearts||''}</button>${action('reply','Reply',m.id)}${admin()?action('pin',r.pin===m.id?'Unpin':'Pin',m.id):''}${admin()||m.author===viewer?action('delete','Delete',m.id):''}</div></article>`).join('')||
 '<div class="landing"><h2>Say hello.</h2><p>Share a MAXI Friends chart, a live stream or a $ticker to get the conversation going.</p>'+(admin()?action('members','Invite friends'):'')+'</div>')
 if(bottom||force)box.scrollTop=box.scrollHeight
}
async function refresh(force=false){
 if(!room)return
 const seq=++revision
 try{
  const next=await api({room})
  if(seq!==revision)return
  if(data&&next.me.role!==data.me.role)dialog.close()
  if(older.length&&next.chat[0]?.id!==data?.chat[0]?.id)older=[]
  data=next;draw(force)
  const last=data.chat.at(-1)?.id
  if(!document.hidden&&last>Math.max(sentSeen,data.me.seen)&&$('.scroll').scrollTop+$('.scroll').clientHeight>=$('.scroll').scrollHeight-90){
   await write('seen',{message:last});sentSeen=last
   const entry=index.mine.find(x=>x.id===room)
   if(entry){entry.unread=0;$('#list').innerHTML=mine()}
  }
 }catch(err){
  if([401,403,404].includes(err.status)){dialog.close();data=null;older=[];page.replaceChildren();location.replace('/groups/');return}
  feedback(err.message)
 }
}
async function send(e){
 e.preventDefault()
 const input=$('.compose textarea'),body=input.value.trim()
 if(pending||!body)return
 const nonce=input.dataset.nonce||crypto.randomUUID()
 input.dataset.nonce=nonce;pending=true;input.readOnly=true
 try{
  await write('post',{body,message:reply,nonce})
  input.value='';input.style.height='48px';delete input.dataset.nonce;reply=0;$('#reply').hidden=true
  await refresh(true)
 }catch(err){feedback(err.message);input.addEventListener('input',()=>delete input.dataset.nonce,{once:true})}
 finally{pending=false;input.readOnly=false;input.focus()}
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]')
 if(!el)return
 const a=el.dataset.do,n=Number(el.dataset.id)
 el.disabled=true
 try{
  if(!session)return login()
  if(a==='new')return settings(true)
  if(a==='edit')return settings(false)
  if(a==='join'){
   await write('join',{invite,room:n})
   el.textContent='Requested';el.removeAttribute('data-do');feedback('Request sent. Check your team chats for approval.');return
  }
  if(a==='members')return members()
  if(a==='boardView')return board()
  if(a==='unboard'){
   await write('unboard',{message:n});await refresh()
   if(dialog.open)board()
   return
  }
  if(a==='copy'){
   const input=$('dialog input');input.select()
   try{await navigator.clipboard.writeText(input.value);feedback('Invite link copied')}catch{feedback('Copy the selected invite link.')}
   return
  }
  if(!data)return
  const m=[...older,...data.chat].find(x=>x.id===n)
  if(a==='older'){
   const box=$('.scroll'),height=box.scrollHeight
   const prev=await api({room,before:(older[0]||data.chat[0]).id})
   older=[...prev.chat,...older];draw();box.scrollTop+=box.scrollHeight-height
   if(prev.chat.length<60)$('#chat [data-do="older"]')?.remove()
   return
  }
  if(a==='reply'){
   reply=n;$('#reply').hidden=!n;$('#reply').innerHTML=quote(m)+' '+action('reply','Cancel')
   $('.compose textarea').focus();return
  }
  if(['delete','leave','rotate','remove','promote','reject'].includes(a)&&!confirm(el.textContent+'?'))return
  await write(a,{peer:n,message:a==='pin'&&data.details.pin===n?0:n,value:a==='heart'?!m?.liked:!data.me.muted})
  if(a==='leave')return location.assign('/groups/')
  await refresh()
  if(dialog.open)members()
 }catch(err){feedback(err.message)}finally{el.disabled=false}
})
function login(){
 sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
 sessionStorage.setItem('maxi.guest.signin','1')
 location.assign('/')
}
function viewport(){
 if(!window.visualViewport)return
 document.documentElement.style.setProperty('--vh',visualViewport.height+'px')
 document.documentElement.style.setProperty('--vy',visualViewport.offsetTop+'px')
}
window.visualViewport?.addEventListener('resize',viewport)
window.visualViewport?.addEventListener('scroll',viewport)
viewport()
async function start(){
 if(!session){
  page.innerHTML='<div class="landing"><h2>Join your team</h2><p>Sign in to see your chats or request access with an invitation.</p>'+action('login','Sign in',0,'primary')+'</div>'
  return
 }
 try{await home();await refresh(true)}
 catch(err){feedback(err.message);page.innerHTML='<div class="landing"><a href="">Retry team chats</a></div>';return}
 async function poll(){
  if(!document.hidden){
   if(room)await refresh()
   else if(!dialog.open&&!invite&&!params.has('new'))await home().catch(()=>{})
  }
  setTimeout(poll,room?6000:20000)
 }
 setTimeout(poll,6000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
}
start()
