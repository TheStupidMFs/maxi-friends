const {api,esc:e,coin,coinImage,token,login}=window.MF
const $=s=>document.querySelector(s)
const session=token(),same=()=>session===token()
const ref=new URLSearchParams(location.search).get('ref')||''
const validInvite=/^[a-f0-9]{12}$/i.test(ref)
function deskLogin(){
 // A newly opened invite takes priority over an abandoned sign-in elsewhere.
 if(!session&&validInvite)sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
 return login()
}
if(!session){
 const account=$('#account')
 account.textContent='Sign in'
 account.href='/'
 account.onclick=event=>{event.preventDefault();deskLogin()}
}
const money=n=>Number(n).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:8})
const titles={brief:'Daily brief',markets:'Watchlist',alerts:'Price alerts',wallets:'Wallet activity',network:'My network',studio:'Creator tools',news:'Market news',season:'My season',invites:'Refer a friend',communities:'Community tools'}
const names=Object.keys(titles)
const button=(act,label,i='',style='')=>`<button type="button" class="${style}" data-act="${act}" data-i="${e(i)}">${e(label)}</button>`
const link=(url,label)=>`<a href="${e(url)}">${e(label)}</a>`
const row=(a,b)=>`<div class="row"><span>${a}</span><strong>${b}</strong></div>`
const numbers=obj=>'<div class="numbers">'+Object.entries(obj).map(([k,v])=>`<div><b>${e(v)}</b>${k}</div>`).join('')+'</div>'
const fold=(label,body)=>`<details><summary>${label}</summary>${body}</details>`
const form=(name,body,label)=>`<form data-form="${name}">${body}<button class="primary">${label}</button></form>`
const input=(name,hint,len=28)=>`<input required name="${name}" aria-label="${hint}" placeholder="${hint}" maxlength="${len}" autocomplete="off">`
const set=(id,html)=>{const el=$('#d-'+id);if(el&&same())el.innerHTML=html}
let d,p,prices,watch,schedule,wallets,selected=-1,busy=false,lastSignature='',timer
function notice(msg){
 clearTimeout(timer)
 $('#message').textContent=msg
 if(msg)timer=setTimeout(()=>$('#message').textContent='',8000)
}
function preview(){
 $('#board').innerHTML=`<section class="wide"><span class="kicker">MAXI+ / STUPID MF HOLDERS</span><h2>Your personal dashboard</h2><p>Keep your watchlist, wallet overview and creator stats together. Open your Desk with MAXI+ or a verified Stupid MFs NFT.</p><div class="actions">${session?'':button('login','Sign in','','primary')}<a class="btn" href="/membership/#plus">View plans</a></div></section>
 <section class="wide v-example"><span class="kicker">Desk preview · Example</span><h2>Plan your day</h2><div class="v-board"><div><b>Market briefing</b><p>Review watchlist moves and price alerts.</p></div><div><b>Creator insights</b><p>Review reach and activity on your profile.</p></div><div><b>Weekly plan</b><p>Turn one of your recent posts into a follow-up.</p></div></div></section>
 <section><h2>Free</h2><p>Explore Markets, build a watchlist, and join live chat. Upgrade to start earning MAXI Bucks.</p>${link('/markets/','Explore markets')}</section>
 <section><h2>MAXI+</h2><p>$4.99 monthly or $49.99 yearly. Includes Desk, saved dashboards, creator analytics, member referrals and 50 Bucks per daily clock-in.</p><small>Verified Stupid MF holders get Desk with their existing holder rate. Rewards don’t stack.</small></section>`
 if(d?.unavailable)$('#message').textContent='Membership verification is temporarily unavailable. Please reload.'
}
// A referral link is for the recipient. Keep the sender's shortcuts separate
// so they work even when Refer a friend is hidden in the saved Desk layout.
const shareView=!ref && new URLSearchParams(location.search).get('view')==='invites'
function openReferrals(){
 document.title='Share & earn · MAXI Friends'
 $('#desk').classList.add('ref-mode')
 $('#desk .topline').innerHTML='<a class="ref-back" href="/desk/"><svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>MAXI Desk</a>'
}
function renderReferrals(){
 const unavailable=d?.unavailable || (d?.active && (!/^[a-f0-9]{12}$/i.test(d.code||'') || !d.refs))
 const active=d?.active && !unavailable
 const head='<div class="ref-banner"><span>Share &amp; earn</span><h1>Refer a friend</h1></div>'
 const intro='<p class="ref-reward">Earn <strong>1,000 MAXI Bucks</strong> when your friend makes their first qualifying MAXI+ payment.</p>'
 let controls=''
 if(active){
  controls='<div class="ref-code"><div><small>Your referral code</small><code>'+e(d.code)+'</code></div>'+button('code','Copy code')+'</div>'+
   '<div class="actions">'+button('copy','Copy invite link','','primary')+
    (typeof navigator.share==='function'?button('share','Share…'):'')+'</div>'+
   '<output class="ref-status" role="status"></output>'+
   '<div class="ref-totals">'+numbers({'Accepted':d.refs.joined,'Paid':d.refs.paid,'Bucks earned':Number(d.refs.bucks).toLocaleString('en-US')})+'</div>'
 }else if(unavailable){
  controls='<p role="alert">We couldn’t check your membership.</p><a class="btn" href="/desk/?view=invites">Try again</a>'
 }else{
  controls='<div class="actions">'+(session?'<a class="btn primary" href="/membership/#compare-plans">Explore MAXI+</a>':
   button('login','Sign in to get your link','','primary'))+'</div>'
 }
 $('#board').innerHTML='<section id="ref-card">'+head+'<div class="ref-body">'+intro+
  '<p>You need MAXI+ when they accept and when they pay. A verified Stupid MF NFT includes MAXI+.</p>'+controls+
  '<div class="ref-terms"><h2>How it works</h2><p>Send your link or code. Your friend must accept within 24 hours of joining, before starting MAXI+.</p>'+
  '<p>Monthly and annual plans count. Trials and renewals don’t earn Bucks.</p></div></div></section>'
}
async function shareReferral(action){
 if(!d?.active||d.unavailable||!/^[a-f0-9]{12}$/i.test(d.code||''))return
 // Version the preview URL once for links previously shared without card metadata.
 const url=location.origin+'/desk/?ref='+d.code+'&card=1'
 const feedback=$('.ref-status')
 if(feedback)feedback.textContent=''
 const status=msg=>{
  if(!same())return
  if(feedback)feedback.textContent=msg
  else notice(msg)
 }
 if(action==='share'){
  try{
   await navigator.share({title:'MAXI Friends',text:'Join me on MAXI Friends. Accept my invite within 24 hours of signing up, before starting MAXI+. I can earn 1,000 MAXI Bucks on your first qualifying MAXI+ payment.',url})
  }catch(err){if(err.name!=='AbortError')status('Sharing is unavailable. Use Copy invite link.')}
  return
 }
 const code=action==='code', value=code?d.code:url
 try{
  await navigator.clipboard.writeText(value)
  status(code?'Referral code copied.':'Invite link copied.')
 }catch{
  if(same())prompt(code?'Copy your referral code':'Copy your invite link',value)
 }
}

