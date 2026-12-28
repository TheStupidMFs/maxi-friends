const $=selector=>document.querySelector(selector)
const panel=$('#panel')
const params=new URLSearchParams(location.search)
const staff=params.get('desk')==='1'
const account=()=>{try{return localStorage.getItem('maxi.employee.session.v1')}catch{return null}}
const session=account()
const topics=['Account','Billing','Wallet','Privacy','Safety','Markets','Live','Coffee','Other']
const safe=value=>String(value??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const date=time=>new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const showError=(node,error)=>{node.textContent=error.name==='TimeoutError'?'No response yet. Check your tickets before resending.':error.message}
const warning='<p class="note">Never include passwords, wallet recovery phrases, card numbers, stream keys or sign-in codes.</p>'
window.addEventListener('storage',()=>{if(account()!==session)location.reload()})
window.addEventListener('pageshow',e=>{if(e.persisted&&account()!==session)location.reload()})
async function api(path,body={},guest=false){
 if(session!==account())throw Error('Account changed. Reload to continue.')
 const headers={'Content-Type':'application/json'}
 if(!guest&&session)headers.Authorization='Bearer '+session
 const res=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/help/'+(staff?'staff/':'')+path,{
  method:'POST',headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(18000),referrerPolicy:'no-referrer'
 })
 if(session!==account())throw Error('Account changed. Reload to continue.')
 if(res.status===401&&staff)throw Error('Sign in on the Floor with your manager account, then return to Manager Tools.')
 if(res.status===401)throw Error('Sign in again on the Floor or use a guest ticket.')
 const data=await res.json()
 if(!res.ok||!data.success)throw Error(data.error||'Unable to load support. Please try again.')
 return data
}
function bind(form,send){
 const error=form.querySelector('[role=alert]'),button=form.querySelector('button[type=submit]')
 form.onsubmit=async ev=>{
  ev.preventDefault()
  if(button.disabled)return
  button.disabled=true
  error.textContent=''
  try{await send(Object.fromEntries(new FormData(form)))}
  catch(err){showError(error,err)}
  finally{button.disabled=false}
 }
}
const faq=[
 [/scam|abuse|hack|phish|impersonat|fraud|report|spam|harass|stolen|unauthori|suspend|appeal/i,'Safety','Use Report on the post if available. For a safety issue or appeal, send the team a public link, approximate time and a short description. Keep credentials private.','Community Guidelines','/community-guidelines/'],
 [/refund|charged twice|duplicate charge/i,'Billing','We review each refund request individually. Include the charge date, amount and receipt reference if available. A request does not cancel renewal.','Request a review','/support/?topic=Billing&request=refund'],
 [/delet|erase|privacy|personal data|export/i,'Privacy','You can request a copy, correction or deletion through a private ticket. We verify the request before acting. Cancel any paid subscription separately.','Data requests','/account-deletion/'],
 [/coffee|beans|colombian/i,'Coffee','Use Notify me on the coffee page for launch updates. Joining the list does not place an order or charge you.','MAXI Coffee','/coffee/'],
 [/cancel|unsubscribe|stop.*(bill|renew)/i,'Billing','Open My Membership, select Manage billing and confirm cancellation in Stripe before your trial ends or the next charge. If you can’t get in, send a cancellation request.','My Membership','/membership/'],
 [/log ?in|sign.?in|login code|locked|password|account|email/i,'Account','Use the same sign-in method you first used. Email and wallet sign-ins may lead to different profiles. Check spam for a missing code. If you’re locked out, open a guest ticket.','Go to the Floor','/'],
 [/community watch|whale|nominate|public alert/i,'Markets','Track large swaps and unusual pool changes in Markets. Verified Stupid MF holders can nominate eligible Solana mints. Automated alerts are sampled and may miss trades. A nomination gives no community management rights.','Community Watch','/markets/#community-watch'],
 [/2,?222|nft gallery/i,'Account','The 2,222 features only brands that opt in. In Brand Slots, publish your brand and select the separate gallery option. You can remove it there at any time.','The 2,222','/collection/'],
 [/brand slot|business|storefront/i,'Account','Each verified Stupid MF unlocks one optional brand listing. Publish it in Network, add a website and choose whether to appear in The 2,222. A token community claim is separate.','Brand Slots','/shift/#membership'],
 [/wallet|nft|holder|phantom|solflare/i,'Wallet','Sign in with the wallet that holds your qualifying NFT. Check holder benefits under My Membership. Never enter a recovery phrase here.','My Membership','/membership/'],
 [/maxi\+|membership|stripe|charge|trial|bill|subscription|payment|renew|price/i,'Billing','When available, MAXI+ is $4.99 monthly or $49.99 yearly in USD plus tax. An eligible seven-day trial converts to paid access unless canceled. Manage an existing plan in My Membership.','Billing and refunds','/billing/'],
 [/claim|stuck|community page/i,'Markets','On an eligible token page, choose Claim community if you represent the project. Approval requires proof and review. This is separate from public tracking.','Find a token','/markets/'],
 [/market|chart|watchlist|token|coin|conviction/i,'Markets','Find a token in Markets and choose Watch to save it. Check the visibility setting before sharing your watchlist.','Markets','/markets/'],
 [/clip|stream|live|obs/i,'Live','Open a live stream and choose Clip when available. Pick a length and check the preview. If it fails, tell us the channel, device and approximate time. Broadcasters can find setup in Creator Studio.','Live streams','/live/'],
 [/clock|streak|bucks|reward/i,'Account','Sign in and clock in on the Floor once per Pacific day. My Membership shows your reward level. MAXI Bucks have no cash value.','Open the Floor','/'],
 [/ticket|support|manager|human|contact|person/i,'Other','Open a ticket below for a person to review. Check My tickets for replies, or paste the private code if you used guest access.','My tickets','/support/?tickets=1']
]
function assistant(){
 const log=$('#answers'),input=$('#ask input')
 function ask(text){
  if(!text.trim())return
  const [,topic,reply,label,url]=faq.find(([re])=>re.test(text))||[null,'Other','I don’t have a reliable answer for that. Open a ticket and review your question before sending it to the team.']
  log.insertAdjacentHTML('beforeend',`<div class="message mine">${safe(text)}</div><div class="message">${safe(reply)}<br>${url?`<a href="${url}">${safe(label)}</a>`:''}<a href="?topic=${topic}" class="escalate">Open a ticket</a></div>`)
  const toTicket=e=>{e.preventDefault();ticketForm(topic,text)}
  log.lastElementChild.querySelector('.escalate').onclick=toTicket
  $('#new').onclick=toTicket
  input.value=''
  log.scrollTop=log.scrollHeight
 }
 $('#ask').onsubmit=e=>{e.preventDefault();ask(input.value)}
 for(const q of ['I can’t sign in','Clocking in','MAXI+ billing','Wallet access','Live clips','Report a scam']){
  const b=document.createElement('button')
  b.textContent=q
  b.onclick=()=>ask(q)
  $('#quick').append(b)
 }
}
function ticketForm(topic,question=''){
 const types=new Map([['delete','Delete my account'],['access','Access or export my data'],['correct','Correct my data'],['refund','Refund review'],['cancel','Cancel my subscription']])
 const subject=types.get(params.get('request'))||question.slice(0,90)
 panel.innerHTML=`<section class="paper"><div class="kicker">Private support</div><h2>Open a ticket</h2>
 <p>Your message goes to the Maxi Friends team. Check back here for replies.</p>
 <form id="create"><label>Topic<select name="topic">${topics.map(t=>`<option ${t===topic?'selected':''}>${t}</option>`).join('')}</select></label>
 <label>Subject<input name="subject" value="${safe(subject)}" minlength="3" maxlength="100" required></label>
 <label>Message<textarea name="message" minlength="5" maxlength="2400" required placeholder="What happened? What would you like us to do?">${safe(question)}</textarea></label>${warning}
 ${session?'<label class="check"><input type="checkbox" name="guest"> Send as a guest instead of using my account</label>':''}
 <label>Email for updates (optional)<input type="email" name="email" maxlength="254" autocomplete="email" placeholder="you@example.com"></label>
 <p class="note">Confirm by email to get reply and status updates for 90 days. You can turn them off anytime.</p>
 <p class="note">${session?'Signed-in tickets appear in My tickets. ':''}Guests must save a private code to return.</p>
 <p role="alert" class="error"></p><div class="row"><button type="submit">Send ticket</button><a href="/support/">Cancel</a></div></form></section>`
 window.scrollTo(0,0)
 bind($('#create'),async({topic,subject,message,guest,email})=>{
  const {ref,key,requested}=await api('create',{topic,subject,message,email},!!guest)
  panel.innerHTML=`<section class="paper"><div class="kicker">Ticket sent</div><h2>We have your request.</h2>
   ${key?`<div class="key"><strong>Save this private code now.</strong> It’s the only way to return to this ticket. Anyone with the code can read and reply. Paste it in My tickets to check for a response.<code>${safe(ref+'.'+key)}</code><button id="copy">Copy code</button></div>`:'<p>Check My tickets for replies. We’ll also notify you in Alerts.</p>'}
   ${email?'<p class="note">'+(requested?'Check your inbox and spam folder for a confirmation link. It expires in 24 hours. If it doesn’t arrive, check My tickets here.':'Email updates are unavailable. Check My tickets for replies.')+'</p>':''}
   <p role="alert" class="error"></p><button id="view">View ticket</button></section>`
  window.scrollTo(0,0)
  if(key)$('#copy').onclick=async e=>{
   const b=e.currentTarget
   try{await navigator.clipboard.writeText(ref+'.'+key);b.textContent='Copied'}
   catch{b.textContent='Select and copy the code above'}
  }
  $('#view').onclick=()=>thread(ref,key).catch(e=>showError($('#panel .error'),e))
 })
}
let liveCheck=null,checking=false
async function sync(){
 if(!liveCheck||checking||document.hidden)return
 checking=true
 try{await liveCheck()}finally{checking=false}
}
setInterval(sync,12000)
document.addEventListener('visibilitychange',sync)
window.addEventListener('pageshow',sync)
async function thread(ref,key,ticketId){
 const first=await api('read',{ref,key,ticketId,seen:true},!!key)
 const auth={ref:first.ticket.ref,key}
 const back=staff?'?desk=1':'?tickets=1'
 panel.innerHTML=`<section class="paper"><a href="${back}">${staff?'Support queue':'My tickets'}</a>
 <p class="kicker"></p><h2>${safe(first.ticket.subject)}</h2>
 <div class="history" role="log" aria-label="Ticket messages"></div>
 <p class="note" role="status"></p>
 <form id="reply"><label>Reply<textarea maxlength="2400" required name="message"></textarea></label>${warning}
 <p role="alert" class="error"></p><div class="row"><button type="submit">Send reply</button><button type="button" id="reload" class="quiet">Refresh</button>
 <button type="button" id="close" class="quiet">Close ticket</button></div></form></section>`
 const form=$('#reply'),history=$('.history'),note=$('#panel [role=status]'),close=$('#close')
 let version=0,busy=false
 function render({ticket:t,messages}){
  if(!form.isConnected||t.version<=version)return
  version=t.version
  $('#panel .kicker').textContent=t.topic+' · '+t.status+(staff?(t.owner?' · Member '+t.owner:' · Guest'):'')
  for(const m of messages.slice(history.childElementCount)){
   history.insertAdjacentHTML('beforeend',`<div class="message ${!!m.staff===staff?'mine':''}"><small>${m.staff?'Maxi Friends Support':staff?'Customer':'You'} · ${date(m.created)}</small>${safe(m.message)}</div>`)
  }
  close.hidden=t.status==='Closed'
  close.style.display=close.hidden?'none':''
  form.querySelector('[type=submit]').textContent=close.hidden?'Reply & reopen':'Send reply'
  note.textContent='Updates automatically'
 }
 render(first)
 const refresh=async()=>{
  if(busy)return
  try{
   const result=await api('read',{...auth,version,seen:true},!!key)
   if(!form.isConnected||busy)return
   if(!result.unchanged)render(result)
   note.textContent='Updates automatically'
  }catch(err){note.textContent='Updates paused. '+err.message+' Retrying automatically.'}
 }
 liveCheck=refresh
 $('#reload').onclick=refresh
 const update=async(action,message)=>{
  if(busy)return
  busy=true
  close.disabled=true
  const input=form.elements.message
  try{
   await api(action,{...auth,message,version},!!key)
   if(action==='reply'&&input.value===message)input.value=''
   try{render(await api('read',{...auth,seen:true},!!key));history.lastElementChild.scrollIntoView({block:'center'})}
   catch{throw Error('Update saved. Refresh the ticket for the latest messages.')}
  }finally{busy=false;close.disabled=false}
 }
 bind(form,({message})=>update('reply',message))
 close.onclick=()=>{
  if(confirm('Close this ticket? You can reply later to reopen it.'))update('close').catch(err=>showError(form.querySelector('.error'),err))
 }
 window.scrollTo(0,0)
}
function inbox(){
 if(staff){
  $('.help-head h1').textContent='Support queue'
  $('.help-head a').textContent='Manager Tools'
  $('.help-head a').href='/manager'
 }
 panel.innerHTML=`${staff||session?`<section class="paper"><h2>${staff?'Customer tickets':'My tickets'}</h2>
 <div class="row"><select id="filter" aria-label="Ticket status"><option value="">All statuses</option><option>Open</option><option>Answered</option><option>Closed</option></select><button id="refresh" class="quiet">Refresh</button></div><div id="list"></div><p role="alert" class="error"></p></section>`:''}
 ${staff?'':`<section class="paper lookup"><h2>Guest tickets</h2><p>Use the private code you saved when you sent your request.</p>
 <form id="lookup"><label>Private code<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" type="password" required></label><p class="error" role="alert"></p><div class="row"><button type="submit">Find ticket</button><a href="?topic=Other">Open a ticket</a><a href="/support/">Help center</a></div></form></section>`}`
 if(!staff)bind($('#lookup'),({code})=>{
  if(!/^[a-f0-9]{32}\.[a-f0-9]{32}$/.test(code.trim()))throw Error('Paste the entire private code, including the dot.')
  return thread(...code.trim().split('.'))
 })
 if(!staff&&!session)return
 const list=$('#list'),filter=$('#filter'),error=$('#panel .error')
 if(staff)filter.value='Open'
 let seq=0,paged=false,last=''
 async function load(before=null,background=false){
  const current=++seq
  error.textContent=''
  if(!before&&!background)list.textContent='Loading tickets…'
  try{
   const result=await api('list',{status:filter.value,before})
   if(current!==seq||!list.isConnected)return
   const signature=JSON.stringify(result.tickets)
   if(background&&signature===last)return
   last=signature
   paged=!!before
   if(!before)list.textContent=result.tickets.length?'':'No tickets in this view.'
   list.querySelector('#more')?.remove()
   for(const item of result.tickets){
    const b=document.createElement('button')
    b.className='thread'
    b.innerHTML=`${safe(item.subject)}<small>${safe(item.topic)} · ${safe(item.status)} · ${date(item.updated)}</small>`
    b.onclick=()=>thread(item.ref).catch(err=>showError(error,err))
    list.append(b)
   }
   if(result.before){
    list.insertAdjacentHTML('beforeend','<button id="more">Load more</button>')
    $('#more').onclick=()=>load(result.before)
   }
  }catch(err){if(!before&&!background)list.textContent='';showError(error,err)}
 }
 filter.onchange=$('#refresh').onclick=()=>load()
 liveCheck=()=>{if(!paged&&!list.contains(document.activeElement))return load(null,true)}
 const ticketId=Number(params.get('ticket'))
 if(Number.isSafeInteger(ticketId)&&ticketId>0){
  liveCheck=null
  thread(null,null,ticketId).catch(async err=>{await load();showError(error,err)})
 }else load()
}
window.addEventListener('hashchange',()=>{if(/^#(confirm|stop)=/.test(location.hash))location.reload()})
const preference=location.hash.match(/^#(confirm|stop)=([a-f0-9]{32})$/)
if(preference&&!staff){
 const [,action,token]=preference
 history.replaceState(null,'',location.pathname)
 const stop=action==='stop'
 panel.innerHTML=`<section class="paper"><div class="kicker">Email preferences</div>
 <h2>${stop?'Turn off these updates?':'Confirm email updates'}</h2>
 <p>${stop?'This affects only the ticket or claim linked to this email.':'Get updates for this request for 90 days. Only confirm if you made the request.'}</p>
 <button id="preference">${stop?'Turn off updates':'Confirm updates'}</button><p role="alert" class="error"></p></section>`
 $('#preference').onclick=async event=>{
   const button=event.currentTarget
   button.disabled=true
   try{
     await api(action,{token},true)
     panel.innerHTML=`<section class="paper"><h2>${stop?'Email updates turned off':'Email updates confirmed'}</h2>
       <p>Check for any earlier updates on the site.</p><div class="row"><a href="?tickets=1">My tickets</a><a href="/c/stuck/">$STUCK community</a></div></section>`
   }catch(err){button.disabled=false;showError($('#panel .error'),err)}
 }
}else if(staff||params.has('tickets'))inbox()
else if(topics.includes(params.get('topic')))ticketForm(params.get('topic'))
else assistant()
