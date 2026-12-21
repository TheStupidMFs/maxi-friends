(()=>{
 const {api,token,esc:e}=window.MF
 const $=s=>document.querySelector(s)
 const menu=$('.mf-menu'),panel=document.createElement('dialog')
 panel.className='mf-pane6';panel.setAttribute('aria-label','MAXI Friends account')
 document.body.append(panel)
 const link=(url,name,hint='')=>'<a class="v6link" href="'+e(url)+'"><span>'+e(name)+(hint?'<small>'+e(hint)+'</small>':'')+'</span><b aria-hidden="true"><i class="mi mi-next" aria-hidden="true"></i></b></a>'
 const btn=(id,name,cls='')=>'<button type="button" class="'+cls+'" id="'+id+'">'+e(name)+'</button>'
 let revision=0,account=token(),hub
 function draw(name,content){
  revision++
  if(menu.open)menu.close()
  panel.innerHTML='<header><img width="78" src="/assets/maxi-wordmark.svg" alt="MAXI"><button type="button" aria-label="Close" id="v6x">×</button></header><h2>'+e(name)+'</h2>'+content+'<output role="status"></output>'
  $('#v6x').onclick=()=>panel.close()
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
  panel.classList.toggle('two-access',!!$('#v6wallet'))
  panel.classList.remove('two-setup')
  panel.classList.toggle('two-settings',!!$('#v6out'))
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
 let pendingMail
 function email(edit=false){
  if(!edit&&pendingMail&&pendingMail.until>Date.now())return checkMail(pendingMail)
  draw('Sign in by email','<p>We’ll send a one-time code. Your first sign-in creates a private profile. If you already use a wallet, continue with it to keep your membership.</p><form><label>Email<input type="email" name="email" autocomplete="email" autocapitalize="none" spellcheck="false" required maxlength="254"></label><button>Send code</button></form>'+btn('v6back','Other sign-in options','soft'))
  $('#v6back').onclick=()=>signIn()
  const f=panel.querySelector('form')
  if(pendingMail)f.elements.email.value=pendingMail.address
  f.onsubmit=ev=>{
   ev.preventDefault()
   const address=f.elements.email.value.trim().toLowerCase()
   if(pendingMail?.address===address&&pendingMail.until>Date.now())return checkMail(pendingMail)
   sendCode(f.querySelector('button'),address)
  }
 }
 function sendCode(button,address){
  action(button,async()=>{
   const {ticket}=await api('/access/code',{email:address})
   if(!ticket)throw Error('Please try again.')
   pendingMail={address,ticket,until:Date.now()+600000}
   if(button.isConnected&&panel.open)checkMail(pendingMail)
  })
 }
 function checkMail(mail){
  draw('Check your email','<p>Enter the latest 8-digit code sent to <strong>'+e(mail.address)+'</strong>. It expires in 10 minutes.</p><form><label>Sign-in code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" required placeholder="8 digits"></label><button>Continue</button></form><p>Check spam if it hasn’t arrived. Never share your code.</p>'+btn('v6again','Send a new code','soft')+btn('changeMail','Change email','soft'))
  const again=$('#v6again'),f=panel.querySelector('form'),input=f.elements.code
  function countdown(){
   if(!again.isConnected||!panel.open)return
   const seconds=Math.ceil((mail.until-540000-Date.now())/1000)
   again.disabled=seconds>0
   again.textContent=seconds>0?'Resend in '+seconds+'s':'Send a new code'
   if(seconds>0)setTimeout(countdown,1000)
  }
  countdown()
  input.oninput=()=>{input.value=input.value.replace(/[^0-9]/g,'').slice(0,8)}
  again.onclick=()=>{if(!f.querySelector('button').disabled)sendCode(again,mail.address)}
  $('#changeMail').onclick=()=>email(true)
  f.onsubmit=event=>{
   event.preventDefault()
   if(again.disabled&&Date.now()>=mail.until-540000)return
   action(f.querySelector('button'),async()=>{
    const result=await api('/access/verify',{email:mail.address,ticket:mail.ticket,code:input.value})
    if(f.isConnected&&panel.open)enter(result)
   })
  }
 }
 function signIn(){
  if(!sessionStorage.getItem('maxi.auth.return'))sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+location.hash)
  draw('Welcome to MAXI','<p>Already a member? Use your usual sign-in to keep your profile and benefits.</p><p class="hint">By signing in you confirm you’re 18+ and agree to the <a href="/terms/">Terms</a>. See our <a href="/privacy/">Privacy Policy</a> or <a href="/support/">get help</a>.</p>'+btn('v6wallet','Continue with wallet')+'<div id="otherMethods"></div><p class="hint">A different sign-in may create a second profile. Never share a seed phrase or a sign-in code.</p>'+btn('v6browse','Keep browsing','soft'))
  $('#v6wallet').onclick=()=>{sessionStorage.setItem('maxi.guest.signin','1');location.assign('/')}
  $('#v6browse').onclick=()=>{sessionStorage.removeItem('maxi.auth.return');panel.close()}
  const host=$('#otherMethods')
  api('/access/methods').then(d=>{
   if(!host.isConnected||!panel.open)return
   if(d.email){host.innerHTML=btn('v6email','Continue with email','soft');$('#v6email').onclick=()=>email()}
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
 const goals=[['Ideas','/boiler/','Visit the Boiler Room'],['Markets','/markets/','Explore markets'],['Watchlist','/markets/?watchlist=1','Build a watchlist'],['Work','/district/','Find people and projects'],['Live','/live/','Watch or host a stream']]
 const goalKey=()=> 'mf.start.'+hub.me.code
 function welcome(){
  const roles=['Builder','Creator','Professional','Market watcher','Explore']
  draw('Make the Floor yours','<p>Choose what to see first. Only you can see these preferences.</p><form><label>I’m here as a<select name="role">'+roles.map(x=>'<option>'+x+'</option>').join('')+'</select></label><label>Boiler Room interests<select name="topic">'+['All','Art','Crypto','Tech','Business','Media','Other'].map(x=>'<option>'+x+'</option>').join('')+'</select></label><button>Save preferences</button></form>'+btn('v6later','Skip for now','soft'))
  const f=panel.querySelector('form')
  const key=goalKey()
  let touched=false
  f.oninput=()=>touched=true
  api('/ideas/focus').then(d=>{
   if(d.focus&&f.isConnected&&!touched){f.elements.role.value=d.focus.role;f.elements.topic.value=d.focus.topic}
  }).catch(()=>{})
  f.onsubmit=ev=>{
   ev.preventDefault()
   action(f.querySelector('button'),async()=>{
    const focus=Object.fromEntries(new FormData(f))
    await api('/ideas/focus',focus)
    localStorage.setItem(key,({'Creator':'Live','Builder':'Ideas','Professional':'Work','Market watcher':'Watchlist'})[focus.role]||'Floor')
    if(f.isConnected)panel.close()
    document.dispatchEvent(new Event('maxi:focus'))
   })
  }
  $('#v6later').onclick=()=>{if(!localStorage.getItem(key))localStorage.setItem(key,'Floor');panel.close()}
 }
 document.addEventListener('maxi:preferences',()=>{if(hub)welcome();else if(account)getHub().then(()=>{if(hub&&!panel.open)welcome()}).catch(()=>location.assign('/profile'));else signIn()})
 // Email and Google accounts start with a generated six-digit member name.
 const placeholder=name=>/^Member [0-9]{6}$/.test(name)
 const setupKey=()=> 'mf.setup.v1.'+hub.me.code
 async function setupProfile(automatic=false){
  const version=revision
  const {profile:p}=await api('/auth/me')
  if(token()!==account||version!==revision)return
  if(automatic&&(panel.open||menu.open||p.displayName!=='Member '+p.employeeNumber))return
  const onboarding=automatic||(!hub.wallet&&placeholder(p.displayName))
  if(automatic)document.querySelector('.opening-shift[open]')?.close()
  draw(onboarding?'Make it yours':'Edit profile',`
   <div style="color:#143fce;font-weight:750">${onboarding?'1 of 2 · Your profile':'Your profile'}</div>
   <form>
    <label>Display name<input name="display" required maxlength="24" autocomplete="nickname" placeholder="What should we call you?"></label>
    <label>Username<input name="handle" ${onboarding||p.username?"required":""} pattern="@?[a-zA-Z0-9_]{3,20}" maxlength="21" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="@yourname"></label>
    <small>Use 3–20 letters, numbers or underscores.</small>
    <label><input type="checkbox" name="visible"> Make my profile public</label>
    <small>Leave this off to keep your profile private. This also controls your published résumé and spaces.</small>
    <button>${onboarding?'Save &amp; see membership options':'Save changes'}</button>
   </form>`+btn('v6skip','Finish later','soft'))
  const form=panel.querySelector('form'),fields=form.elements
  fields.display.value=onboarding?'':p.displayName
  fields.handle.value=p.username||''
  fields.visible.checked=!!hub.me.visible
  if(onboarding&&document.querySelector('link[href="/v2/theme.css"]')){
   panel.classList.add('two-setup')
   const preview=document.createElement('aside')
   preview.className='two-preview'
   preview.innerHTML='<small>Profile preview</small><strong></strong><span></span>'
   const update=()=>{
    preview.querySelector('strong').textContent=fields.display.value.trim()||'Your name'
    preview.querySelector('span').textContent='@'+(fields.handle.value.replace(/^@/,'')||'username')
   }
   form.after(preview)
   form.addEventListener('input',update)
   update()
  }
  const skip=()=>{sessionStorage.setItem(setupKey(),'later');panel.close()}
  $('#v6skip').onclick=$('#v6x').onclick=skip
  const step=revision
  panel.addEventListener('close',()=>{
   if(revision===step)sessionStorage.setItem(setupKey(),'later')
  },{once:true})
  form.onsubmit=event=>{
   event.preventDefault()
   const save=form.querySelector('button')
   if(save.disabled||account!==token())return
   const name=fields.display.value.trim(),username=fields.handle.value.trim().replace(/^@/,'').toLowerCase()
   if(!name||name==='Member '+p.employeeNumber)return note('Enter a display name.')
   const visible=fields.visible.checked
   action(save,async()=>{
    const current=()=>token()===account&&panel.open&&revision===step
    if(username!==(p.username||'')){
     const {headline,skills,availability,rateLabel,portfolioUrl,lookingFor}=p
     try{await api('/profile/discovery',{username,headline,skills,availability,rateLabel,portfolioUrl,lookingFor})}
     catch(err){if(/already taken/i.test(err.message))throw Error('That username is taken. Try another.');throw err}
     if(!current())return
     p.username=username
    }
    try{await api('/access/profile',{name,public:visible})}
    catch{throw Error('Retry to save your display name and privacy settings.')}
    if(!current())return
    hub.me.name=name;hub.me.visible=visible
    sessionStorage.removeItem(setupKey())
    if(!onboarding)return location.reload()
    draw('Welcome, @'+username,`
     <div style="color:#143fce;font-weight:750">2 of 2 · Membership</div>
     <p>Post on the Floor with your verified email or Google account. Upgrade to MAXI+ or verify a Stupid MF NFT to start earning MAXI Bucks.</p>`+
     link('/membership/#plus','MAXI+ · $4.99/month','See availability and the $49.99 yearly plan. Earn 50 MAXI Bucks per daily clock-in.')+
     link('/membership/#holder-options','Stupid MFs NFT','See holder benefits and how to sign in with your wallet.')+
     btn('v6free','Continue free')+
     link('/profile','Add a photo and bio'))
    let following=false
    for(const a of panel.querySelectorAll('a'))a.onclick=()=>{
     following=true
     if(a.pathname===location.pathname){location.hash=a.hash;location.reload()}
    }
    panel.addEventListener('close',()=>{if(!following)location.reload()},{once:true})
    $('#v6free').onclick=()=>panel.close()
   })
  }
 }
 async function getHub(initial=false){
  const result=await api('/access/hub')
  if(token()!==account)return
  hub=result
  if(hub.moderator&&menu?.querySelector('nav a[href="/wallet"]')&&menu.querySelector('nav a[href="/career"]')&&!menu.querySelector('nav a[href="/manager"]')){
   const entry=menu.querySelector('nav a[href="/wallet"]').cloneNode(true)
   entry.href='/manager'
   entry.lastChild.textContent='Manager Tools'
   entry.querySelector('path').setAttribute('d','M12 2l9 4v5q0 7-9 11Q3 18 3 11V6zM8 11l3 3 5-5')
   menu.querySelector('nav a[href="/career"]').after(entry)
  }
  if(localStorage.getItem(goalKey())==="Play")localStorage.setItem(goalKey(),"Markets")
  if(initial&&!hub.wallet&&placeholder(hub.me.name)&&!sessionStorage.getItem(setupKey())&&!panel.open&&!menu.open){
   await setupProfile(true)
  }
  if(panel.open&&sessionStorage.getItem('mf.invite')){
   panel.addEventListener('close',()=>getHub().catch(()=>{}),{once:true})
   return
  }
  const invite=sessionStorage.getItem('mf.invite')
  if(invite&&(invite===hub.me.code||!hub.eligible))sessionStorage.removeItem('mf.invite')
  if(invite&&invite!==hub.me.code&&hub.eligible&&!panel.open){
   draw('You have an invite','<p>Accept to count this introduction. The inviter sees a total only. There are no financial rewards.</p>'+btn('v6yes','Accept invite')+btn('v6no','Skip','soft'))
   $('#v6yes').onclick=ev=>action(ev.target,async()=>{hub=await api('/access/hub',{code:invite});sessionStorage.removeItem('mf.invite');welcome()})
   $('#v6no').onclick=()=>{sessionStorage.removeItem('mf.invite');welcome()}
  } // The Floor opens with clock-in. Preferences remain available from the sliders.
 }
 document.addEventListener('maxi:account',async()=>{
  if(!account||account!==token())return signIn()
  try{
   await getHub()
   if(account===token()&&hub&&!panel.open)profile()
  }catch(err){draw('Account unavailable','<p>'+e(err.message)+'</p>')}
 })
 function profile(){
  draw('Settings','<h3>Profile &amp; privacy</h3>'+btn('v6edit','Edit name, username and privacy','soft')+link('/profile','My profile','Photo, bio and profile layout')+'<h3>Membership &amp; rewards</h3>'+link('/membership/','My Membership','MAXI+ monthly, yearly and NFT options')+link('/shift/#bank','MAXI ID','Attendance, rewards and finishes')+'<h3>Preferences</h3>'+link('/alerts','Alerts & preferences')+btn('v6goal','Personalize my Floor','soft')+btn('v6copy','Invite a friend · '+hub.count+' accepted','soft')+(hub.moderator?btn('v6cases','Past reports','soft')+link('/boiler/?reports=1','Boiler Room reports')+link('/manager','Manager panel'):'')+'<h3>Account access</h3>'+link('/support/#safety','Safety & support')+btn('v6out','Sign out','danger'))
  const status=document.createElement('p')
  status.className='two-identity'
  status.textContent=hub.me.name+' · '+(hub.me.visible?'Public profile':'Private profile')
  panel.querySelector('h2').after(status)
  status.insertAdjacentHTML('afterend',link('/wallet','Wallet & access')+link('/membership/#signins','Sign-in methods and billing'))
  $('#v6edit').onclick=ev=>action(ev.target,()=>setupProfile())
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
  draw('Past reports',link('/manager','View other moderation tools')+'<p>Review previously submitted reports.</p>'+d.items.map(r=>'<details><summary>'+e(r.name)+' · '+e(r.decision||'Open')+'</summary><p>'+e(r.room)+' · '+e(new Date(r.created).toLocaleString())+'</p><p>'+e(r.reason)+'</p><form data-case="'+r.id+'"><select aria-label="Decision"><option value="dismiss">Dismiss</option><option value="timeout">24-hour timeout</option><option value="restore">Restore</option></select><input required maxlength="300" placeholder="Reason for decision"><button>Record decision</button></form></details>').join('')+'<h3>Recent decisions</h3>'+d.audit.map(r=>'<p>#'+r.report+' · '+e(r.decision)+' by '+r.moderator+' · '+e(r.reason)+'</p>').join(''))
  for(const f of panel.querySelectorAll('form'))f.onsubmit=ev=>{ev.preventDefault();action(f.querySelector('button'),async()=>review(await api('/access/cases',{report:Number(f.dataset.case),decision:f.querySelector('select').value,reason:f.querySelector('input').value})))}
 }
 const nav=menu.querySelector('nav')
 nav.insertAdjacentHTML('beforebegin','<div class="v6tools"><input type="search" placeholder="Find a page" aria-label="Find a page">'+btn('v6hub',account?'Settings':'Sign in')+'</div><div id="v6short"></div>')
 const search=menu.querySelector('input')
 const sheet=document.createElement('link')
 sheet.rel='stylesheet'
 sheet.href='/member-tools.css?v=4'
 document.head.append(sheet)
 const links=new Map([...nav.querySelectorAll('a')].map(a=>[a.getAttribute('href'),a]))
 const shortcuts=[
  ['/desk/','Desk','Holdings & alerts','portfolio price assets dashboards creator stats referrals'],
  ['/seasons/#markets','Analytics','Calls & wallets','convictions sentiment intelligence wallet feed briefing'],
  ['/seasons/#store','Profile store','Badges & styles','customize designs nameplate background prism'],
  ['/membership/','Membership','Plans & billing','cancel subscription upgrade apple pay manage benefits']
 ]
 const groups=[
  ['Account & rewards',['/wallet','/career','/shift/#bank','/shift/','/shift/#bot','/community/#wrapped','/seasons/']],
  ['Markets & tracking',['/markets/','/markets/?watchlist=1','/community/#calls','/community/#alerts','/community/']],
  ['Community',['/district/','/district/?panel=handshakes','/community/#circles','/holder-chat','/seasons/#audio']],
  ['Work & creators',['/creator-studio/','/calendar','/district/#projects','/seasons/#tasks','/work','/teams','/quick-find','/boardroom/','/boiler/']],
  ['Help & more',['/support/','/coffee/','/terms/','/privacy/','https://x.com/maxifriendscom']]
 ]
 function extra(path,title,icon){
  const a=links.get(icon).cloneNode(true)
  a.href=path
  a.replaceChildren(a.querySelector('svg'),title)
  links.set(path,a)
 }
 extra('/seasons/#markets','Analytics','/markets/')
 extra('/seasons/#store','Profile store','/profile')
 extra('/shift/#bank','MAXI Bucks history','/wallet')
 const quick=document.createElement('div'),plus=document.createElement('div')
 quick.className='mt-quick'
 plus.className='mt-plus'
 plus.innerHTML='<strong>MAXI<span>+</span></strong>'
 nav.prepend(quick,plus)
 const merch=links.get('/merch/')
 if(merch){merch.classList.add('mt-merch');merch.dataset.keywords='marketplace shop store clothing sell shirts design drops printify';merch.insertAdjacentHTML('beforeend','<small>Shop & design</small>');plus.after(merch)}
 for(const path of ['/profile','/inbox','/alerts'])quick.append(links.get(path))
 for(const [path,label,hint,keywords] of shortcuts){
  const a=links.get(path)
  a.dataset.keywords='maxi+ '+keywords
  a.insertAdjacentHTML('beforeend','<small>'+hint+'</small>')
  plus.append(a)
 }
 for(const [name,paths] of groups){
  const group=document.createElement('details')
  group.innerHTML='<summary>'+e(name)+'</summary>'
  group.firstChild.prepend(links.get(paths[0]).querySelector('svg').cloneNode(true))
  for(const path of paths)if(links.has(path))group.append(links.get(path))
  if(name==='Community'&&menu.querySelector('.gs-menu'))group.append(menu.querySelector('.gs-menu'))
  nav.append(group)
 }
 menu.classList.add('mf-grouped')
 const result=$('#v6short')
 if(document.querySelector('link[href="/v2/theme.css"]')){
 menu.querySelector('h2').textContent=account?'Dashboard':'Menu'
 const greeting=document.createElement('div')
 greeting.className='two-greeting'
 greeting.hidden=true
 menu.querySelector('.v6tools').before(greeting)
 const rewards=document.createElement('a')
 rewards.className='two-balance'
 rewards.href='/membership/'
 rewards.hidden=true
 greeting.after(rewards)
 let visit=0
 new MutationObserver(async()=>{
  const turn=++visit
  rewards.hidden=true
  if(!menu.open)return
  greeting.hidden=!hub?.me||!token()||token()!==account
  greeting.textContent=greeting.hidden?'':'Hey, '+hub.me.name
  if(greeting.hidden)return
  try{
   const state=await api('/shift/state')
   if(turn!==visit||!menu.open||token()!==account||!Number.isFinite(state.balance))return
   rewards.textContent=state.balance.toLocaleString('en-US')+' MAXI Bucks · View membership'
   rewards.hidden=false
  }catch{} // The rest of the menu works without a rewards response.
 }).observe(menu,{attributes:true,attributeFilter:['open']})
 }
 result.setAttribute('role','status')
 search.placeholder='Find a tool or page'
 const terms={'/alerts':'notifications messages mentions settings','/wallet':'wallet access nft holder','/profile':'account bio profile settings','/inbox':'chat direct messages dm','/membership/':'subscription billing cancel upgrade payments','/district/':'network people talent jobs hiring','/markets/':'charts tokens prices crypto'}
 for(const [path,words] of Object.entries(terms)){
  const link=links.get(path)
  if(link)link.dataset.keywords=[link.dataset.keywords,words].join(' ')
 }
 search.oninput=()=>{
  const term=search.value.trim().toLowerCase()
  let found=0
  for(const a of nav.querySelectorAll('a,button')){
   const words=[a.textContent,a.dataset.keywords,a.closest('details')?.querySelector('summary').textContent].join(' ').toLowerCase()
   a.hidden=!term.split(/\s+/).every(w=>words.includes(w))
   if(!a.hidden)found++
  }
  for(const g of nav.querySelectorAll(':scope > div,details,.gs-menu')){
   g.hidden=!g.querySelector('a:not([hidden]),button:not([hidden])')
   if(g.tagName==='DETAILS'){
    if(term){g.dataset.wasOpen??=String(g.open);g.open=!g.hidden}
    else if(g.dataset.wasOpen){g.open=g.dataset.wasOpen==='true';delete g.dataset.wasOpen}
   }
  }
  result.textContent=found?'':'No matches. Try billing, badges or alerts.'
  menu.scrollTop=0
 }
 menu.addEventListener('close',()=>{for(const g of nav.querySelectorAll('details')){delete g.dataset.wasOpen;g.open=false}})
 const host=$('main:is(#desk,#membership,#cm)')
 if(host&&/^\/(desk|membership|seasons)\/?$/.test(location.pathname)){
  const rail=document.createElement('nav')
  rail.className='mt-rail'
  rail.setAttribute('aria-label','MAXI+ shortcuts')
  for(const [path,label] of shortcuts){
   const a=document.createElement('a')
   a.href=path
   a.append(links.get(path).querySelector('svg').cloneNode(true),label)
   rail.append(a)
  }
  host.prepend(rail)
  function mark(){
   const current=[...rail.children].find(a=>a.pathname.replace(/\/$/,'')===location.pathname.replace(/\/$/,'')&&(!a.hash||a.hash===location.hash.split('?')[0]))
   rail.hidden=!current
   for(const a of rail.children)a.setAttribute('aria-current',a===current?'page':'false')
   const sections=host.querySelector('#sections')
   if(sections){
    if(!sections.parentElement.matches('.mt-sections')){
     const fold=document.createElement('details')
     fold.className='mt-sections'
     fold.innerHTML='<summary>All Seasons tools</summary>'
     sections.before(fold)
     fold.append(sections)
    }
    sections.parentElement.open=!current
   }
  }
  mark()
  window.addEventListener('hashchange',mark)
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
 function active(){
  const path=location.pathname.replace(/\/$/,'')||'/'
  let found=false
  for(const a of document.querySelectorAll('.mf-bottom a')){
   const dest=a.pathname.replace(/\/$/,'')||'/'
   const on=dest==='/'&&path==='/boiler'||dest==='/district'&&['/work','/teams','/quick-find','/boardroom'].includes(path)||dest==='/live'&&path==='/creator-studio'||dest===path||(dest!=='/'&&path.startsWith(dest+'/'))
   found||=on;a.classList.toggle('selected',on)
   if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
  }
  $('.mf-bottom button')?.classList.toggle('selected',!found)
 }
 let lastPending=0,pendingTotal=0
 async function refresh(){
  if(document.hidden||!account||token()!==account)return
  const r=await Promise.allSettled([api('/notifications'),Date.now()-lastPending>120000?api('/district/pending'):null])
  if(token()!==account)return
  if(r[1].value){lastPending=Date.now();pendingTotal=r[1].value.total||0}
  if(!r[0].value)return
  window.dispatchEvent(new CustomEvent('mf:alert-snapshot',{detail:r[0].value}))
  const unread=r[0].value?.items?.filter(i=>!i.readAt&&!i.read).length||0,requests=pendingTotal
  for(const [sel,n] of [['.mf-bottom button,.two-menu',unread+requests],['.mf-menu a[href="/manager"]',r[0].value.supportUnread],['.mf-menu a[href="/alerts"]',unread],['.mf-menu a[href="/district/#projects"]',requests]]){
   const el=$(sel)
   if(!el)continue
   if(n)el.dataset.count=n>99?'99+':String(n)
   else delete el.dataset.count
  }
 }
 const adjust=()=>document.body.classList.toggle('v6typing',!!window.visualViewport&&visualViewport.height<innerHeight*.76&&document.activeElement?.matches('textarea,input,[contenteditable]'))
 window.visualViewport?.addEventListener('resize',adjust)
 window.addEventListener('mf:alerts-read',refresh)
 if(account){getHub(true).catch(()=>{}).finally(refresh);setInterval(refresh,15000);document.addEventListener('visibilitychange',refresh)}
 else if(incoming&&!sessionStorage.getItem('maxi.guest.signin'))signIn()
 let last=''
 setInterval(()=>{
  if(document.hidden)return
  if(token()!==account){location.reload();return}
  if(last!==location.pathname&&$('.mf-bottom')){last=location.pathname;active()}
 },600)
 active()
})()
