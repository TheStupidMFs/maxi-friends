'use strict'
export function mountOffers(root,hub){
const $=s=>root.querySelector(s), dialog=$('dialog')
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const names={product:hub?'Guides':'Products',service:'Services',session:'Sessions',swap:'Swaps'}
const label={product:'Digital guide',service:'Service',session:'Session',swap:'Skill swap'}
const status={requested:'Requested',active:'In progress',complete:'Complete',checkout:'Awaiting payment',cancelled:'Cancelled',review:'Under review',expired:'Expired'}
const money=n=>'$'+(n/100).toFixed(2)
const price=o=>o.kind==='swap'?'Trade skills':o.cents?money(o.cents):'Free'
const btn=(action,text,id='',cls='')=>`<button type="button" class="${cls}" data-do="${action}" data-id="${safe(id)}">${safe(text)}</button>`
const actions=(...a)=>'<div class="actions">'+a.join('')+'</div>'
const local='mf.shop.session', wallet='maxi.employee.session.v1'
const params=new URLSearchParams(location.search)
let data,filter='all',desk=params.has('orders')||params.has('setup'),busy=false
const starter={id:'brief',creator:'Maxi Friends',title:'Creative project brief',kind:'product',status:'public',summary:'A one-page template to agree on the deliverables, budget and deadline before you hire.',cents:0}
const brief=`PROJECT BRIEF

Project and contact
What are we making? Who approves it?

Goal
What should someone do after seeing the work?

Audience and references
List two examples. Explain what you like about each.

Deliverables
Quantity, dimensions, formats, source files and where the work will appear.

Timeline
First draft, feedback date, final delivery and time zone.

Budget
Total price, included revisions, extra costs and payment terms.

Rights
Who owns the final work? Can the creator share it in their portfolio?

Ready to start
Confirm both parties have the files and have agreed to these details.`
const resources={
 brief:[starter,brief],
 stream:[{...starter,id:'stream',title:'First stream checklist',summary:'Run a private OBS test and catch audio, scene and privacy issues before you go live.'},
`FIRST STREAM CHECKLIST

15 minutes before
- Close private tabs and turn on Do Not Disturb.
- Capture a single window instead of your whole display.
- Set up Starting Soon, Live and Be Right Back scenes. Add a mute shortcut.
- Keep your stream key out of every scene.

5 minutes before
- In OBS, record a local 30-second clip. Talk over music or gameplay and switch scenes.
- Stop recording. Listen with headphones. Is your voice clear above the other audio? If you hear an echo, check for duplicate mic sources.
- Watch the clip on a phone. Can you read the titles?

At launch
- Confirm the channel and stream title. Select Starting Soon, start streaming and check the live page on a muted second device.
- Switch to Live, unmute and tell viewers what you’re doing.

After
- Stop the stream, confirm the channel is offline and note the timestamps of your best moments.`],
 clips:[{...starter,id:'clips',title:'Short-form clip planner',summary:'Turn one stream highlight into a short video with a hook, a payoff and a clean cut.'},
`SHORT-FORM CLIP PLANNER

Source and timecode:
Who owns the footage and music?
Where can you publish it?

Build a 20-second cut
00–02  Hook. Start just before the moment everything changes. What question will the viewer have?
02–06  Context. Add one line that explains the stakes.
06–16  Action. Cut dead air and keep the reaction in sync.
16–20  Payoff. Let the result land. End before the next topic.

Example
Hook: “We had one try left.”
Context: Show the countdown.
Action: Cut between the play and the creator’s reaction.
Payoff: Hold the final score for a beat.

Export check
- Crop vertically for mobile and keep the subject in frame.
- Proofread captions. Keep them clear of app controls.
- Watch once muted and once with sound.
- Credit the creator and link the original with permission.`]
}
const marks={
 brief:'<path d="M35 20H96L116 40V120H35Z" fill="white"/><path d="M96 20V41H116M50 58H96M50 73H89M50 88H72"/><path d="M80 110L85 88L126 47L143 64L102 105Z" fill="#ff5941"/><path d="M85 88L102 105M117 56L134 73"/>',
 stream:'<rect x="12" y="25" width="126" height="90" rx="18" fill="#232131"/><path d="M62 48L100 70L62 93Z" fill="white"/><circle cx="130" cy="30" r="17" fill="#ff493a" stroke="white"/>',
 clips:'<rect x="21" y="47" width="116" height="75" rx="8" fill="#fff9ed"/><path d="M21 48L16 25L129 4L134 27Z" fill="#ffdc36"/><path d="M22 68H136M41 43L52 19M75 37L86 13M106 31L117 9M43 87H111M43 103H74"/>',
 service:'<path d="M76 9L93 50L139 69L93 87L76 132L58 87L12 69L58 50Z" fill="#ffdf34"/>',
 swap:'<path d="M15 54H139L100 16V34H15ZM139 86H15L54 124V106H139Z" fill="white"/>'
}
function cover(i){
 const key=Object.hasOwn(resources,i.id)?i.id:({product:'brief',session:'stream',swap:'swap',service:'service'})[i.kind]
 return `<div class="cover ${key}" aria-hidden="true"><svg viewBox="0 0 154 140" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">${marks[key]}</svg><b>${price(i)}</b></div>`
}
async function api(route,body){
 const auth=sessionStorage.getItem(local)?'Shop '+sessionStorage.getItem(local):localStorage.getItem(wallet)?'Bearer '+localStorage.getItem(wallet):''
 const r=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/shop/'+route,{method:body?'POST':'GET',headers:{...(auth?{Authorization:auth}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(20000)})
 const res=await r.json()
 if(!r.ok){
   if(r.status===401&&auth.startsWith('Shop '))sessionStorage.removeItem(local)
   if(r.status===401&&auth.startsWith('Bearer ')&&auth.slice(7)===localStorage.getItem(wallet))localStorage.removeItem(wallet)
   throw Error(res.error||'Refresh and try again.')
 }
 return res
}
function show(title,html){
 $('#detail').innerHTML='<h2 id="title">'+safe(title)+'</h2>'+html+'<div id="error" role="alert"></div>'
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function tell(message){$('#notice').textContent=message}
function error(e){
 const message=e.message==='Failed to fetch'?'Connection lost. Check My orders before trying again.':e.message
 if(dialog.open)$('#error').textContent=message
 else {tell(message);$('#notice').scrollIntoView({block:'nearest'})}
}
function login(){
 show('Sign in to continue',actions(btn('wallet','Use my wallet','','primary'),data?.login?btn('email','Email or Google'):'')+(data?.login?'<p class="muted">Email and Google use a separate marketplace account. Always use the same method to find your orders.</p>':''))
}
async function authStart(){
 const verifier=crypto.randomUUID()+crypto.randomUUID(),state=crypto.randomUUID()
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
 const challenge=btoa(String.fromCharCode(...hash)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
 sessionStorage.setItem('shop.auth',JSON.stringify({state,verifier}))
 const p=new URLSearchParams({client_id:data.login.client,response_type:'code',redirect_uri:location.origin+'/shop/',scope:'openid email',state,code_challenge:challenge,code_challenge_method:'S256',prompt:'login'})
 location.assign('https://'+data.login.domain+'/authorize?'+p)
}
async function load(msg=''){
 const key=params.get('item')||''
 data=await api('browse?item='+encodeURIComponent(key))
 data.items.push(...Object.values(resources).map(([item])=>item))
 $('#account').textContent=data.signed?(sessionStorage.getItem(local)?'Sign out':'My shop'):'Sign in'
 $('#account').dataset.do=data.signed?(sessionStorage.getItem(local)?'logout':'desk'):'login'
 tell(msg||(data.cards==='test'?'Test checkout only. No real payments.':''))
 render()
}
function card(i){
 return `<article class="listing">${cover(i)}<small>${label[i.kind]}${i.duration?' · '+i.duration+' min':''}${i.status==='draft'?' · PRIVATE DRAFT':''}</small><h3>${safe(i.title)}</h3><p>${safe(i.summary)}</p>
 <div class="creator${Object.hasOwn(resources,i.id)?" brand":""}">${i.profile?'<a href="/people/'+Number(i.profile)+'">'+safe(i.creator)+'</a>':safe(i.creator)}${i.rating?' · '+i.rating+'/5':''}${btn('view',i.mine?'Manage':'View',i.id,'primary')}</div></article>`
}
function render(){
 if(!hub) $('.hero').hidden=desk
 $('#browse').hidden=desk
 $('#desk').hidden=!desk
 if(desk)return orders()
 $('#tabs').innerHTML=Object.entries({all:'All',...names}).map(([k,v])=>btn('filter',v,k,filter===k?'active':'')).join('')
 const search=$('#search').value.toLowerCase().trim()
 const items=data.items.filter(i=>i.status==='public'&&(filter==='all'||filter===i.kind)&&[i.title,i.creator,i.summary].join(' ').toLowerCase().includes(search))
 for(const tab of $('#tabs').children)tab.setAttribute('aria-pressed',String(tab.dataset.id===filter))
 const more=hub?.filterServices(filter,search)
 $('#items').innerHTML=items.map(card).join('')||(more?'':`<div class="empty"><h3>${search?'No matches':'Be the first to list here'}</h3><p>${safe(search?'Try another name or keyword.':({service:'Offer a thumbnail design or video edit.',swap:'Trade a logo for a beat or swap portfolio reviews.',session:'Help someone set up their first stream.'})[filter])}</p>${search?btn('reset','Clear search'):btn('sell','Create offer',filter,'primary')}</div>`)
}
function orders(){
 if(hub&&!data.signed){
   $('#desk').innerHTML='<p>Sign in to see your offers and conversations.</p>'+btn('login','Sign in','','primary')
   return
 }
 const mine=data.items.filter(i=>i.mine)
 if(data.network){
   const history=data.orders.map(o=>`<article><h3>${safe(o.title)}</h3>${btn('order',o.kind==='product'?'Open guide':'View details',o.id)}</article>`).join('')
   $('#desk').innerHTML='<div class="actions"><a class="button primary" href="/inbox">Open Inbox</a>'+btn('refresh','Refresh')+'</div><h2>My offers</h2><div class="grid">'+(mine.map(card).join('')||'<p>Your shared offers will appear here.</p>')+'</div>'+(history?'<h2>Guides &amp; history</h2><div class="grid">'+history+'</div>':'')
   return
 }
 const gross=data.orders.filter(o=>o.selling&&['complete','active'].includes(o.status)&&o.cents)
 const net=gross.reduce((v,o)=>v+o.cents-Math.round(o.cents/20),0)
 $('#desk').innerHTML=actions(hub?'':btn('back','Browse'),hub?'':btn('sell','＋ Start selling','','yellow'),btn('refresh','Refresh'),data.cards?btn('onboard',data.ready?'Check payouts':'Set up payouts'):'')+
 '<h2>My orders</h2><div class="grid">'+(data.orders.map(o=>`<article><small>${o.selling?'Selling':'Buying'} · ${status[o.status]}</small><h3>${safe(o.title)}</h3><div class="row"><b>${price(o)}</b>${btn('order','Open order',o.id,'primary')}</div></article>`).join('')||'<p>Orders and incoming requests will appear here.</p>')+'</div>'+
 '<h2>My earnings</h2><p>'+money(net)+' after the 5% marketplace fee, before processing fees. '+(data.cards?'See Stripe for settlement and bank payouts.':'Paid checkout is offline.')+'</p>'+
 '<h2>My listings</h2><div class="grid">'+(mine.map(card).join('')||'<p>You haven’t listed anything yet.</p>')+'</div>'
}
function read(title,content){
 show(title,'<pre>'+safe(content)+'</pre>'+btn('download','Download .txt','','primary'))
}
function form(action,id,fields,submit){
 return `<form data-action="${action}" data-id="${safe(id)}">${fields}<button class="primary">${safe(submit)}</button></form>`
}
const area=(name,title,max=600,min=5)=>`<label>${title}<textarea required minlength="${min}" maxlength="${max}" name="${name}"></textarea></label>`
function sell(kind){
 show(data.network?'Share an offer':'Start selling',form('publish','',`<label>What do you offer?<select name="kind" id="kind">${Object.entries(label).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label>
 <label>Title<input name="title" required minlength="4" maxlength="76" placeholder="What will someone get?"></label>
 ${area('summary','Public description',400,10)}
 <div id="extra"></div><label id="cash">${data.network?'Suggested rate in USD · 0 for free':'Price in USD · 0 for free'}<input type="number" min="0" max="500" step="1" required value="0" name="price"></label>
 <small id="terms"></small>`,'Publish'))
 $('#kind').value=names[kind]?kind:'product'
 $('#kind').onchange=()=>fields(true)
 $('[name=price]').oninput=()=>fields(false)
 fields(true)
}
function fields(refresh){
 const k=$('#kind').value
 $('#cash').hidden=k==='swap'||(data.network&&k==='product')
 if($('#cash').hidden)$('[name=price]').value=0
 const paid=Number($('[name=price]').value)>0
 if(refresh){
   $('#extra').innerHTML=k==='product'?area('content','Full guide or template · delivered as text',60000,10):k==='session'?'<label>Minutes<select name="duration"><option>15</option><option>30</option><option>60</option></select></label>':k==='swap'?'<p>Describe both what you offer and what you want in return.</p>':'<p>Include turnaround time and revisions in your description.</p>'
   if(k==='product'){
     let drafts=[]
     try{drafts=JSON.parse(localStorage.getItem('maxi.manuals.v1')||'[]')}catch{}
     if(data.network&&Array.isArray(drafts))drafts=drafts.filter(d=>d.kind==='FREE INSIGHT'&&!Number(d.price))
     if(Array.isArray(drafts)&&drafts.length){
      $('#extra').insertAdjacentHTML('afterbegin','<label>Import from Maxi Manuals<select id="draft"><option value="">New guide</option>'+drafts.map((d,i)=>'<option value="'+i+'">'+safe(d.title)+'</option>').join('')+'</select></label>')
      $('#draft').onchange=()=>{const d=drafts[$('#draft').value];if(d){for(const key of ['title','summary','content','price'])$('[name='+key+']').value=d[key]||'';fields(false)}}
     }
   }
 }
 if(data.network){
   $('#terms').textContent=k==='product'?'This guide will be free. Only share work you own.':'People can message you about scope and timing. Use a MAXI Bucks job to reserve a reward.'
   return
 }
 const draft=paid&&!data.ready
 $('#terms').textContent=draft?'Private draft until card payouts are enabled.':paid?'5% marketplace fee plus processing. Stripe pays you directly.':'Free to publish. Only share work you own.'
 $('form button.primary').textContent=draft?'Save private draft':'Publish'
}
function view(id){
 const i=data.items.find(x=>x.id===id)
 if(!i)throw Error('Listing unavailable.')
 if(Object.hasOwn(resources,id))return read(i.title,resources[id][1])
 const existing=data.orders.find(o=>!o.selling&&o.listing===id&&!['cancelled','expired'].includes(o.status)&&(i.kind==='product'||o.status!=='complete'))
 let content='<p>'+safe(i.summary)+'</p><p><b>'+price(i)+'</b> · '+safe(i.creator)+'</p>'
 if(data.network&&i.kind!=='product'){
   content+='<p>Discuss scope and timing in Inbox. For paid work, <a href="/district/#jobs">post a MAXI Bucks job</a> and choose the creator who applies.</p>'
   if(!i.mine){
    content+=actions(data.signed?btn('connect','Message creator',id,'primary'):btn('login','Sign in to message','','primary'),btn('share','Copy link',id),data.manager?btn('archive','Remove listing',id):'<a href="/support/#safety">Report</a>')
    return show(i.title,content)
   }
 }
 if(i.cents&&!data.network)content+='<p>Card payments go directly to the seller. No escrow. Contact support about disputes.</p>'
 if(i.mine)content+=actions(i.status==='draft'?(data.ready?btn('activate','Publish',id):data.network?'Private draft. Checkout is closed.':'Set up payouts before publishing.'):btn('share','Copy link',id),btn('archive','Remove listing',id))
 else if(existing)content+=btn('order','View order',existing.id,'primary')
 else if(!data.signed)content+=btn('login','Sign in to continue','','primary')
 else if(i.kind==='product')content+=btn('request',i.cents?'Continue to checkout':'Get free guide',id,'primary')
 else content+=form('request',id,(i.kind==='session'?'<label>Proposed start · your local time<input type="datetime-local" name="slot" required></label>':'')+area('note',i.kind==='swap'?'What will you trade? Include your delivery plan.':'What do you need? Include how to reach you.'),i.kind==='swap'?'Propose swap':'Send request')
 if(!i.mine)content+=actions(btn('share','Copy link',id),data.manager?btn('archive','Remove listing',id):'<a href="/support/">Report</a>')
 show(i.title,content)
}
function order(id){
 const o=data.orders.find(x=>x.id===id)
 if(!o)throw Error('Order unavailable.')
 const s=o.selling
 let content='<small>'+status[o.status]+' · '+price(o)+'</small><p>'+(o.slot?safe(new Date(o.slot).toLocaleString()):'')+'</p>'
 for(const [k,v] of [['Request',o.note],['Seller reply',o.reply],['Delivery',o.delivery]])if(v)content+='<b>'+k+'</b><p>'+safe(v)+'</p>'
 if(o.status==='requested')content+=(s?form('accept',id,area('reply','Confirm details and how to connect'),'Accept request'):'Waiting for the seller.')+actions(btn('cancel',s?'Decline':'Cancel request',id))
 if(o.status==='checkout')content+=data.network?'Checkout closed. Contact support for earlier transactions.':s?'Waiting for checkout.':btn('pay','Pay '+price(o),id,'primary')
 if(o.status==='active'){
   if(s&&!o.seller_done)content+=form('finish',id,area('delivery','Delivery or completion notes',3000,3),'Confirm delivery')
   else if(!s&&!o.buyer_done&&(o.seller_done||o.kind==='swap'))content+=btn('finish',o.kind==='swap'?'Confirm my part is done':'Confirm receipt',id,'primary')
   else content+='<p>Waiting for the other person to confirm.</p>'
 }
 if(o.status==='complete'){
   if(o.kind==='product'&&!s)content+=btn('read','Read guide',id,'primary')
   if(!o.score&&(!s||o.kind==='swap'))content+='<p>Rate this exchange</p>'+actions(...[1,2,3,4,5].map(n=>btn('rate',n+'/5',id+':'+n)))
 }
 show(o.title,content+'<p class="muted">Order '+safe(id)+' · <a href="/support/">Help</a></p>')
}
async function run(action,id='',b={}){
 if(busy)return
 busy=true
 try{
  if(action==='close')return dialog.close()
  if(action==='login')return login()
  if(action==='wallet'){
    sessionStorage.setItem('maxi.auth.return',location.pathname+location.search)
    sessionStorage.setItem('maxi.guest.signin','1')
    return location.assign('/')
  }
  if(action==='email')return await authStart()
  if(action==='logout'){await api('logout',{});sessionStorage.removeItem(local);desk=false;return await load()}
  if(action==='download'){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([$('pre').textContent],{type:'text/plain'}))
    a.download=$('#title').textContent.replace(/[^a-z0-9]+/gi,'-').slice(0,65)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return
  }
  if(!data)return await load()
  if(action==='filter'||action==='reset'){
    filter=id||'all';$('#search').value='';return render()
  }
  if(action==='view')return view(id)
  if(action==='share'){await navigator.clipboard.writeText(location.origin+'/shop/?item='+id);$('#error').textContent='Link copied';return}
  if(action==='back'){desk=false;return render()}
  if(!data.signed)return login()
  if(action==='orders'||action==='desk'||action==='refresh'){
    desk=true;dialog.close();await load();$('#desk').scrollIntoView({block:'start'});return
  }
  if(action==='sell'){
    if(hub&&!id)return show('What are you offering?', '<div class="options">'+
     btn('custom','Custom service · discuss a quote')+btn('sell','Service with a suggested rate','service')+
     btn('sell','Digital guide','product')+btn('sell','1-on-1 session','session')+btn('sell','Skill swap','swap')+'</div>')
    return sell(id)
  }
  if(action==='custom'&&hub){dialog.close();return hub.custom()}
  if(action==='order')return order(id)
  if(action==='read')return read(data.orders.find(o=>o.id===id).title,(await api('read',{id})).content)
  if(action==='archive'&&!confirm('Remove this listing? Existing orders will stay available.'))return
  if(action==='rate'){const [key,n]=id.split(':');id=key;b.score=Number(n)}
  if(action==='request'){action='order';if(b.slot)b.slot=new Date(b.slot).getTime()}
  if(action==='publish'&&data.network)b.direct=true
  const r=await api(action,{...b,id})
  if(action==='connect'){
    if(!Number.isSafeInteger(r.conversationId)||r.conversationId<1)throw Error('Could not open conversation.')
    return location.assign('/inbox/'+r.conversationId)
  }
  if(r.url){
   const url=new URL(r.url)
   if(!['https://connect.stripe.com','https://checkout.stripe.com'].includes(url.origin))throw Error('Unexpected checkout URL.')
   return location.assign(url.href)
  }
  dialog.close()
  hub?.openDesk()
  desk=true
  await load(r.status==='draft'?'Private draft saved.':action==='publish'?'Listing published.':action==='onboard'?'Payout account connected.':'')
  $('#desk').scrollIntoView({block:'start'})
  if(r.order){
    if(r.status==='complete')return read(data.orders.find(o=>o.id===r.order).title,(await api('read',{id:r.order})).content)
    order(r.order)
  }
 }catch(e){error(e)}finally{busy=false}
}
root.addEventListener('click',e=>{
 const button=e.target.closest('[data-do]')
 if(button)run(button.dataset.do,button.dataset.id)
})
root.addEventListener('submit',e=>{
 e.preventDefault()
 run(e.target.dataset.action,e.target.dataset.id,Object.fromEntries(new FormData(e.target)))
})
$('#search').oninput=()=>{if(data)render()}
async function init(){
 if(params.has('code')){
   const key=JSON.parse(sessionStorage.getItem('shop.auth')||'null')
   sessionStorage.removeItem('shop.auth')
   history.replaceState(null,'','/shop/')
   if(!key||key.state!==params.get('state'))throw Error('Please restart sign-in.')
   const res=await api('login',{code:params.get('code'),verifier:key.verifier})
   sessionStorage.setItem(local,res.token)
 }
 await load(params.get('orders')==='paid'?'Check your order for payment confirmation. Refresh if it is still processing.':'')
 if(params.has('setup')&&data.signed){
   history.replaceState(null,'','/shop/')
   tell('Use the payouts button below to check your Stripe account.')
 }
 if(params.has('item'))view(params.get('item'))
 else if(hub&&data.signed&&params.get('tab')==='offers'&&params.get('create')==='1'&&root.host.isConnected){
   const url=new URL(location.href)
   url.searchParams.delete('create')
   history.replaceState(history.state,'',url)
   if(!root.host.hidden)run('sell')
 }
}
const ready=init().catch(e=>{error(e);if(!data)$('#items').innerHTML=btn('retry','Try again')})
return {
 async sell(){await ready;if(data)run('sell');else error(Error('Offers unavailable. Refresh to retry.'))},
 setDesk(value){desk=value;if(data)render()},
 syncServices(){if(data&&!desk)render()}
}
}
if(document.querySelector('script[data-storefront]')){
 const query=new URLSearchParams(location.search)
 if(['maxifriends.com','www.maxifriends.com'].includes(location.hostname)&&!['code','error','setup','orders'].some(key=>query.has(key))){
   const next=new URL('/work',location.origin)
   next.searchParams.set('tab','offers')
   if(query.has('item'))next.searchParams.set('item',query.get('item'))
   location.replace(next)
 }else mountOffers(document)
}
