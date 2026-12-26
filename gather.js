// Shared viewer tools. Every read and write is scoped to the active session.
;(()=>{
const $=s=>document.querySelector(s), token=()=>localStorage.getItem('maxi.employee.session.v1')
const apiBase='https://maxi-friends-beta.foolyonsol.workers.dev'
const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const enc=encodeURIComponent
const assetUrl=k=>'/markets/?'+(String(k).includes(':')?'dex=':'asset=')+enc(k)
const short=k=>k?.length>21?k.slice(0,12)+'…'+k.slice(-5):k
const coin=(k,label)=>`<a href="${assetUrl(k)}">${esc(short(label||k))}</a>`
const fmt=n=>new Date(n).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
const price=x=>'$'+Number(x).toLocaleString('en-US',{maximumSignificantDigits:8})
const link=(id,name)=>`<a href="/people/${Number(id)}">${esc(name||'Maxi')}</a>`
const btn=(action,label,value='',style='')=>`<button type="button" class="gs-btn ${style}" data-gs="${action}" data-value="${esc(value)}">${esc(label)}</button>`
const row=s=>'<div class="gs-row">'+s+'</div>'
const actions=s=>'<div class="gs-actions">'+s+'</div>'
const empty=s=>'<p class="gs-note">'+esc(s)+'</p>'
const section=(title,html)=>'<section class="gs-section"><h3>'+esc(title)+'</h3>'+html+'</section>'
const face=x=>`<a class="gs-face" href="/people/${+x.id}" title="${esc(x.name)}" aria-label="${esc(x.name)}">${/^https:\/\//.test(x.avatar)?'<img loading="lazy" alt="" referrerpolicy="no-referrer" src="'+esc(x.avatar)+'">':esc(x.name?.[0]||'M')}</a>`
const person=x=>face(x)+'<div>'+link(x.id,x.name)+(x.mode?'<small>'+esc(x.mode)+'</small>':'')+'</div>'
const labels={receipt:'Maxi Receipt',meet:'Meet me at',build:'Build with me',capsule:'Time capsule'}
const dialog=document.createElement('dialog')
dialog.className='gs gs-dialog'
dialog.setAttribute('aria-labelledby','gs-title')
dialog.innerHTML='<header><div><small>MAXI FRIENDS</small><h2 id="gs-title"></h2></div>'+btn('close','×')+'</header><div class="gs-body"></div><div role="status" class="gs-status"></div>'
dialog.querySelector('button').setAttribute('aria-label','Close panel')
document.body.append(dialog)
const content=dialog.querySelector('.gs-body'),status=dialog.querySelector('.gs-status')
let generation=0,current='pulse',value='',viewer=token(),activeKey='',present=false,seen=0
const params=new URLSearchParams(location.search)
// Share in-flight reads across the chart, dialog and the second asset render.
// Never reuse a room after an account switch or a write.
let roomRead
function api(path,body){
 if(body)roomRead=null
 if(body&&path==='handshake'){
  const guard=token(),peer=peers.get(+body.target)?.name||'New friend'
  return request(path,body).then(async d=>{
   await syncHands().catch(()=>{synced=0})
   if(guard===token()&&body.action==='accept')document.dispatchEvent(new CustomEvent('maxi:moment',{detail:{kind:'Handshake accepted',text:peer+' and you are connected',peer}}))
   return d
  })
 }
 if(!path.startsWith('room?')||body)return request(path,body)
 const session=token()
 if(roomRead&&roomRead.session===session&&roomRead.path===path&&roomRead.until>Date.now())return roomRead.result
 const read={session,path,until:Infinity}
 read.result=request(path).then(d=>{read.until=Date.now()+12000;return d},e=>{if(roomRead===read)roomRead=null;throw e})
 roomRead=read
 return read.result
}
async function request(path,body){
 const identity=token()
 const response=await fetch(apiBase+(path.startsWith('/')?path:'/gather/'+path),{
 method:body?'POST':'GET',headers:{...(identity?{Authorization:'Bearer '+identity}:{}),...(body?{'Content-Type':'application/json'}:{})},
 body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(16000),cache:'no-store'})
 if(identity!==token())throw Error('Account changed.')
 window.MFAccount?.checkResponse(identity,response)
 const d=await response.json()
 if(!response.ok||!d.success)throw Error(d.error||'Please try again.')
 return d
}
function signin(){
 const u=new URL(location.href)
 u.searchParams.set('panel',current)
 if(value)u.searchParams.set('item',value)
 sessionStorage.setItem('maxi.auth.return',u.pathname+u.search+u.hash)
 if(dialog.open)dialog.close()
 if(window.maxiSignIn)return window.maxiSignIn()
 sessionStorage.setItem('maxi.guest.signin','1')
 location.assign('/')
}
const login=()=>empty('Sign in to participate. Your watchlist stays private unless you share it.')+btn('login','Sign in','','gs-main')
const modes=(data)=>`<form data-form="available"><label>Show my activity for three hours<select name="mode">${['',...data.modes].map(m=>'<option value="'+esc(m)+'" '+(m===data.activity?.mode?'selected':'')+'>'+esc(m||'Invisible')+'</option>').join('')}</select></label><button class="gs-btn gs-main">Save status</button></form>`+
 empty((data.activity?'Visible until '+fmt(data.activity.until_at)+'. ':'')+'This public status is separate from your daily clock-in. Streaming here is self-reported.')
const tabbar=()=>actions([['pulse','Pulse'],['daily','Daily Maxi'],['mine','My activity']].map(([a,t])=>btn(a,t,'',current===a?'gs-main':'')).join(''))
function card(t,id,detail=false){
 let controls=''
 if(t.kind==='receipt')controls=btn('price','Check latest price',t.asset)
 else if(!t.closed&&!t.opened)controls=id===t.author?btn('closeCard','Close invitation',t.post):btn(t.joined?'leave':'join',t.joined?'Withdraw':t.kind==='build'?'I’m interested':t.kind==='capsule'?'Notify me':'I’m in',t.post,'gs-main')
 if(t.contributed)controls=controls.replace('data-gs="leave"','data-gs="leave" data-note="1"')
 if(t.direction==='manual'&&t.author===id&&!t.opened&&!t.closed&&!t.due)controls+=btn('confirmMilestone','Confirm milestone',t.post,'gs-yellow')
 const description=t.body.includes('\n')?t.body.split('\n').slice(1).join('\n'):t.kind==='capsule'?'Messages stay sealed until the trigger.':t.body
 const meta=t.kind==='receipt'?price(t.price)+' · '+esc(t.provider)+' · '+fmt(t.quoted):
  (t.closed?'Closed':t.opened?'Opened '+fmt(t.opened)+(t.closing?' at '+price(t.closing):''):t.direction==='manual'?(t.due?'Confirmed · pending alert':'Host confirms the milestone'):t.due?fmt(t.due):t.goal?esc(t.direction)+' '+price(t.goal):'Looking for collaborators')+' · '+t.total+(t.kind==='build'?' interested':' joined')
 return `<article class="gs-card"><small>${esc(labels[t.kind])} · ${coin(t.asset)}</small><p>${esc(description)}</p>
 <div>${link(t.author,t.name)} · ${fmt(t.created)}</div><strong>${meta}</strong>
 ${detail&&t.kind==='capsule'&&!t.opened&&!t.closed?(t.contributed?btn('removeNote','Remove sealed contribution',t.post):'<details><summary>Add a message to this capsule</summary><form data-form="contribute"><label>Public reply when this opens<textarea name="body" required maxlength="450"></textarea></label>'+empty('You’ll receive an alert. Withdrawing also deletes your sealed message.')+'<button class="gs-btn gs-main">Seal my message</button></form></details>'):''}
 ${actions(controls+(detail?btn('share','Copy link',t.post)+btn('report','Report',t.post,'gs-subtle'):btn('thread','Conversation',t.post)))}</article>`
}
function cards(d){
 return d.cards.map(t=>card(t,d.viewer)+(d.interested||[]).filter(p=>p.post===t.post).map(p=>row(person(p)+btn('person','Connect',p.id))).join('')).join('')||empty('Nothing here yet. Open a chart to start something.')
}
const reasons='<label>Reason (optional)<select name="reason"><option value="">Just a handshake</option>'+['Let’s collaborate','Podcast invitation','I want to hire you','Sponsorship inquiry','Build a project','Respect your work','Welcome aboard','Great post','GM'].map(t=>'<option>'+t+'</option>').join('')+'</select></label>'
function pickReason(){
 const d=document.createElement('dialog')
 d.className='lf-shake'
 d.setAttribute('aria-label','Send handshake')
 d.innerHTML='<form method="dialog"><h2>Send a handshake</h2>'+reasons+'<div><button value="cancel">Cancel</button><button value="send" autofocus>Send handshake</button></div></form>'
 document.body.append(d)
 return new Promise(resolve=>{
  d.onclose=()=>{const value=d.returnValue==='send'?d.querySelector('select').value:null;d.remove();resolve(value)}
  d.showModal()
 })
}
const handshake=(target,rel,me)=>!me?login():target===me?btn('mine','My activity'):!rel?
 `<form data-form="handshake"><label>Where did you meet?<select name="context">${['Floor','Markets','Live','Teams','Work','Network','Profile','HQ'].map(x=>'<option>'+x+'</option>').join('')}</select></label>${reasons}<button class="gs-btn gs-main">Send handshake</button></form>`:
 empty(esc(rel.context)+' · '+fmt(rel.created))+actions(rel.state==='accepted'?btn('remove','Remove connection',target):rel.sender===me?btn('remove','Cancel request',target):btn('accept','Accept handshake',target,'gs-main')+btn('decline','Decline',target))
function makeChart(d){
 if(!d.history.length)return empty('No public activity in the last 24 hours. Private visits never count.')
 const max=Math.max(...d.history.map(x=>x.total))
 const bars=Array.from({length:24},(_,i)=>{
  const h=d.hour-23+i,n=d.history.find(x=>x.hour===h)?.total||0
  return '<i title="'+fmt(h*3600000)+' · '+n+'" style="height:'+(n/max*100)+'%"></i>'
 }).join('')
 return `<div class="gs-bars" aria-hidden="true">${bars}</div><small>23h ago · Peak ${max} · This hour ${d.history.find(x=>x.hour===d.hour)?.total||0}</small>
 <details><summary>Hourly counts</summary>${d.history.map(x=>row(fmt(x.hour*3600000)+' · '+x.total)).join('')}</details>`
}
// One private relationship snapshot serves the inbox, posts, profile, Network and Live.
const clasp='<svg aria-hidden="true" viewBox="0 0 28 24" width="23" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7l6-3 5 1 6-1 7 3v7l-4 2M2 7v7l9 7q2 1 3-1l1 1q2 1 3-2 3 1 3-2 3 0 1-3l-7-5-4 3q-3 1-3-2l5-5m1 15-4-3m8 2-5-4m8 2-5-4M5 6v10M23 6v8"/></svg>'
const shakeButton=id=>'<button type="button" data-shake="'+Number(id)+'"></button>'
const inboxButton='<button type="button" class="shake-inbox" data-gs="handshakes" title="Handshakes" aria-label="Handshakes">'+clasp+'<span>Handshakes</span><b hidden></b></button>'
const dayMs=86400000
let peers=new Map(),myId=0,snapshot=0,synced=0,lastCheck=0,offsetMs=0,toastTimer
const busy=new Set()
function gesture(x){
 if(!x)return ['send','Handshake']
 if(x.state==='pending')return x.sender===myId?['manage','Sent']:['accept','Accept']
 if(x.sent>Date.now()+offsetMs-dayMs)return ['manage','Said hi']
 return ['hello',x.received>Date.now()+offsetMs-dayMs?'Shake back':'Say hi']
}
function paintHands(){
 const count=[...peers.values()].filter(x=>gesture(x)[0]==='accept'||gesture(x)[1]==='Shake back').length
 for(const b of document.querySelectorAll('.shake-inbox')){
  const badge=b.querySelector('b')
  badge.hidden=!count
  if(badge.textContent!==String(count))badge.textContent=count
  b.setAttribute('aria-label',count?'Handshakes, '+count+' waiting':'Handshakes')
 }
 for(const b of document.querySelectorAll('button[data-shake]')){
  const id=Number(b.dataset.shake)
  b.hidden=!id||id===myId
  const [action,label]=gesture(peers.get(id))
  b.disabled=busy.has(id)
  if(b.dataset.label===label&&b.dataset.intent===action)continue
  b.dataset.label=label
  b.dataset.intent=action
  b.title=action==='manage'?'Manage handshake':label
  b.setAttribute('aria-label',label)
  b.innerHTML=clasp+'<span>'+label+'</span>'
 }
}
async function syncHands(){
 lastCheck=Date.now()
 const seq=++snapshot
 const d=token()?await api('handshakes'):{viewer:0,links:[]}
 if(seq!==snapshot)return
 if(token()&&!d.viewer)throw Error('Please sign in again.')
 myId=+d.viewer||0
 peers=new Map((d.links||[]).map(x=>[+x.id,x]))
 synced=Date.now()
 offsetMs=(d.now||synced)-synced
 paintHands()
}
function resetHands(){
 peers.clear();myId=0;synced=0;busy.clear();paintHands()
 syncHands().catch(()=>{})
}
async function handInbox(){
 const intro=empty('Send a handshake to connect. Once you’re friends, say hi again every 24 hours.')
 if(!token())return intro+btn('login','Sign in to connect','','gs-main')
 await syncHands()
 const all=[...peers.values()]
 const group=(label,filter,buttons)=> {
  const data=all.filter(filter)
  return data.length?section(label+' · '+data.length,data.map(x=>row(person({...x,mode:x.state==='pending'?x.context+' · '+fmt(x.created):x.received>Date.now()+offsetMs-dayMs?'Said hi · '+fmt(x.received):'Connected on '+x.context})+actions(buttons(x)))).join('')):''
 }
 return intro+'<a class="gs-btn gs-yellow" href="/district/#people">Meet people</a>'+
 group('Waiting for you',x=>gesture(x)[0]==='accept',x=>btn('accept','Accept',x.id,'gs-main')+btn('decline','Decline',x.id))+
 group('Friends',x=>x.state==='accepted',x=>shakeButton(x.id)+btn('person','Manage',x.id)+'<a class="gs-btn" href="/district/?pitch='+Number(x.id)+(x.context?.includes('Podcast invitation')?'&amp;purpose=podcast':'')+'">Pitch a project</a><a class="gs-btn" href="/calendar/">Calendar</a>')+
 group('Sent',x=>x.state==='pending'&&x.sender===myId,x=>btn('remove','Cancel request',x.id))+
 (!all.length?empty('Your requests and friends will show up here.'):'')
}
function feedback(message){
 if(dialog.open){status.textContent=message;return}
 let box=$('.shake-feedback')
 if(!box){
  box=document.createElement('div');box.className='shake-feedback';box.setAttribute('role','status');document.body.append(box)
 }
 box.textContent=message
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.remove(),3600)
}
document.addEventListener('click',async ev=>{
 const el=ev.target.closest('button[data-shake]')
 if(!el)return
 ev.preventDefault();ev.stopPropagation()
 const target=Number(el.dataset.shake),identity=token()
 if(!identity)return open('handshakes')
 if(!target||busy.has(target))return
 busy.add(target);el.disabled=true
 const action=el.dataset.intent
 try{
  if(!synced||Date.now()-synced>60000)await syncHands()
  if(identity!==token())return
  if(action==='manage'||action!==gesture(peers.get(target))[0])return open('person',String(target))
  const context=({'district':'Network','people':'Profile',live:'Live',shift:'HQ',markets:'Markets',teams:'Teams',work:'Work'})[location.pathname.split('/')[1]]||'Floor'
  const reason=action==='send'?await pickReason():''
  if(reason===null||identity!==token()||!el.isConnected)return
  await api('handshake',{target,action,context,reason})
  if(identity===token())feedback(action==='hello'?'Hello sent!':action==='accept'?'You’re connected!':'Handshake sent!')
 }catch(err){
  if(identity===token()){feedback(err.message);syncHands().catch(()=>{})}
 }finally{busy.delete(target);paintHands()}
},true)
function mountHands(){
 const top=$('.topbar,.social-header')
 if(top&&!top.querySelector('.shake-inbox')){
  const anchor=top.querySelector(':scope > nav,:scope > .global-search')
  if(anchor)anchor.insertAdjacentHTML('afterend',inboxButton)
 }
 for(const a of document.querySelectorAll('.floor-post .post-avatar[href^="/people/"]')){
  const id=Number(a.pathname.split('/')[2])
  const bar=a.closest('.floor-post').querySelector('.post-actions')
  if(!bar||!id)continue
  const old=bar.querySelector('[data-shake]')
  if(!old)bar.insertAdjacentHTML('beforeend',shakeButton(id))
  else if(+old.dataset.shake!==id)old.dataset.shake=id
 }
 paintHands()
}
resetHands()
async function render(tab,v){
 if(tab==='handshakes')return handInbox()
 if(['pulse','daily','mine','available'].includes(tab)){
  const tabs=tabbar()
  if(tab==='pulse'){
   const [d,live]=await Promise.all([api('pulse'),api('/stream/channels').catch(()=>null)])
   const on=live?.channels?.filter(x=>x.isLive===true)
   const people=[...new Set(d.available.map(x=>x.mode))].map(mode=>{
    const group=d.available.filter(x=>x.mode===mode)
    return '<details><summary>'+esc(mode)+' · '+group.length+'</summary>'+group.map(x=>row(person(x)+shakeButton(x.id))).join('')+'</details>'
   }).join('')
   return tabs+section('Right now',actions(btn('available','Set my status','','gs-yellow')+btn('start','New chart post')+'<a href="/live/">Live directory</a>')+(people||empty('Nobody has shared a status yet.'))+
   (on?.length?on.map(x=>row(`<a href="/live/?channel=${enc(x.uid)}">Live · ${esc(x.displayName)}</a>`)).join(''):empty(live?'No one is broadcasting right now.':'Live status unavailable.')))+
   section('Attention · 24 hours',d.hot.map(x=>row(coin(x.asset,x.label)+'<b>'+x.total+(x.total===1?' Maxi':' Maxis')+'</b>')).join('')||empty('No public chart activity yet.'))+
   section('On the Floor',cards(d))
  }
  if(!token())return tabs+login()
  const d=await api('mine')
  if(tab==='available')return modes(d)
  if(tab==='daily'){
   const items=[
    ...d.invites.map(x=>row('<div><b>'+esc(x.title)+'</b><small>'+esc(x.body)+'</small></div>'+(x.target_type==='post'?btn('thread','Open',x.target_id):btn('mine','View')))),
    ...d.opportunities.map(x=>row('<div>'+esc(x.body.slice(0,120))+'</div>'+btn('thread','See project',x.id))),
    ...d.follows.map(x=>row(link(x.id,x.name)+' shared '+coin(x.asset,x.label))),
    ...d.discoveries.map(x=>row(coin(x.asset)+' · '+x.total+' discovery credits')),
    ...d.discussion.map(x=>row(coin(x.asset)+' · '+x.total+' new posts on your watchlist')),
    ...d.links.filter(x=>x.created>Date.now()-86400000).map(x=>row(link(x.id,x.name)+(x.state==='accepted'?'Connected':'Handshake pending')))]
   return tabs+section('Your last 24 hours',items.join('')||empty('All caught up. Follow people and star coins to personalize your briefing.'))+
   section('Coming up',d.shows.map(x=>row('<a href="/live/?channel='+enc(x.uid)+'">'+esc(x.name)+'</a>'+fmt(x.starts_at))).join('')||empty('No scheduled shows from your follows.'))
  }
  return tabs+section('Handshakes',d.links.map(x=>row(person(x)+btn('person',x.state==='pending'?(x.sender===d.viewer?'Sent':'Respond'):'Connected',x.id))).join('')||empty('Open a public profile to exchange a handshake.'))+
   actions(btn('available',d.activity?.mode||'Set my status')+'<a href="/alerts">Alerts</a>')+section('My posts and invites',cards(d))
 }
 if(tab==='start'){
  return empty('Choose a chart to post a receipt, host a meetup, start a project or seal a capsule.')+
    actions(['BTC','ETH','SOL','DOGE','XRP','AVAX','LINK'].map(k=>'<a class="gs-chip" href="'+assetUrl(k)+'&panel=room">'+k+'</a>').join(''))+
    '<p><a href="/markets/">Find another coin or contract</a></p>'
 }
 if(tab==='person'){
  const d=await api('person?target='+Number(v))
  return section('Handshake',handshake(+v,d.link,d.viewer)+(d.link?.state==='accepted'?empty('Completed jobs together · '+d.completed):'')+(d.mutual?empty(d.mutual+' mutual connections'):''))+
   section('Discovery credits',d.credits.map(x=>row(coin(x.asset,x.label)+' · '+x.total+' credits')).join('')||empty('No discovery credits yet.'))+section('From the Floor',cards(d))
 }
 if(tab==='thread'){
  const d=await api('cards?ids='+Number(v)), t=d.cards[0]
  if(!t)return empty('This post is no longer available.')
  const replies=await api('/floor/comments?postId='+t.post)
  return card(t,d.viewer,true)+section('Conversation',replies.items.map(x=>row('<div>'+link(x.employeeId,x.author)+'<p>'+esc(x.body)+'</p></div>')).join('')||empty('Start the conversation.'))+
  (token()?'<form data-form="reply"><label>Reply<textarea maxlength="800" name="body" required></textarea></label><button class="gs-btn gs-main">Send reply</button></form>':login())
 }
 if(tab==='room'||tab==='attention'||tab==='credit'){
  const d=await api('room?asset='+enc(v))
  if(tab==='credit'){
   const chain=d.lineage.length?section('Shared introductions',d.lineage.map(x=>row(link(x.via,x.source)+' '+link(x.owner,x.recipient))).join('')):''
   if(!token())return chain+login()
   if(d.credit)return chain+empty('You already gave credit for this discovery.')+link(d.credit,'View profile')+actions(btn('uncredit','Remove credit'))
   return chain+empty('Who introduced you to this coin? Their profile shows the total. Sharing your name is optional.')+
    '<label class="gs-share"><input type="checkbox" id="gs-share"> Show my name in shared introductions</label>'+
   '<form data-form="search"><label>Find a Maxi<input name="query" required minlength="1" maxlength="38"></label><button class="gs-btn gs-main">Find</button></form><div id="gs-results"></div>'
  }
  if(tab==='attention')return section('Human chart · 24 hours',makeChart(d)+empty('Unique public profiles per hour across opt-in visits, public favorites, chart posts and tagged Floor posts for major coins. The current hour is partial. This measures interest, not price.'))+btn('room','Back to the room',v)
  return actions(btn('attention','Human chart',v)+btn('credit','Who put you on?',v))+
    section('Here now · '+(d.here[0]?.total||0),empty('Only people who opt in appear. You leave automatically when you close this chart.')+btn('here',present?'Go invisible':'Show me here',v,'gs-yellow')+
    d.here.map(x=>row(person(x)+(x.id!==d.viewer?shakeButton(x.id):'You'))).join(''))+
    section('Start something',actions(Object.entries(labels).map(([key,l])=>btn('create',l,key)).join(''))+
    '<a href="/?discuss='+enc(activeSymbol)+'">Discuss on the Floor</a>')+section('Chart posts',cards(d))
 }
 if(tab==='create'){
  if(!token())return login()
  if(!(await api('room?asset='+enc(activeKey))).canPublish)return empty('A verified Stupid MF holder account is required to publish original Floor posts. You can reply and join invitations.')+'<a href="/wallet">Check verification</a>'
  const timed=['meet','capsule'].includes(v)
  return empty(activeKey+' · '+(v==='capsule'?'Only the invitation appears until the message unlocks. Avoid confidential information.':'This will appear on the public Floor.'))+
  `<form data-form="publish"><label>${esc({build:'What do you need help with?',capsule:'Message to reveal',meet:'What will happen when you meet?',receipt:'Your take, as of today'}[v])}
  <textarea name="body" maxlength="450" required></textarea></label>
  ${timed?`<label>Trigger<select name="trigger"><option value="time">Date and time</option><option value="price">USD price</option>${v==='meet'?'<option value="manual">Community milestone · host confirms</option>':''}</select></label>
  <label>Local time<input name="due" type="datetime-local" required></label><label hidden>Target in USD<input name="goal" type="number" step="any" min="0" disabled></label>
  ${empty('Checked about every 10 minutes. Price triggers use fresh samples and may miss brief moves. Attendees receive in-site alerts.')}`:''}
  ${v==='receipt'?empty('A server quote and timestamp are attached. You can revisit your opinion in the replies.'):''}
  <button class="gs-btn gs-main">Publish ${esc(labels[v])}</button></form>`
 }
 if(tab==='summon'||tab==='studio'){
  const d=await api('creators')
  if(tab==='studio'){
   const x=d.list.find(x=>x.id===d.viewer)
   if(!x)return empty('Set up an approved public channel to enable viewer requests.')
   return section('Audience requests',empty(x.votes+(x.votes===1?' request':' requests')+' in the last 24 hours.')+(x.votes?actions(btn('respond','Accept','accept')+btn('respond','Show scheduled','schedule')+btn('respond','Decline','decline')):'')+
    empty('Responses notify requesters. Save a future show in Studio before choosing “Show scheduled”. Only OBS can start a broadcast.')+
    '<form data-form="settings"><label>Notify me after this many requests<input name="minimum" type="number" min="0" max="500" required value="'+x.minimum+'"></label>'+empty('Set 0 to pause. Saving resets pending votes.')+'<button class="gs-btn gs-main">Save threshold</button></form>')
  }
  const live=await api('/stream/channels')
  const available=d.list.filter(x=>x.minimum&&x.id!==d.viewer&&live.channels.some(c=>c.uid===x.uid&&c.isLive===false&&c.statusSource!=='unknown'))
  return empty('One request per viewer for 24 hours. Each creator sets their own notification threshold.')+(available.map(x=>row('<div>'+link(x.id,x.name)+'<small>'+x.votes+' of '+x.minimum+' requests</small></div>'+btn(x.voted?'unvote':'vote',x.voted?'Withdraw':'Summon',x.id,'gs-yellow'))).join('')||empty('No offline creators are taking requests right now.'))
 }
 return ''
}
const titles={handshakes:'Handshakes',start:'Start on a chart',pulse:'Community Pulse',daily:'Daily Maxi',mine:'My activity',available:'What are you up to?',person:'Connections',thread:'On the Floor',room:'Chart room',attention:'Attention',credit:'Who put you on?',summon:'Summon a creator',studio:'Stream requests'}
function showError(e){
 status.textContent=e.name==='TimeoutError'||e instanceof TypeError?'Couldn’t reach Maxi Friends. Try again.':e.message
}
async function open(tab,v='',msg=''){
 if(!Object.hasOwn(titles,tab)&&!(tab==='create'&&Object.hasOwn(labels,v)))return
 const rev=++generation
 current=tab
 value=v
 $('.maxi-market-drawer:not([hidden]) [data-market-close]')?.click()
 $('.mf-menu[open]')?.close()
 $('#gs-title').textContent=tab==='create'?labels[v]:titles[tab]
 status.textContent=msg
 content.innerHTML=empty('Loading…')
 if(!dialog.open)dialog.showModal()
 content.scrollTop=0
 try{
  const html=await render(tab,v)
  if(rev!==generation)return
  const back=activeKey&&['attention','credit','create','thread','person'].includes(tab)?btn('room',''+activeSymbol+' room',activeKey,'gs-subtle'):''
  content.innerHTML=back+html
 }catch(e){if(rev===generation){content.innerHTML=btn('retry','Try again');showError(e)}}
}
dialog.onclose=()=>{if(dialog.open)return;generation++;content.replaceChildren();status.textContent=''}
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
dialog.addEventListener('change',e=>{
 if(e.target.name==='trigger'){
  const timed=e.target.value==='time'
  for(const name of ['goal','due']){
   const field=e.target.form.elements[name]
   const off=name==='goal'?e.target.value!=='price':!timed
   field.disabled=field.parentElement.hidden=off
   field.required=!off
  }
 }
})
async function pending(button,task){
 if(button.disabled)return
 const rev=generation
 button.disabled=true
 status.textContent='Working…'
 try{await task();if(rev===generation&&status.textContent==='Working…')status.textContent=''}
 catch(e){if(rev===generation)showError(e)}
 finally{button.disabled=false}
}
dialog.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target,fields=Object.fromEntries(new FormData(form))
 pending(form.querySelector('button'),async()=>{
  const rev=generation
  let result
  switch(form.dataset.form){
   case 'available':await api('available',fields);break
   case 'handshake':await api('handshake',{...fields,target:+value,action:'send'});break
   case 'contribute':await api('contribute',{post:+value,body:fields.body});break
   case 'reply':await api('/floor/comments',{postId:+value,body:fields.body});break
   case 'publish':
    result=await api('publish',{kind:value,asset:activeKey,body:fields.body,trigger:fields.trigger,due:fields.due?+new Date(fields.due):null,goal:fields.goal})
    if(rev===generation)await open('thread',result.post,'Published on the Floor.')
    return
   case 'settings':await api('summon',{action:'settings',minimum:+fields.minimum});break
   case 'search':{
    const d=await api('/discovery?q='+enc(fields.query.trim().replace(/^@/,'')))
    if(rev===generation)$('#gs-results').innerHTML=d.items.slice(0,8).map(x=>row(link(x.employeeId,x.displayName)+btn('give','Give credit',x.employeeId))).join('')||empty('No matching profiles.')
    return
   }
  }
  if(rev===generation)await open(current,value,'Saved.')
 })
})
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-gs]')
 if(!button)return
 e.preventDefault()
 e.stopPropagation()
 const a=button.dataset.gs,v=button.dataset.value
 if(a==='close')return dialog.close()
 if(a==='login')return signin()
 if(a==='retry')return open(current,value)
 if(Object.hasOwn(titles,a)||a==='create')return open(a,v)
 pending(button,async()=>{
  const rev=generation
  if(a==='price'){
   const quote=await api('quote?asset='+enc(v))
   if(rev===generation)status.textContent='Latest · '+price(quote.price)+' · '+quote.provider+' · '+fmt(quote.quoted)
   return
  }
  if(a==='share'){
   const url=location.origin+'/?panel=thread&item='+Number(v)
   try{await navigator.clipboard.writeText(url);status.textContent='Link copied.'}catch{status.textContent=url}
   return
  }
  if(!token())return signin()
  let note='Updated.'
  if(a==='here'){
   const join=!present
   await api('here',{asset:v,leave:!join})
   if(rev!==generation||v!==activeKey)return
   present=join
   seen=Date.now()
   note=present?'You’re visible on this chart.':'You’re invisible.'
   refreshRoom()
  }
  if(['accept','remove','send','decline'].includes(a))await api('handshake',{target:+v,action:a})
  if(a==='vote'||a==='unvote')await api('summon',{target:+v,undo:a==='unvote'})
  if(a==='respond')await api('summon',{action:v})
  if(a==='give'||a==='uncredit')await api('credit',{asset:activeKey,target:+v,share:a==='give'&&$('#gs-share')?.checked===true})
  if(a==='removeNote')await api('contribute',{post:+v,undo:true})
  if(a==='leave'&&button.dataset.note==='1'&&!confirm('Withdraw and delete your sealed message?'))return
  if(['join','leave','closeCard'].includes(a)){
   if(a==='closeCard'&&!confirm('Close this invitation permanently? Any sealed message will be discarded.')){status.textContent='';return}
   await api('join',{post:+v,undo:a==='leave',close:a==='closeCard'})
  }
  if(a==='confirmMilestone'){
   if(!confirm('Confirm this milestone and alert attendees at the next check?')){status.textContent='';return}
   await api('milestone',{post:+v})
  }
  if(a==='report'){
   if(!confirm('Send this post to Maxi Friends moderators for review?')){status.textContent='';return}
   await api('/floor/report',{postId:+v,reason:'other'})
   note='Sent for review.'
  }
  if(rev===generation)await open(current,value,note)
 })
},true)
let activeSymbol='',roomTime=0,refreshing=false
async function refreshRoom(){
 const strip=$('.gs-room')
 if(!strip||refreshing||document.hidden)return
 refreshing=true
 const key=activeKey
 try{
  const d=await api('room?asset='+enc(key))
  if(!strip.isConnected||key!==activeKey)return
  roomTime=Date.now()
  const group=d.here.slice(0,4)
  strip.querySelector('.gs-faces').innerHTML=group.map(face).join('')
  strip.querySelector('[data-gs=room]').textContent=d.here.length?d.here[0].total+' here · Open room':'Open chart room'
  if(dialog.open&&current==='room'&&value===key){
   const list=content.querySelector('.gs-section')
   if(list&&list.contains(document.activeElement)===false){
    list.querySelector('h3').textContent='Here now · '+(d.here[0]?.total||0)
    list.querySelectorAll('.gs-row').forEach(r=>r.remove())
    list.insertAdjacentHTML('beforeend',d.here.map(x=>row(person(x)+(x.id!==d.viewer?shakeButton(x.id):'You'))).join(''))
   }
  }
 }catch{roomTime=Date.now();strip.querySelector('.gs-faces').textContent='';strip.querySelector('[data-gs=room]').textContent='Retry chart room'}
 finally{refreshing=false;if(!strip.isConnected&&$('.gs-room'))refreshRoom()}
}
async function tick(){
 if(viewer!==token()){
  viewer=token();resetHands();present=false;dialog.close();roomTime=0;roomRead=null
  document.querySelectorAll('.gs-room,.gs-account').forEach(x=>x.remove())
  schedule()
 }
 if(!document.hidden&&viewer&&Date.now()-lastCheck>90000)syncHands().catch(()=>{synced=0})
 if(document.hidden||!activeKey||!$('.gs-room'))return
 if(present&&Date.now()-seen>30000){
  seen=Date.now()
  try{await api('here',{asset:activeKey})}
  catch{present=false;if(dialog.open&&current==='room')open('room',activeKey,'Presence paused. Join again to be visible.')}
 }
 if(Date.now()-roomTime>(present||dialog.open?30000:75000))refreshRoom()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&present){
  present=false
  api('here',{asset:activeKey,leave:true}).catch(()=>{})
  if(current==='room'&&dialog.open)dialog.close()
 }else tick()
})
window.addEventListener('storage',tick)
setInterval(tick,5000)
function insert(target,cls,html,position='beforeend'){
 if(!target||$('.'+cls))return
 target.insertAdjacentHTML(position,'<div class="gs '+cls+'">'+html+'</div>')
}
let cardsTimer
function decoratePosts(){
 const posts=[...document.querySelectorAll('.floor-post[data-post]:not([data-gs-checked])')].filter(p=>/^(Meet me at |Time capsule · |Maxi Receipt · |Sealed until |Build with me · )/.test(p.querySelector('p')?.textContent||''))
 if(!posts.length)return
 posts.forEach(p=>p.dataset.gsChecked='1')
 const batches=[]
 while(posts.length)batches.push(posts.splice(0,40))
 for(const batch of batches){
  api('cards?ids='+batch.map(p=>Number(p.dataset.post)).join(',')).then(d=>{
   for(const c of d.cards){
    const post=batch.find(p=>+p.dataset.post===c.post)
    post?.querySelector('p')?.insertAdjacentHTML('afterend','<div class="gs gs-inline">'+btn('thread',c.kind==='receipt'?price(c.price)+' · '+c.provider+' · Revisit':labels[c.kind]+' · '+(c.closed?'Closed':c.opened?'Open':c.total+' joined')+'',c.post)+coin(c.asset)+'</div>')
   }
  }).catch(()=>batch.forEach(p=>p.querySelector('p')?.insertAdjacentHTML('afterend','<div class="gs">'+btn('thread','Open conversation',p.dataset.post)+'</div>')))
 }
}
let launched=false,raf=0
function mount(){
 raf=0
 const nav=actions(btn('pulse','Community Pulse','','gs-main')+btn('daily','Daily Maxi'))
 insert($('.market-drawer-head'),'gs-shortcuts',nav,'afterend')
 insert($('.mf-discovery'),'gs-sidebar',nav,'afterbegin')
 insert($('.market-rail'),'gs-market',nav,'afterbegin')
 insert($('.mf-menu'),'gs-menu',actions(btn('pulse','Community Pulse')+btn('mine','My activity')))
 insert($('.composer'),'gs-new',btn('start','+ Chart post','', 'gs-subtle'),'afterend')
 insert($('.clock-card'),'gs-clock',btn('available','Set public activity','', 'gs-yellow'))

 insert($('.studio-column'),'gs-studio',btn('studio','Manage stream requests'))
 const profile=$('.profile-identity')
 const who=location.pathname.match(/^\/people\/(\d+)\/?$/)?.[1]
 if($('.gs-profile')&&$('.gs-profile').dataset.who!==(who||''))$('.gs-profile').remove()
 if(profile&&!$('.gs-profile')){
  const html=who?shakeButton(who)+btn('person','Connections & credits',who):btn('handshakes','My handshakes')
  profile.insertAdjacentHTML('afterend','<div class="gs gs-profile" data-who="'+(who||'')+'">'+html+'</div>')
 }
 const detail=$('#asset-detail')
 if(detail?.dataset.assetKey&&detail.querySelector('.premium-chart-panel')&&!$('.gs-room')){
  activeKey=detail.dataset.assetKey;activeSymbol=detail.dataset.symbol
  insert(detail.querySelector('.premium-chart-panel'),'gs-room','<div class="gs-faces"></div>'+btn('room','Open chart room',activeKey,'gs-main')+btn('attention','Attention',activeKey)+btn('credit','Give credit',activeKey,'gs-subtle'),'afterend')
  roomTime=0
  refreshRoom()
 }
 mountHands()
 if($('.floor-post')&&!cardsTimer)cardsTimer=setTimeout(()=>{cardsTimer=null;decoratePosts()},160)
 const tab=params.get('panel')
 if(tab&&!launched&&(!['room','attention','create','credit'].includes(tab)||activeKey)){
  launched=true
  open(tab,['room','attention','credit'].includes(tab)?activeKey:params.get('item')||'')
 }
}
function schedule(){if(!raf)raf=requestAnimationFrame(mount)}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true})
mount()
})()
