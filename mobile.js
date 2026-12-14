(()=>{
 const {api,token,esc:e}=window.MF
 const $=s=>document.querySelector(s)
 const menu=$('.mf-menu'),panel=document.createElement('dialog')
 panel.className='mf-pane6';panel.setAttribute('aria-label','MAXI Friends account')
 document.body.append(panel)
 const link=(url,name,hint='')=>'<a class="v6link" href="'+e(url)+'"><span>'+e(name)+(hint?'<small>'+e(hint)+'</small>':'')+'</span><b aria-hidden="true">›</b></a>'
 const btn=(id,name,cls='')=>'<button type="button" class="'+cls+'" id="'+id+'">'+e(name)+'</button>'
 let revision=0,account=token(),hub
 function draw(name,content){
  revision++
  if(menu.open)menu.close()
  panel.innerHTML='<header><img width="78" src="/assets/maxi-wordmark.svg" alt="MAXI"><button type="button" aria-label="Close" id="v6x">×</button></header><h2>'+e(name)+'</h2>'+content+'<output role="status"></output>'
  $('#v6x').onclick=()=>panel.close()
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
 }
 const note=t=>{const output=panel.querySelector('output');if(output){output.textContent=t;output.scrollIntoView({block:'nearest'})}}
 panel.addEventListener('click',ev=>{if(ev.target.closest('a'))panel.close()})
 async function action(b,run){
  const v=revision;b.disabled=true
  try{await run()}catch(err){if(v===revision)note(err.message)}finally{b.disabled=false}
 }
 function enter(result){
  if(!result.token||token())return
  window.MFAccount.start(result.token)
  sessionStorage.removeItem('maxi.guest.signin')
  const next=sessionStorage.getItem('maxi.auth.return')||'/'
  sessionStorage.removeItem('maxi.auth.return')
  location.replace(next.startsWith('/')&&new URL(next,location.origin).origin===location.origin?next:'/')
 }
 function email(){
  draw('Sign in by email','<p>Use the same sign-in method each time. Wallet and Google accounts stay separate.</p><form><label>Email<input type="email" name="email" autocomplete="email" required maxlength="254"></label><button>Send code</button></form>')
  const f=panel.querySelector('form')
  f.onsubmit=ev=>{
   ev.preventDefault()
   const email=f.elements.email.value
   action(f.querySelector('button'),async()=>{
    const {ticket}=await api('/access/code',{email})
    if(!f.isConnected||!panel.open)return
    draw('Check your email','<p>Enter the 8-digit code sent to '+e(email)+'. It expires in 10 minutes.</p><form><input name="code" aria-label="Email code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" required maxlength="8"><button>Continue</button></form>'+btn('changeMail','Change email','soft'))
    $('#changeMail').onclick=()=>window.setTimeout(()=>signIn(true),0)
    const g=panel.querySelector('form')
    g.onsubmit=event=>{event.preventDefault();action(g.querySelector('button'),async()=>enter(await api('/access/verify',{email,ticket,code:g.elements.code.value})))}
   })
  }
 }
 function signIn(mail=false){
  if(mail)return email()
  if(!sessionStorage.getItem('maxi.auth.return'))sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
  draw('Welcome to MAXI','<p>Meet collaborators, follow markets and join the World. Returning members should use their original sign-in method.</p>'+btn('v6wallet','Continue with wallet')+'<div id="otherMethods"></div><p class="hint">New sign-in methods create separate profiles. Never share a seed phrase or a sign-in code.</p>'+btn('v6browse','Keep browsing','soft'))
  $('#v6wallet').onclick=()=>{sessionStorage.setItem('maxi.guest.signin','1');location.assign('/')}
  $('#v6browse').onclick=()=>{sessionStorage.removeItem('maxi.auth.return');panel.close()}
  const host=$('#otherMethods')
  api('/access/methods').then(d=>{
   if(!host.isConnected||!panel.open)return
   if(d.email){host.innerHTML=btn('v6email','Continue with email','soft');$('#v6email').onclick=email}
   if(d.client){
    const google=async()=>{
     const {ticket}=await api('/access/nonce',{})
     if(!host.isConnected)return
     window.google.accounts.id.initialize({client_id:d.client,nonce:ticket,callback:r=>{if(panel.open&&host.isConnected)action($('#v6wallet'),async()=>enter(await api('/access/google',{credential:r.credential,ticket})))}})
     window.google.accounts.id.renderButton(host.appendChild(document.createElement('div')),{type:'standard',size:'large',width:Math.min(340,host.clientWidth)})
    }
    if(window.google?.accounts)return google()
    const js=document.createElement('script');js.src='https://accounts.google.com/gsi/client';js.onload=()=>google().catch(()=>note('Reopen sign-in to retry Google.'));document.head.append(js)
   }
  }).catch(()=>{})
 }
 window.maxiSignIn=signIn
 const incoming=new URL(location.href).searchParams.get('invite')
 if(incoming&&/^[a-f0-9-]{36}$/.test(incoming)){
  sessionStorage.setItem('mf.invite',incoming)
  const clean=new URL(location.href);clean.searchParams.delete('invite');history.replaceState(history.state,'',clean)
 }
 const goals=[['Work','/district/','Find people and projects'],['Markets','/markets/','Build a watchlist'],['Live','/live/','Watch or host a stream'],['Play','/play/','Meet in the Plaza']]
 const goalKey=()=> 'mf.start.'+hub.me.code
 function welcome(){
  if(!localStorage.getItem(goalKey()))localStorage.setItem(goalKey(),'Floor')
  draw('Where to first?','<p>Choose a shortcut for your menu. You can change it anytime.</p>'+goals.map(([n,url,h])=>link(url,n,h)).join('')+btn('v6later','Stay on the Floor','soft'))
  panel.querySelectorAll('a').forEach((el,i)=>el.onclick=()=>localStorage.setItem(goalKey(),goals[i][0]))
  $('#v6later').onclick=()=>{localStorage.setItem(goalKey(),'Floor');panel.close()}
 }
 async function getHub(){
  const result=await api('/access/hub')
  if(token()!==account)return
  hub=result
  const invite=sessionStorage.getItem('mf.invite')
  if(invite&&(invite===hub.me.code||!hub.eligible))sessionStorage.removeItem('mf.invite')
  if(invite&&invite!==hub.me.code&&hub.eligible&&!panel.open){
   draw('You have an invite','<p>Accept to count this introduction. The inviter sees a total only. There are no financial rewards.</p>'+btn('v6yes','Accept invite')+btn('v6no','Skip','soft'))
   $('#v6yes').onclick=ev=>action(ev.target,async()=>{hub=await api('/access/hub',{code:invite});sessionStorage.removeItem('mf.invite');welcome()})
   $('#v6no').onclick=()=>{sessionStorage.removeItem('mf.invite');welcome()}
  }else if(!localStorage.getItem(goalKey())&&location.pathname==='/'&&!panel.open&&!menu.open&&!$('dialog[open]')&&!location.search)welcome()
 }
 function profile(){
  draw('My account','<form><label>Display name<input name="name" maxlength="24" required value="'+e(hub.me.name)+'"></label><label><input type="checkbox" name="visible" '+(hub.me.visible?'checked':'')+'> Public profile</label><button>Save profile</button></form><p>Profile visibility also controls your published résumé and spaces.</p>'+link('/shift/#membership','Membership',hub.wallet?'Check licenses and manage businesses':'Builder account · Separate from wallet memberships')+link('/shift/#bank','MAXI ID','Attendance, rewards and finishes')+link('/alerts','Alerts & preferences')+btn('v6goal','Change my shortcut','soft')+btn('v6copy','Invite a friend · '+hub.count+' accepted','soft')+(hub.moderator?btn('v6cases','World moderation','soft')+link('/manager','Manager panel'):'')+link('/support/#safety','Safety & support')+btn('v6out','Sign out','danger'))
  const f=panel.querySelector('form')
  f.onsubmit=ev=>{ev.preventDefault();action(f.querySelector('button'),async()=>{
   await api('/access/profile',{name:f.elements.name.value,public:f.elements.visible.checked});location.reload()
  })}
  $('#v6goal').onclick=welcome
  $('#v6copy').onclick=async()=>{
   const url=location.origin+'/?invite='+hub.me.code
   try{if(navigator.share)await navigator.share({title:'Meet me on MAXI Friends',url})
   else{await navigator.clipboard.writeText(url);note('Invite copied.')}}catch(err){if(err.name!=='AbortError')note(url)}
  }
  $('#v6out').onclick=async ev=>{ev.target.disabled=true;try{await api('/access/signout',{})}catch{}window.MFAccount.leave()}
  if(hub.moderator)$('#v6cases').onclick=ev=>action(ev.target,async()=>review(await api('/access/cases')))
 }
 function review(d){
  draw('World reports',link('/manager','View other moderation tools')+'<p>Timeout prevents new World joins for 24 hours. Existing sessions can finish.</p>'+d.items.map(r=>'<details><summary>'+e(r.name)+' · '+e(r.decision||'Open')+'</summary><p>'+e(r.room)+' · '+e(new Date(r.created).toLocaleString())+'</p><p>'+e(r.reason)+'</p><form data-case="'+r.id+'"><select aria-label="Decision"><option value="dismiss">Dismiss</option><option value="timeout">24-hour timeout</option><option value="restore">Restore</option></select><input required maxlength="300" placeholder="Reason for decision"><button>Record decision</button></form></details>').join('')+'<h3>Recent decisions</h3>'+d.audit.map(r=>'<p>#'+r.report+' · '+e(r.decision)+' by '+r.moderator+' · '+e(r.reason)+'</p>').join(''))
  for(const f of panel.querySelectorAll('form'))f.onsubmit=ev=>{ev.preventDefault();action(f.querySelector('button'),async()=>review(await api('/access/cases',{report:Number(f.dataset.case),decision:f.querySelector('select').value,reason:f.querySelector('input').value})))}
 }
 const nav=menu.querySelector('nav')
 nav.insertAdjacentHTML('beforebegin','<div class="v6tools"><input type="search" placeholder="Find a page" aria-label="Find a page">'+btn('v6hub',account?'Account':'Sign in')+'</div><div id="v6short"></div>')
 const search=menu.querySelector('input')
 search.oninput=()=>{
  const term=search.value.trim().toLowerCase()
  for(const a of nav.children)a.hidden=!a.textContent.toLowerCase().includes(term)
  menu.classList.toggle('searching',!!term)
  $('#v6short').textContent=term&&![...nav.children].some(a=>!a.hidden)?'No pages found.':''
 }
 $('#v6hub').onclick=async ev=>{
  if(!token())return signIn()
  const b=ev.target;b.disabled=true
  try{hub=await api('/access/hub');if(menu.open)profile()}
  catch(err){
   if(!menu.open)return
   draw('Account unavailable','<p>'+e(err.message)+'</p>'+btn('v6exit','Sign out on this device','danger'))
   $('#v6exit').onclick=()=>window.MFAccount.leave()
  }finally{b.disabled=false}
 }
 menu.addEventListener('close',()=>{search.value='';search.oninput()})
 menu.addEventListener('toggle',()=>{
  if(!menu.open||!hub)return
  const choice=goals.find(r=>r[0]===localStorage.getItem(goalKey()))
  if(choice)$('#v6short').innerHTML=link(choice[1],choice[2])
 })
 function active(){
  const path=location.pathname.replace(/\/$/,'')||'/'
  let found=false
  for(const a of document.querySelectorAll('.mf-bottom a')){
   const dest=a.pathname.replace(/\/$/,'')||'/'
   const on=dest===path||(dest!=='/'&&path.startsWith(dest+'/'))
   found||=on;a.classList.toggle('selected',on)
   if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
  }
  $('.mf-bottom button')?.classList.toggle('selected',!found)
 }
 async function refresh(){
  if(document.hidden||!account||token()!==account)return
  const r=await Promise.allSettled([api('/notifications'),api('/district/pending')])
  if(token()!==account)return
  const unread=r[0].value?.items?.filter(i=>!i.readAt).length||0,requests=r[1].value?.total||0
  for(const [sel,n] of [['.mf-bottom button',unread+requests],['.mf-menu a[href="/alerts"]',unread],['.mf-menu a[href="/district/#projects"]',requests]]){
   const el=$(sel)
   if(!el)continue
   if(n)el.dataset.count=n>99?'99+':String(n)
   else delete el.dataset.count
  }
 }
 const adjust=()=>document.body.classList.toggle('v6typing',!!window.visualViewport&&visualViewport.height<innerHeight*.76&&document.activeElement?.matches('textarea,input,[contenteditable]'))
 window.visualViewport?.addEventListener('resize',adjust)
 if(account){getHub().catch(()=>{});refresh();setInterval(refresh,120000)}
 else if(incoming&&!sessionStorage.getItem('maxi.guest.signin'))signIn()
 let last=''
 setInterval(()=>{
  if(document.hidden)return
  if(token()!==account){location.reload();return}
  if(last!==location.pathname&&$('.mf-bottom')){last=location.pathname;active()}
 },600)
 active()
})()