function invitation(){
 if(!ref&&!d?.eligible)return
 $('#invite').innerHTML='<h2>Have an invite code?</h2><p>Accept within 24 hours of joining, before starting MAXI+. Your inviter sees totals only. They earn 1,000 MAXI Bucks if their MAXI+ access is active when you make your first qualifying payment.</p>'+
 (!session?button('login','Sign in to review'):d.eligible?form('accept',input('code','Invite code',12),'Accept invitation'):'<small>This account has already accepted an invite, started MAXI+ or passed the 24-hour window.</small>')
 if(validInvite&&$('#invite input'))$('#invite input').value=ref
}
const collapsed=new Set(['communities','invites','season'])
function setPanel(key,hide){
 const body=$('#d-'+key)
 if(!body)return
 body.hidden=hide
 if(hide)collapsed.add(key)
 else collapsed.delete(key)
 const toggle=body.parentElement.querySelector('.desk-fold')
 toggle.setAttribute('aria-expanded',String(!hide))
 toggle.setAttribute('aria-label',(hide?'Expand ':'Collapse ')+titles[key])
}
function arrange(){
 for(const el of document.querySelectorAll('#d-news'))clearTimeout(el.newsTimer)
 $('#board').innerHTML=p.order.filter(k=>!p.hidden.includes(k)).map(k=>`<section class="${k==='brief'?'wide':''}"><h2>${titles[k]}<button class="desk-fold" type="button" aria-controls="d-${k}"><i aria-hidden="true" class="mi mi-down"></i></button></h2><div id="d-${k}">Loading…</div></section>`).join('')
 if(!$('#board').childElementCount)$('#board').innerHTML='<section class="desk-empty"><h2>All sections hidden</h2><p>Choose Customize to bring sections back to your Desk.</p></section>'
 for(const b of document.querySelectorAll('#board .desk-fold')){
  const k=b.getAttribute('aria-controls').slice(2)
  b.onclick=()=>setPanel(k,!collapsed.has(k))
  setPanel(k,collapsed.has(k))
 }
 render()
 let jump=$('#desk-jump')
 if(!jump){
  jump=document.createElement('div')
  jump.id='desk-jump'
  jump.className='mt-jump'
  $('#message').before(jump)
 }
 const visible=p.order.filter(k=>!p.hidden.includes(k))
 function go(id){
  setPanel(id==='portfolio'?'markets':id,false)
  const target=id==='portfolio'?$('#portfolio'):$('#d-'+id)?.parentElement
  if(!target)return
  target.tabIndex=-1
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
 }
 jump.replaceChildren()
 for(const [id,label] of [['portfolio','Portfolio'],['alerts','Price alerts'],['wallets','Wallets']]){
  if(!visible.includes(id==='portfolio'?'markets':id))continue
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=()=>go(id)
  jump.append(b)
 }
 if(visible.length){
  const pick=document.createElement('select')
  pick.setAttribute('aria-label','Jump to Desk section')
  pick.add(new Option('Jump to section',''))
  for(const k of visible)pick.add(new Option(titles[k],k))
  pick.onchange=()=>{if(pick.value)go(pick.value);pick.value=''}
  jump.append(pick)
 }
}
function layout(){
 $('#layout').innerHTML='<label><input type="checkbox" data-home="1" '+(localStorage.getItem('mf.deskAfter.'+d.owner)?'checked':'')+'> Offer Desk after clock-in on this device</label>'+p.order.map((k,i)=>`<div class="row"><label><input type="checkbox" data-show="${k}" ${p.hidden.includes(k)?'':'checked'}>${titles[k]}</label>${i?button('up','Up',i):''}${i<p.order.length-1?button('down','Down',i):''}</div>`).join('')+'<small>Changes save to your membership.</small>'
}
async function change(update,after){
 if(busy||!same())throw Error('Wait for the previous save or reload your Desk.')
 busy=true
 try{
  const next=structuredClone(p)
  update(next)
  const res=await api('/desk/save',{...next,version:d.version})
  if(!same())return location.reload()
  d.version=res.version;p=next
  after?.()
 }finally{busy=false}
}
const options=()=>'<select name="symbol" aria-label="Market">'+(prices?.assets||[]).filter(a=>Number(a.priceUsd)>0).map(a=>'<option>'+e(a.symbol)+'</option>').join('')+'</select>'
const amount=hint=>`<input aria-label="${hint}" required type="number" step="any" min="0" name="amount" placeholder="${hint}">`
const quote=s=>prices?.assets?.find(a=>a.symbol===s&&a.priceUsd>0)
const pct=n=>Number.isFinite(n)?`<span class="${n>=0?'up':'down'}">${n>0?'+':''}${n.toFixed(2)}%</span>`:''
function market(only,submitted){
 // Keep unfinished forms when a neighboring list changes.
 const drafts=[...document.querySelectorAll('#d-markets details[open] form, #d-alerts form')]
  .filter(form=>form.dataset.form!==submitted && [...form.elements].some(el=>
   el.tagName==='SELECT'?el.selectedIndex>0:el.tagName==='INPUT'&&el.value))

 const tracked=watch?.items||[]
 const list=p.boards[selected]?.coins.map(symbol=>({symbol}))||tracked
 const items=list.length?list:(selected<0?['BTC','ETH','SOL'].map(symbol=>({symbol})):[])
 const priced=items.filter(a=>!a.chainId).map(a=>quote(a.symbol)).filter(a=>Number.isFinite(a?.change24h))
 const mover=priced.sort((a,b)=>Math.abs(b.change24h)-Math.abs(a.change24h))[0]
 const hits=p.alerts.filter(x=>{const a=quote(x.symbol);return !prices?.stale&&a&&(x.side==='above'?a.priceUsd>=x.price:a.priceUsd<=x.price)})
 const total=p.holdings.reduce((sum,x)=>sum+x.amount*(quote(x.symbol)?.priceUsd||0),0)
 const complete=p.holdings.every(x=>quote(x.symbol))
 set('brief',`<p>Welcome, <b>${e(d.name)}</b>. ${prices===undefined?'Checking your watchlist and price alerts…':mover?e(mover.symbol)+' moved the most among your priced assets over 24h at '+pct(mover.change24h)+'.':'Choose assets in Markets to update your watchlist.'} ${hits.length?'<b>'+hits.length+' price conditions met.</b>':''}</p><div class="actions"><a class="btn primary" href="/markets/?watchlist=1">Open watchlist</a><a class="btn" href="/seasons/#markets">Conviction analytics</a>${button('refresh','Refresh prices')}</div><small>${prices?((prices.stale?'Delayed · ':'')+'Market snapshot · '+new Date(prices.updatedAt).toLocaleString()):prices===undefined?'Loading prices…':'Price data unavailable'} · ${d.holder?'Holder access':'MAXI+'}</small>`)
 if(only==='brief')return
 if(only!=='alerts')set('markets',`<div class="actions">${button('board','Watching',-1,selected===-1?'primary':'')}${p.boards.map((b,i)=>button('board',b.name,i,selected===i?'primary':'')).join('')}</div>
 ${!tracked.length&&selected<0?'<small>'+(watch?'Starter markets':watch===undefined?'Loading watchlist…':'Watchlist unavailable · starter markets')+'</small>':''}
 ${items.map(x=>{const a=!x.chainId&&quote(x.symbol);return row('<a href="'+(x.chainId?'/markets/?dex='+encodeURIComponent(x.assetKey):coin(x.symbol))+'">'+coinImage(x)+e(x.symbol)+'</a>',a?money(a.priceUsd)+' '+pct(a.change24h):'Open chart')}).join('')}
 <p>${link('/markets/?watchlist=1','Edit watchlist')}</p>${selected>=0?button('deleteBoard','Remove dashboard',selected):''}
 ${fold('Save a market dashboard',form('board',input('name','Dashboard name',24)+input('coins','Tickers, e.g. BTC SOL',1500),'Save dashboard')+'<small>Up to eight dashboards of quoted assets.</small>')}
 <h3 id="portfolio">Private portfolio</h3>${p.holdings.length?'<b>'+(complete?money(total):'Incomplete prices')+'</b>':''}
 ${p.holdings.map((x,i)=>row(e(x.amount)+' '+e(x.symbol),button('removeHolding','Remove',i))).join('')}
 ${prices?fold('Add a holding',form('holding',options()+amount('Units'),'Add holding')):''}`)
 if(only!=='markets')set('alerts','<p>Checks USD prices every minute while Desk is visible. Up to 50 conditions.</p>'+p.alerts.map((x,i)=>row((hits.includes(x)?'<b class="up">Met · </b>':'')+e(x.symbol)+' '+x.side+' '+money(x.price),button('removeAlert','Remove',i))).join('')+
 (prices?form('alert',options()+'<select name="side" aria-label="Direction"><option>above</option><option>below</option></select>'+amount('Price in USD'),'Save alert'):'<small>Refresh prices to add an alert.</small>'))
 for(const form of drafts){
  if(form.isConnected)continue
  const replacement=$('#board [data-form="'+form.dataset.form+'"]')
  if(replacement)(replacement.closest('details')||replacement).replaceWith(form.closest('details')||form)
 }
}
function walletPanel(){
 const latest=wallets?.events?.[0]?.signature
 if(latest&&lastSignature&&latest!==lastSignature)notice('New wallet activity. Review your tracked addresses.')
 lastSignature=latest||lastSignature
 set('wallets','<p>Public Solana addresses only. Activity checks while Desk is visible. Never enter a private key.</p>'+
 (wallets?wallets.wallets.map((w,i)=>row(e(w.label||w.address.slice(0,8))+(w.unavailable?' · Unavailable':''),button('forget','Forget',i))).join('')+
 wallets.events.slice(0,3).map(x=>row(link('https://solscan.io/tx/'+x.signature,(x.failed?'Failed · ':'')+(x.label||x.address.slice(0,8))),x.time?new Date(x.time).toLocaleString():'Recorded')).join(''):wallets===undefined?'<small>Loading wallet activity…</small>':'<small>Wallet feed unavailable.</small>')+
 form('wallet',input('address','Public address',44)+input('label','Private label'),'Track wallet'))
}
function network(){
 set('network','<p>People who publicly follow markets on your list. Notes stay private.</p>'+
 (d.people.length?d.people.map(x=>row(link('/people/'+x.id,x.name)+' · '+x.common+' shared',button('contact','Save contact',x.id))).join(''):link('/district/','Find people and teams'))+
 p.contacts.map((x,i)=>fold('Contact · '+e(d.people.find(y=>y.id===x.id)?.name||'#'+x.id),link('/people/'+x.id,'View profile')+form('note','<input name="i" type="hidden" value="'+i+'"><input aria-label="Private note" name="note" placeholder="Private note" maxlength="240" value="'+e(x.note)+'">','Save note')+button('removeContact','Remove contact',i))).join(''))
}
function studio(){
 set('studio','<p>'+link('/studio/','Design a post')+' · '+link('/studio/record/','Record a podcast')+'</p>'+(d.stats?numbers({Posts:d.stats.posts,Likes:d.stats.likes,Replies:d.stats.replies})+'<small>Engagement on active posts from the past 30 days</small>':'<p>Stats unavailable</p>')+
 (schedule?schedule.items.map(x=>row(e(x.body.slice(0,70)||'Photo')+'<small>'+x.state+' · '+new Date(x.due).toLocaleString()+'</small>',button('cancel','Cancel post',x.id))).join(''):schedule===undefined?'<small>Loading scheduled posts…</small>':'<small>Queue unavailable</small>')+
 (d.holder?fold('Schedule a Floor post',form('post',input('body','Write a post',800)+'<input aria-label="Publish in local time" name="due" type="datetime-local" required>','Schedule')):'<p>Schedule text from My week in My Brand after your first 24 hours.</p>')+
 '<p>'+link('/creator-studio/','Go live with OBS')+' · '+link('/live/','Live & clips')+'</p>'+button('monitor','Open chat monitor')+'<small>Approved creators can monitor MAXI and Twitch side by side.</small>')
}
function extras(){
 set('communities',(d.benefits||[]).filter(x=>x.kind!=='merch').map(x=>row(e(x.kind)+' member code',e(x.code))).join('')+'<div id="claim"></div><p>'+link('/c/stuck/','$STUCK community')+' · '+link('/markets/?asset=stuck&view=tks','Explore TKS')+' · '+link('/coffee/','MAXI Coffee')+'</p><h3>What should we add next?</h3><p>Save your interest. No purchase or reservation.</p>'+
 Object.entries({pro:'Community Pro',relay:'Multistream & shared chat',coffee:'Coffee perks'}).map(([k,v])=>row(v,button('interest',p.interest.includes(k)?'Interested':'Interested?',k,p.interest.includes(k)?'primary':''))).join(''))
}
function render(){
 market();network();studio();walletPanel();extras()
 set('season','<p>'+e(d.season.name)+' · Day '+d.season.day+'</p><h3>'+(d.shifts>=7?'Seven shifts complete':'Clock in on seven days')+'</h3><p>'+d.shifts+' shifts this season</p><progress max="7" value="'+Math.min(d.shifts,7)+'"></progress><p>Seven clock-ins unlock a gold MAXI+ badge for this season.</p><label><input type="checkbox" id="badge" '+(p.badge?'checked':'')+'> Show MAXI+ badge on my profile</label><p>'+link('/seasons/#career','My MAXI ID')+' · '+link('/seasons/#store','Profile cosmetics')+'</p>')
 set('invites',numbers({'Joined':d.refs.joined,'Paid':d.refs.paid,'Bucks':Number(d.refs.bucks).toLocaleString('en-US')})+'<p>Earn 1,000 MAXI Bucks when a friend makes their first qualifying MAXI+ payment. You need MAXI+ when they accept and when they pay, including through a verified Stupid MF. Monthly and annual plans both count.</p><code>'+d.code+'</code><div class="actions">'+button('copy','Copy invite link','','primary')+button('code','Copy code')+'</div><small>New accounts can accept within 24 hours. Trials and renewals don’t earn bonuses.</small>')
 if($('#d-news'))window.MF.news($('#d-news'))
 if($('#claim'))api('/token/stuck/profile').then(r=>{
  const box=$('#claim')
  if(!box||!r.editor||!same())return
  box.innerHTML='<h3>$STUCK · Community Pro preview</h3><small>Last 7 days · Owner view</small>'+numbers({Mentions:r.editor.stats.mentions,Authors:r.editor.stats.authors,Team:r.members.filter(m=>m.accepted).length})+link('/c/stuck/','Manage community')
 }).catch(()=>{})
}
async function refresh(){
 const [a,b]=await Promise.all([api('/market/assets').catch(()=>null),api('/market/watchlist').catch(()=>null)])
 prices=a;watch=b
 const editingMarkets=$('#d-markets details[open]')||$('#d-markets')?.contains(document.activeElement)
 const editingAlerts=$('#d-alerts')?.contains(document.activeElement)||$('#d-alerts input')?.value||[...document.querySelectorAll('#d-alerts select')].some(el=>el.selectedIndex>0)
 market(editingMarkets?(editingAlerts?'brief':'alerts'):(editingAlerts?'markets':undefined))
}
async function activity(){
 wallets=await api('/seasons/wallets').catch(()=>null)
 if(!$('#d-wallets')?.contains(document.activeElement)&&![...document.querySelectorAll('#d-wallets input')].some(x=>x.value))walletPanel()
}
async function init(){
 if(shareView)openReferrals()
 if(session)d=await api('/desk/home')
 if(!same())return location.reload()
 invitation()
 if(shareView)return renderReferrals()
 if(!d?.active)return preview()
 p=d.prefs;p.order=[...new Set([...p.order,...names])].filter(k=>names.includes(k))
 $('#tools').insertAdjacentHTML('beforeend',button('custom','Customize','','primary'))
 arrange()
 refresh();activity()
 schedule=await api('/floor/scheduled').catch(()=>null)
 if(!$('#d-studio')?.contains(document.activeElement))studio()
 setInterval(()=>{if(!document.hidden&&same()){refresh();if($('#d-wallets'))activity()}},60000)
}
async function action(a,i){
 const n=Number(i)
 if(a==='closeMonitor')return $('#monitor').replaceChildren()
 if(a==='monitor'){
  const box=$('#monitor')
  if(box.childElementCount){box.replaceChildren();return}
  const {monitor}=await import('./studio.js')
  await monitor(box,d.simulcast)
  box.insertAdjacentHTML('afterbegin',button('closeMonitor','Close chat monitor'))
  box.scrollIntoView({block:'center'})
  return
 }
 if(a==='login')return deskLogin()
 if(a==='custom'){layout();return $('#edit').showModal()}
 if(a==='up'||a==='down')return change(x=>{
  const [k]=x.order.splice(n,1);x.order.splice(n+(a==='up'?-1:1),0,k)
 },()=>{layout();arrange()})
 if(a==='refresh')return refresh()
 if(a==='board'){selected=n;return market('markets')}
 if(a==='deleteBoard')return change(x=>x.boards.splice(n,1),()=>{selected=-1;market('markets')})
 if(a==='removeAlert')return change(x=>x.alerts.splice(n,1),()=>market('alerts'))
 if(a==='removeHolding')return change(x=>x.holdings.splice(n,1),()=>market('markets'))
 if(a==='removeContact')return change(x=>x.contacts.splice(n,1),network)
 if(a==='interest')return change(x=>{x.interest=x.interest.includes(i)?x.interest.filter(v=>v!==i):[...x.interest,i]},extras)
 if(a==='contact'){
  if(p.contacts.some(x=>x.id===n))return notice('Already saved.')
  await change(x=>x.contacts.push({id:n,note:''}),network);return notice('Contact saved. Open the contact to add a private note.')
 }
 if(a==='copy'||a==='code'||a==='share')return shareReferral(a)
 if(a==='forget'){await api('/seasons/wallets',{action:'forget',address:wallets.wallets[n].address});lastSignature='';await activity()}
 if(a==='cancel'&&confirm('Cancel this scheduled post?')){
  const item=schedule.items.find(x=>x.id===n)
  await api('/floor/scheduled',{action:'cancel',id:n,revision:item.revision})
  schedule=await api('/floor/scheduled');studio()
 }
}
async function submit(k,v,f){
 if(k==='accept'){await api('/desk/accept',{code:v.code});$('#invite').textContent='Invitation accepted.';if(!shareView)history.replaceState(null,'','/desk/');return}
 if(k==='wallet'){await api('/seasons/wallets',{action:'follow',...v});f.reset();await activity();walletPanel();return}
 if(k==='post'){
  f.dataset.key||=crypto.randomUUID()
  await api('/floor/scheduled',{action:'create',key:f.dataset.key,body:v.body,due:new Date(v.due).getTime()})
  schedule=await api('/floor/scheduled');studio();return notice('Post scheduled.')
 }
 if(k==='note'){await change(x=>x.contacts[v.i].note=v.note,network);return notice('Note saved.')}
 if(k==='board'){
  const coins=[...new Set(v.coins.trim().toUpperCase().split(/[ ,]+/))]
  if(coins.some(s=>!quote(s)))throw Error('Choose tickers from the established market board.')
  return change(x=>x.boards.push({coins,name:v.name}),()=>{selected=p.boards.length-1;market('markets','board')})
 }
 if(!(Number(v.amount)>0))throw Error('Enter a positive amount.')
 if(k==='holding')return change(x=>x.holdings.push({symbol:v.symbol,amount:Number(v.amount)}),()=>{market('markets','holding');notice('Holding saved to your private portfolio.')})
 if(k==='alert')return change(x=>x.alerts.push({symbol:v.symbol,price:Number(v.amount),side:v.side}),()=>{market('alerts','alert');notice('Price alert saved.')})
}
$('#desk').onclick=async ev=>{
 const b=ev.target.closest('[data-act]')
 if(!b)return
 if(!same())return location.reload()
 b.disabled=true
 try{await action(b.dataset.act,b.dataset.i)}catch(err){if($('#edit').open)$('#edit').close();notice(err.message)}finally{b.disabled=false}
}
$('#desk').onsubmit=async ev=>{
 const f=ev.target
 if(!f.dataset.form)return
 ev.preventDefault()
 if(!same())return location.reload()
 const b=f.querySelector('button')
 b.disabled=true
 try{await submit(f.dataset.form,Object.fromEntries(new FormData(f)),f)}catch(err){notice(err.message)}finally{b.disabled=false}
}
$('#board').onchange=ev=>{
 if(ev.target.id!=='badge')return
 change(x=>x.badge=ev.target.checked,()=>notice('Profile updated.')).catch(err=>{ev.target.checked=p.badge;notice(err.message)})
}
$('#layout').onchange=ev=>{
 if(ev.target.dataset.home){
  const key='mf.deskAfter.'+d.owner
  if(ev.target.checked)localStorage.setItem(key,'1')
  else localStorage.removeItem(key)
  return
 }
 const k=ev.target.dataset.show
 change(x=>{x.hidden=ev.target.checked?x.hidden.filter(t=>t!==k):[...x.hidden,k]},arrange).catch(err=>{layout();$('#edit').close();notice(err.message)})
}
window.addEventListener('storage',()=>{if(!same())location.reload()})
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
init().catch(err=>{$('#board').innerHTML='<section class="desk-error" role="alert"><h2>Unable to open Desk</h2><p>'+e(err.message)+'</p>'+button('login','Sign in again')+'</section>'})

