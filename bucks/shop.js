(() => {
 const {token,login,esc:e,api}=window.MF
 const $=id=>document.getElementById(id)
 const session=token(),dialog=$('order'),body=$('order-body'),note=$('shop-note')
 const pages=$('shop-pages'),shelves=$('shelves')
 const seller=Number(new URLSearchParams(location.search).get('seller'))||0
 const buttons=[...document.querySelectorAll('[data-shelf]')]
 let data,tab='discover',offset=0,seq=0,writing=false
 const check=()=>{if(session!==token()){location.reload();throw Error('The account changed.')}} 
 let wallet,revision=0
 addEventListener('mf-wallet-balance',event=>{
  wallet=event.detail
  revision++
  if(data&&data.day===wallet.day)data.balance=wallet.balance
 })
 const demo=[
  {kind:'pack',title:'Guest booking kit',price:25,description:'Outreach, a recording checklist, five interview prompts and a follow-up note.'},
  {kind:'pack',title:'Launch week playbook',price:35,description:'A seven-day campaign with post prompts, a launch script and a scorecard.'}
 ]
 const guest=()=>{if(session)return false;login();return true}
 const button=(label,fn,secondary=false)=>{
  const el=document.createElement('button')
  el.textContent=label
  el.type='button'
  if(secondary)el.className='quiet'
  el.onclick=fn
  return el
 }
 function show(title,html){
  seq++
  $('order-error').textContent=''
  $('order-title').textContent=title
  body.innerHTML=html
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  $('order-close').focus()
 }
 $('order-close').onclick=()=>dialog.close()
 dialog.oncancel=ev=>{if(writing)ev.preventDefault()}
 function lock(active){
  writing=active
  dialog.querySelectorAll('button,select,textarea,input').forEach(el=>el.disabled=active)
 }
 async function write(op,payload,done,next=tab){
  if(writing)return
  lock(true)
  try{
   check()
   await api('/shift/bucks',{action:'shop',op,...payload,confirm:true})
   check()
   dialog.close()
   if(op==='buy')dispatchEvent(new Event('mf-shop-change'))
   await load(next,0,done)
  }catch(err){
   $('order-error').textContent=err.message+(op==='buy'?' Check Library before retrying.':'')
  }finally{lock(false)}
 }
 function review(title,desc,submit,fn,back){
  show(title,desc)
  body.append(button(back?'Edit':'Cancel',back||(()=>dialog.close()),true),button(submit,fn))
 }
 const details=g=>({item:g.id,price:g.price,seller:g.seller,day:data.day})
 function buy(g){
  if(guest())return
  const cost=g.price
  if(data.balance<cost)return show('More Bucks needed','<p>You have '+data.balance+' Bucks. This costs '+cost+'.</p><a href="/shift/#missions">See missions</a>')
  const custom=g.kind==='service'
  review('Review purchase','<p><strong>'+e(g.title)+'</strong> · '+(g.handle?'@'+e(g.handle):'MAXI')+'</p><p>'+e(custom?g.preview:g.description)+'</p><p>Unlock this text in Library. Purchases are final. You’ll have '+(data.balance-cost)+' MAXI Bucks left.</p>',
   'Spend '+cost+' Bucks',()=>write('buy',{...details(g),preview:g.preview||''},'Unlocked. Open your purchase below.','library'))
 }
 async function read(g){
  show(g.title,'Loading your purchase…')
  const request=seq
  try{
   check()
   const result=await api('/shift/bucks?view=shop&item='+encodeURIComponent(g.id))
   check()
   if(!dialog.open||request!==seq)return
   show(g.title,'<div class="paid-copy">'+e(result.content)+'</div>')
   body.append(button('Download text',()=>{
    const url=URL.createObjectURL(new Blob([result.content],{type:'text/plain;charset=utf-8'}))
    const a=document.createElement('a')
    a.download='MAXI-'+g.id+'.txt';a.href=url;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),3000)
   }))
  }catch(err){if(request===seq)$('order-error').textContent=err.message}
 }
 const field=(name,label,min,max,value='')=>'<label>'+label+'<textarea name="'+name+'" rows="'+(max>500?6:2)+'" minlength="'+min+'" maxlength="'+max+'" required>'+e(value)+'</textarea></label>'
 function requestWork(g,draft={}){
  const deliver=tab==='requests'
  show(deliver?'Deliver custom work':'Request custom work','<p><strong>'+e(g.title)+'</strong> · @'+e(g.handle)+' · '+g.price+' Bucks</p><form>'+
   (deliver?'<p class="paid-copy">'+e(g.brief)+'</p>'+field('preview','Preview shown to buyer',10,200,draft.preview)+field('content','Locked text · 60–3,500 characters',60,3500,draft.content):
   field('brief','Describe what you need · 12–500 characters',12,500,draft.brief))+
   '<p>Use plain text without links or personal information. No Bucks move until the buyer chooses to unlock the work.</p><button>Review</button></form>')
  body.querySelector('form').onsubmit=ev=>{
   ev.preventDefault()
   const fields=Object.fromEntries(new FormData(ev.target))
   const msg=deliver?'Your preview will be visible to the buyer. They may decline. Payment is not guaranteed.':'Your request will be shared with this seller. Review their preview before deciding to pay.'
   review(deliver?'Review delivery':'Review request','<p>For @'+e(g.handle)+' · '+g.price+' Bucks</p><p class="paid-copy">'+e(fields.preview||fields.brief)+'</p><p>'+msg+'</p>',deliver?'Deliver preview':'Send free request',
    ()=>write(deliver?'deliver':'request',{...details(g),buyer:g.buyer,...fields},deliver?'Preview delivered.':'Request sent. Check here for your preview.','requests'),()=>requestWork(g,fields))
  }
 }
 function sell(draft={}){
  if(guest())return
  const item=draft.item||crypto.randomUUID()
  show('List an item','<p>MAXI+ and NFT holders with public usernames can sell original text. <a href="/membership/">Membership</a></p><form>'+
   '<label>Format<select name="kind"><option value="guide">Instant guide or template</option><option value="service">Custom written service</option></select></label>'+
   '<label>Title<input name="title" required minlength="4" maxlength="60" placeholder="e.g. Podcast intro script" value="'+e(draft.title||'')+'"></label>'+
   field('description','Public description · 12–240 characters',12,240,draft.description)+
   field('content','Locked text · 60–3,500 characters',60,3500,draft.content)+
   '<label>Price in MAXI Bucks<select name="price">'+[10,25,50,75,100].map(p=>'<option>'+p+'</option>').join('')+'</select></label>'+
   '<p>Original work only. No external links, payments, tokens or personal information.</p><button>Review listing</button></form>')
  const form=body.querySelector('form'),f=form.elements
  f.kind.value=draft.kind||'guide'
  f.price.value=draft.price||25
  f.kind.onchange=()=>{f.content.disabled=f.content.parentElement.hidden=f.kind.value==='service'}
  f.kind.onchange()
  form.onsubmit=ev=>{
   ev.preventDefault()
   const listing={...Object.fromEntries(new FormData(form)),price:Number(f.price.value),item}
   review('Review listing','<strong>'+e(listing.title)+' · '+listing.price+' Bucks</strong><p>'+e(listing.description)+'</p><p>Listed with your username. You get the full price in Bucks on purchase. '+(listing.kind==='service'?'You deliver locked text after a request. The buyer may decline.':'Purchased copies remain available if you remove this listing.')+'</p>',
    'Publish listing',()=>write('publish',listing,'Listing published.','selling'),()=>sell(listing))
  }
 }
 function card(g){
  const node=document.createElement('article'),mine=!!session&&data.viewer===g.seller
  const request=tab==='requests',text=request?g.brief:g.description
  node.className='shop-item '+g.kind
  const by=g.handle?' · @'+e(g.handle):g.kind==='pack'?' · MAXI':''
  node.innerHTML='<div class="kicker">'+({guide:'Guide',pack:'Creator kit',service:'Custom work'})[g.kind]+by+'</div><h4>'+e(g.title)+'</h4><p>'+e(text)+'</p>'+
   (request&&g.preview?'<p><b>Preview</b> · '+e(g.preview)+'</p>':'')+
   '<footer><b>'+g.price+' Bucks</b></footer>'
  const foot=node.querySelector('footer')
  function action(label,fn,quiet=false){foot.append(button(label,fn,quiet))}
  const status=text=>{const s=document.createElement('small');s.textContent=text;foot.append(s)}
  if(tab==='selling'){
   status(g.sold+' sold')
   if(g.active)action('Unlist',()=>review('Remove listing?','<p>'+e(g.title)+' will leave the shop. Existing requests and purchases stay available.</p>','Unlist',()=>write('unlist',{item:g.id},'Listing removed.')),true)
   else status('Unlisted')
  }else if(request){
   if(g.owned){
    if(mine)status('Sold')
    else action('Open',()=>read(g))
   }else{
    if(g.state==='requested'){
     if(mine)action('Deliver',()=>requestWork(g))
     else status('Waiting for preview')
    }else if(mine)status('Awaiting buyer')
    else action('Review',()=>buy(g))
    action('Decline',()=>review('Close request?','<p>This permanently discards this request and any unpurchased work. Neither member will pay. You cannot request this listing again.</p>','Close request',()=>write('closeRequest',{item:g.id,buyer:g.buyer},'Request closed.')),true)
   }
  }else if(g.owned)action('Open',()=>read(g))
  else if(mine)action('Manage',()=>load('selling'))
  else if(g.state==='closed')status('Closed')
  else if(g.state)action('See request',()=>load('requests'))
  else if(g.kind==='service')action('Request',()=>requestWork(g))
  else action(session?'Review':'Sign in',()=>buy(g))
  return node
 }
 async function load(next='discover',start=0,message=''){
  if(!session&&next!=='discover')return login()
  const n=++seq,startRevision=revision
  tab=next;offset=start
  const scoped=tab==='discover'&&seller
  buttons.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.shelf===tab)))
  note.textContent='Opening shop…'
  pages.replaceChildren();shelves.replaceChildren()
  try{
   check()
   const result=session?await api('/shift/bucks?view=shop&tab='+tab+'&offset='+offset+'&seller='+(scoped||0)):{list:demo}
   check()
   if(n!==seq)return
   data=result
   if(revision!==startRevision&&wallet.day===data.day)data.balance=wallet.balance
   const hints={discover:'Original guides, templates and custom work for MAXI Bucks.',requests:'Review custom work here. Refresh to see new requests and deliveries.',selling:'List your own guides or custom written work. Check Requests for buyers.',library:'Open your purchased text here or download a copy.'}
   note.textContent=message||(!session?'Sign in to see creator listings and unlock these kits.':scoped?'Viewing one creator’s listings.':hints[tab])
   if(scoped)note.insertAdjacentHTML('beforeend',' <a href="/bucks/#creator-shop">Explore all</a>')
   shelves.replaceChildren(...data.list.map(card))
   if(!data.list.length)note.append(' '+(scoped?'No active listings.':tab==='requests'?'No requests yet.':tab==='library'?'No purchases yet.':'Nothing listed yet.'))
   if(offset)pages.append(button('Previous',()=>load(tab,offset-12),true))
   if(data.more)pages.append(button('Next',()=>load(tab,offset+12),true))
   if(tab==='requests')pages.append(button('Refresh',()=>load(tab,offset),true))
  }catch(err){
   if(n!==seq)return
   note.textContent='Shop unavailable. '+err.message
   pages.append(button('Retry',()=>load(tab,offset)))
  }
 }
 buttons.forEach(b=>b.onclick=()=>load(b.dataset.shelf))
 $('sell').onclick=()=>sell()
 load()
})()
