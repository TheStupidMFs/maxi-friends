import {presets,sections,accents,layout,safeLink} from './profile-layout.js?v=living1'
import {addIntroductions} from './profile-intro.js?v=proof1'
const {api,esc:e,token}=window.MF
const btn=(key,label,attrs='')=>`<button type="button" data-ps="${key}" ${attrs}>${label}</button>`
const link=(href,label)=>`<a href="${e(href)}">${e(label)}</a>`
const cup=`<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" shape-rendering="crispEdges">
 <path fill="#182644" d="M4 1h14v2h4v7h-2v2h-4v1h-2v3h3v2h1v3H4v-3h1v-2h3v-3H6v-1H2v-2H0V3h4Z"/>
 <path fill="#ffb422" d="M5 2h12v7h-1v2h-2v1h-2v5h4v2H6v-2h4v-5H8v-1H6V9H5ZM1 4h3v1H2v4h2v1H2V9H1ZM18 4h3v5h-1v1h-2V9h2V5h-2Z"/>
 <path fill="#ffe052" d="M5 2h11v5h-1v2h-2v2H7V9H5Z"/><path fill="#fffcc0" d="M6 3h8v1H8v4H6ZM6 17h6v1H6Z"/>
</svg>`
const projectsLabel=n=>n+' confirmed project'+(n===1?'':'s')
const creditsLabel=n=>n+' credit'+(n===1?'':'s')
const icons={
 mic:'M9 5a3 3 0 1 1 6 0v7a3 3 0 1 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8',
 briefcase:'M3 7h18v13H3ZM9 7V4h6v3M3 11l9 3 9-3M12 13v3',
 tip:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 15V9l4 4 4-4v6',
 share:'M12 16V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2',
 star:'m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z',
 post:'M4 4h16v13H9l-5 4ZM8 9h8m-8 4h5',
 arrow:'M5 19 19 5M6 5h13v13',
 ideas:'M9 17h6c0-3 4-4 4-8a7 7 0 0 0-14 0c0 4 4 5 4 8ZM10 21h4',
 seeking:'M5 12h14m-7-7v14M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0',
 credits:'m4 12 5 5L20 6',
 markets:'M3 19 10 10l4 4 7-9M14 5h7v7',
 project:'M2 7V4h8l3 3h9v13H2ZM2 10h20',
 feature:'M3 4h18v16H3Zm7 4v8l6-4Z',
 business:'M4 11v10h16V11M2 10l3-7h14l3 7q-3 4-7 0-3 4-6 0-4 4-7 0Z'
}
const icon=key=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`
const pathId=()=>location.pathname.match(/^\/people\/(\d+)\/?$/)?.[1]
function dialog(page,title,html){
 const el=document.createElement('dialog')
 el.className='ps-dialog'
 el.setAttribute('aria-label',title)
 el.innerHTML=`<header><h2>${e(title)}</h2><button type="button" aria-label="Close">×</button></header>`+html
 el.querySelector('header button').onclick=()=>el.close()
 el.onclose=()=>el.remove()
 page.append(el)
 el.showModal()
 return el
}
async function share(page,owner){
 if(typeof HTMLDialogElement!=='undefined'){
  try{
   const media=await import('/media/share.js')
   return await media.share('profile',owner,{fallback:location.origin+'/people/'+owner,portrait:page.querySelector('.profile-avatar img')?.src})
  }catch{}
 }
 const url=location.origin+'/people/'+owner
 const el=dialog(page,'Share profile',`<div class="ps-share"><div class="ps-code"></div><a href="${e(url)}">${e(url)}</a><button>Copy link</button><output role="status"></output></div>`)
 el.querySelector('.ps-share button').onclick=async()=>{
  try{await navigator.clipboard.writeText(url);el.querySelector('output').textContent='Link copied.'}
  catch{el.querySelector('output').textContent='Select the address above to copy it.'}
 }
 try{
  const {default:QR}=await import('/assets/profile-qr.js')
  const qr=new QR(4,0)
  qr.addData(url);qr.make()
  const n=qr.getModuleCount()
  let d=''
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))d+='M'+x+' '+y+'h1v1h-1z'
  el.querySelector('.ps-code').innerHTML=`<svg role="img" aria-label="Profile QR code" viewBox="-4 -4 ${n+8} ${n+8}" shape-rendering="crispEdges"><path d="${d}"/></svg>`
 }catch{el.querySelector('.ps-code').remove()}
}
function customize(page,data,style){
 const choices=(items,current)=>Object.keys(items).map(k=>`<option ${k===current?'selected':''}>${e(k)}</option>`).join('')
 const el=dialog(page,'Customize showcase',`<form class="ps-form">
 <div class="ps-duo"><label>Starting layout<select name="preset">${choices(presets,style.preset)}</select></label>
 <label>Accent<select name="accent">${choices(accents,style.accent)}</select></label></div>
 <details><summary>Right now & guestbook</summary>
 <p>Optional. These details appear on your profile. Guestbook replies are public Floor replies.</p>
 <label>Working on<input name="working" maxlength="80" value="${e(style.working||'')}"></label>
 <label>Listening to<input name="listening" maxlength="80" value="${e(style.listening||'')}"></label>
 <label>Guestbook thread<select name="guestbook"><option value="0">Off</option></select></label>
 <p>Select a post inviting visitors to leave a message. Turning this off keeps the original post and replies.</p></details>
 <h3>On your overview</h3><p>Show your best work first. Empty sections stay out of sight. Removing a section here leaves the original content and its privacy settings unchanged.</p>
 <div class="ps-order"></div>
 <fieldset><legend>Featured link</legend>
 <label>Type<select name="kind">${choices({Project:1,Video:1,Portfolio:1,Collection:1,Business:1},style.feature?.kind)}</select></label>
 <label>Title<input name="title" maxlength="80" placeholder="My latest project" value="${e(style.feature?.title)}"></label>
 <label>Website<input type="url" name="href" maxlength="420" placeholder="https://" value="${e(style.feature?.href)}"></label></fieldset>
 <label class="ps-pin">Pin a Floor post<select name="pin"><option value="0">No pinned post</option></select></label>
 <label class="ps-check"><input name="showStreak" type="checkbox" ${style.showStreak?'checked':''}> Show my clock-in streak publicly</label>
 <p>${data.visible?'Your showcase is public when saved.':'Your profile is private. These settings apply when you make it public.'}</p>
 <output role="alert"></output><button type="submit">Save showcase</button></form>`)
 const f=el.querySelector('form'),fields=f.elements,box=f.querySelector('.ps-order')
 const session=token(),enabled=new Set(style.order)
 let order=[...enabled,...Object.keys(sections).filter(k=>!enabled.has(k))]
 function draw(){
  box.innerHTML=order.map((k,i)=>`<div><label><input type="checkbox" value="${k}" ${enabled.has(k)?'checked':''}>${sections[k]}</label>
  <button type="button" data-move="-1" aria-label="Move ${sections[k]} up" ${i?'':'disabled'}><i class="mi mi-up" aria-hidden="true"></i></button>
  <button type="button" data-move="1" aria-label="Move ${sections[k]} down" ${i<order.length-1?'':'disabled'}><i class="mi mi-down" aria-hidden="true"></i></button></div>`).join('')
  f.querySelector('fieldset').disabled=f.querySelector('fieldset').hidden=!enabled.has('feature')
  f.querySelector('.ps-pin').hidden=!enabled.has('post')
 }
 box.onchange=({target:t})=>{if(t.checked)enabled.add(t.value);else enabled.delete(t.value);draw();box.querySelector('[value="'+t.value+'"]').focus()}
 box.onclick=({target:t})=>{
  if(!t.dataset.move)return
  const i=order.indexOf(t.parentNode.querySelector('input').value),j=i+Number(t.dataset.move)
  order.splice(j,0,...order.splice(i,1));draw()
  box.children[j].querySelector('input').focus()
 }
 fields.preset.onchange=()=>{
  const first=presets[fields.preset.value]
  order=[...first,...order.filter(k=>!first.includes(k))]
  enabled.clear();first.forEach(k=>enabled.add(k));draw()
 }
 const shade=()=>el.style.setProperty('--ps-color',accents[fields.accent.value])
 fields.accent.onchange=shade;shade();draw()
 const addPin=p=>fields.pin.add(new Option(p.body.slice(0,72)||'Post #'+p.id,String(p.id),false,p.id===style.pin))
 if(data.pin)addPin(data.pin)
 if(style.guestbook)fields.guestbook.add(new Option('Current guestbook · #'+style.guestbook,style.guestbook,true,true))
 api('/floor/posts?mine=1&limit=30').then(r=>{
  for(const p of r.items||r.posts||[])if(Number(p.authorEmployeeId||p.employeeId)===data.owner){
   if(p.id!==data.pin?.id)addPin(p)
   if(p.id!==style.guestbook)fields.guestbook.add(new Option(p.body.slice(0,72)||'Post #'+p.id,p.id))
  }
 }).catch(()=>{f.querySelector('output').textContent='Could not load recent posts. Reopen to retry.'})
 f.onsubmit=async ev=>{
  ev.preventDefault()
  const b=f.querySelector('[type=submit]'),out=f.querySelector('output')
  const {accent,preset,kind,href,title,pin}=Object.fromEntries(new FormData(f))
  const prefs=layout({accent,preset,working:fields.working.value,listening:fields.listening.value,guestbook:Number(fields.guestbook.value),order:order.filter(k=>enabled.has(k)),showStreak:fields.showStreak.checked,pin:Number(pin),feature:href||title?{kind,href,title}:null})
  if(!prefs){out.textContent='Enter a title and HTTPS link, or leave both blank.';return}
  if(!session||session!==token()||!page.isConnected||!el.open)return
  b.disabled=true;out.textContent='Saving…'
  try{await api('/district/showcase?id='+data.owner,prefs);if(session===token()&&page.isConnected&&location.pathname.replace(/\/$/,'')==='/profile')location.reload()}
  catch(err){b.disabled=false;out.textContent=err.message}
 }
}


function card(key,label,title,detail='',href='',action=''){
 if(!title)return ''
 const outside=safeLink(href)
 const attr=outside?'href="'+e(outside)+'" target="_blank" rel="noopener noreferrer"':/^\/[^/]/.test(href)?'href="'+e(href)+'"':action?'type="button" data-ps="'+action+'"':''
 const tag=action?'button':attr?'a':'article'
 return `<${tag} class="ps-card" ${attr}><span class="ps-stamp">${icon(key)}</span><span class="ps-copy"><small>${e(label)}</small><strong>${e(title)}</strong>${detail?'<span>'+e(detail)+'</span>':''}</span>${attr?icon('arrow'):''}</${tag}>`
}
function createProfile(page,identity,data,own){
 const $=s=>page.querySelector(s)
 const style=data.style||{preset:'Professional',accent:'Cobalt',order:presets.Professional,pin:0}
 const owner=data.owner,preview=!own&&!!data.mine,publicPath='/people/'+owner
 const live=document.createElement('a')
 live.className='ps-live'
 live.textContent='LIVE'
 live.setAttribute('aria-label','Watch live')
 $('.profile-avatar').append(live)
 const native=()=>[...page.querySelectorAll('.profile-tabs>button')]
 const byName=label=>native().find(b=>b.textContent.trim().toLowerCase()===label.toLowerCase())
 const here=()=>own?location.pathname.replace(/\/$/,'')==='/profile':Number(pathId())===owner
 const guard=token()
 const valid=()=>page.isConnected&&here()&&guard===token()
 let presenceTimer
 const avatar=$('.profile-avatar')
 async function online(){
  if(document.hidden||!valid())return
  const data=await api('/seasons/pulse').catch(()=>null)
  if(!valid())return
  const shown=!!data?.friends?.some(f=>Number(f.id)===Number(owner))
  avatar.classList.toggle('lf-online',shown)
  if(shown)avatar.title='Online now'
  else if(avatar.title==='Online now')avatar.removeAttribute('title')
 }
 if(guard&&!own&&!preview){online();presenceTimer=setInterval(online,90000)}
 page.style.setProperty('--ps-color',accents[style.accent])
 page.classList.toggle('ps-preview',preview)
 const sub=document.createElement('div')
 sub.className='ps-hub'
 const tabs=[...(own?['Overview','Posts']:['Posts','Overview']),'Projects','Work','Markets','More']
 sub.innerHTML=`<div class="ps-details"></div><div class="ps-extras"></div><nav class="ps-tabs" aria-label="Profile sections">${tabs.map(k=>btn(k,({Overview:'Showcase',Projects:'Portfolio',Work:'About'})[k]||k)).join('')}</nav><div class="ps-panel"></div>`
 identity.after(sub)
 const top=document.createElement('div')
 top.className='ps-top'
 if(preview)top.innerHTML=link('/profile','Back to my profile')
 else if(own)top.innerHTML=data.visible?link(publicPath,'View as visitor'):'<span>Private profile</span>'
 if(data.visible)top.innerHTML+=btn('share',icon('share'),'aria-label="Share profile"')
 if(data.memberBadge){
  const badge=document.createElement('span')
  badge.textContent='MAXI+'
  badge.style.cssText='font:900 12px Arial;border-radius:8px;padding:6px 9px;white-space:nowrap;'+(data.memberBadge==='gold'?'background:#ffdb45;color:#10182e':'background:#153ec6;color:white')
  top.prepend(badge)
 }
 $('.profile-nav').append(top)
 const tools=document.createElement('div')
 tools.className='ps-tools'
 if(own)tools.innerHTML=btn('quick-edit','Edit profile')+btn('Manage','Profile tools')
 else if(!preview)tools.innerHTML=`<button type="button" data-shake="${Number(owner)}">Handshake</button>`
 else tools.innerHTML='<span>Visitor view</span>'
 if(own)tools.insertAdjacentHTML('beforeend',link('/studio/','My Brand'))
 $('.profile-actions').append(tools)
 const banner=document.createElement('div')
 banner.className='ps-banner'
 banner.setAttribute('aria-hidden','true')
 $('.default-profile-banner')?.append(banner)
 const panel=sub.querySelector('.ps-panel')
 const match=data.match||{}
 const reason=match.needs?.length?'They’re looking for your skills in '+match.needs.join(', '):
  match.offers?.length?'They offer what you’re looking for in '+match.offers.join(', '):
  match.shared?.length?'You both list '+match.shared.join(', '):''
 const joined=/^\d{4}-(0[1-9]|1[012])$/.test(data.joined)?new Date(data.joined+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'short',year:'numeric'}):''
 const streak=data.streak>0&&(own||style.showStreak)?'<span class="ps-streak">'+icon('star')+Number(data.streak)+'-day streak'+(own&&!style.showStreak?' · only you':'')+'</span>':''
 const details=sub.querySelector('.ps-details')
 details.innerHTML=(joined?'<span class="ps-joined">Joined '+joined+'</span>':'')+streak
 const joinedLabel=details.querySelector('.ps-joined')
 // Only promote public work the creator chose to feature. The public
 // portfolio is paginated, so these counts describe what is on display.
 const featureWork=!own&&data.visible&&style.order.includes('credits')
 let highlight
 function showWork(label){
  if(!featureWork)return
  if(joinedLabel)joinedLabel.hidden=!!label
  if(!label){highlight?.remove();highlight=null;return}
  if(!highlight){
   details.insertAdjacentHTML('afterbegin',btn('proof',cup+'<span></span>'+icon('arrow'),'class="ps-proof"'))
   highlight=details.querySelector('.ps-proof span')
  }
  if(highlight.textContent!==label)highlight.textContent=label
 }
 if(own)details.append(Object.assign(document.createElement('a'),{href:'/work?tab=offers&create=1',textContent:'Share an offer',className:'ps-offer'}))
 else if(!preview&&data.visible){
  const services=Number($('.follow-counts span:last-child b')?.textContent)>0&&!!byName('services')
  const shortcut=(url,key,label,title=label)=>`<a href="${e(url)}" aria-label="${title}" title="${title}">${icon(key)}<span>${label}</span></a>`
  details.insertAdjacentHTML('afterend','<nav class="ps-shortcuts" aria-label="Creator actions">'+
   (services?btn('Services',icon('briefcase')+'<span>Services</span>','aria-label="View services"'):'')+
   shortcut('/district/?pitch='+owner,'ideas','Pitch','Pitch a project')+
   shortcut('/district/?pitch='+owner+'&purpose=podcast','mic','Podcast','Invite to podcast')+
   shortcut('/bucks/?seller='+owner+'#creator-shop','business','Shop')+
   shortcut('/bucks/?tip='+owner,'tip','Tip Bucks')+'</nav>')
  addIntroductions({page,details,dialog,data,valid,services})
 }
 api('/token/community/directory?view=passport&member='+owner).then(({items})=>{
  if(!sub.isConnected||!items.length)return
  const passport=document.createElement('div')
  passport.className='ps-passports'
  passport.innerHTML='<strong>Community passport</strong>'+items.map(r=>'<a style="padding:7px 11px;background:#edf2ff;border-radius:12px;color:#153ea6;font-size:13px" href="'+e(r.url)+'"><b>$'+e(r.symbol)+'</b> · '+e(r.role)+'</a>').join('')
  sub.querySelector('.ps-extras').before(passport)
 }).catch(()=>{})
 let tab='Overview',category='All'
 function content(){
  const zone=$('.shift-cv')
  const cv=(zone?.dataset.key===(own?'self':String(owner))&&zone.showcase)||{},p=cv.profile||{},f=style.feature
  const need=$('.looking-for span,.public-looking')?.textContent.replace(/looking for/i,'').trim()||p.open
  const work=[...(cv.jobs||[]),...(cv.history||[])]
  const ideas=cv.ideas||[],credits=cv.credits||[],business=cv.businesses||[]
  const assets=[...page.querySelectorAll('.profile-watch-grid a b')].map(b=>b.textContent)
  const proof=work.map(x=>card('credits',x.kind||'Completed on MAXI Work',x.title,'Confirmed with '+x.name,'/people/'+x.peer)).filter(Boolean)
  const endorsements=credits.map(x=>card('credits',x.skill+' · '+x.name,x.project,x.body,'/people/'+x.author)).filter(Boolean)
  const badges=[proof.length&&projectsLabel(proof.length),endorsements.length&&creditsLabel(endorsements.length)].filter(Boolean)
  showWork(badges[0])
  const entries={
   feature:f&&safeLink(f.href)?card('feature',f.kind,f.title,new URL(f.href).hostname,f.href):'',
   project:card('project','Selected work',p.project|| (p.url?'Portfolio':''),p.specialty,p.url),
   seeking:card('seeking','Looking for',need,'',own?'':preview?'':'/district/?pitch='+owner),
   post:data.pin?card('post','Pinned post',data.pin.body||'View post','','/?post='+data.pin.id):'',
   credits:proof[0]||endorsements[0]||'',
   ideas:ideas[0]?card('ideas','Boiler Room',ideas[0].title,'','/boiler/?id='+ideas[0].id):'',
   business:business[0]?card('business',business[0].category||'Business',business[0].name,business[0].description,business[0].url):'',
   markets:assets.length?card('markets','Watching',assets.slice(0,5).join('  ·  '),'','','Markets'):''
  }
  const list=style.order.map(k=>entries[k]).filter(Boolean)
  if(tab==='Overview')return (reason?'<div class="ps-common">'+icon('star')+e(reason)+'</div>':'')+
   `<div class="ps-heading"><h2>Showcase</h2>${own?btn('custom','Customize') : ''}</div>`+
   (style.working||style.listening||style.guestbook?'<div class="lf-status">'+
    (style.working?'<div><b>Working on</b> '+e(style.working)+'</div>':'')+
    (style.listening?'<div><b>Listening to</b> '+e(style.listening)+'</div>':'')+
    (style.guestbook?link('/?post='+style.guestbook,own?'Open guestbook':'Sign the guestbook'):'')+'</div>':'')+
   (list.length?'<div class="ps-deck">'+list.join('')+'</div>':own?'<div class="ps-deck">'+card('star','Start here','Feature your work','Add a video, link or pinned post.','','custom')+'</div>':
     card('post','On the Floor','See posts','','','Posts'))+
   (badges.length&&(own||featureWork)?btn('proof',cup+'<span><strong>Collaborations</strong>'+badges.join(' · ')+'</span>'+icon('arrow'),'class="ps-proof ps-proof-summary"'):'')
  if(tab==='Projects'){
   const groups=[
    ['Selected work',[entries.feature,entries.project,...business.map(x=>card('business',x.category,x.name,x.description,x.url))].filter(Boolean)],
    ['Ideas',ideas.map(x=>card('ideas','Boiler Room',x.title,'','/boiler/?id='+x.id))],
    ['Collaborations',[...proof,...endorsements]]
   ].filter(([,cards])=>cards.length)
   if(!groups.some(([name])=>name===category))category='All'
   const filter=groups.length>1?'<div class="v-filter">'+['All',...groups.map(([name])=>name)].map(name=>btn('filter:'+name,name,'aria-pressed="'+(category===name)+'"')).join('')+'</div>':''
   return '<div class="ps-heading"><h2>Portfolio</h2>'+(own?link('/district/#projects','My Network'):'')+'</div>'+filter+
    (groups.filter(([name])=>category==='All'||name===category).map(([name,cards])=>'<h3 class="v-day">'+name+'</h3><div class="v-portfolio">'+cards.join('')+'</div>').join('')||
      (own?btn('custom','Feature your first project'):'<p>No public projects yet.</p>'))+(own?link('/boiler/?mine=1','My pitches'):'')
  }
  if(tab==='Work')return '<div class="ps-heading"><h2>Experience</h2>'+(own?link('/studio/','My Brand')+link('/shift/#resume','Edit résumé'):'')+'</div>'+
   (joined&&joinedLabel.hidden?'<p>Joined '+joined+'</p>':'')+
   [p.specialty,p.experience,p.goal,p.open].map((v,i)=>v?'<p><b>'+['MAXI of','Experience','Next goal','Open to'][i]+'</b> · '+e(v)+'</p>':'').join('')+
   entries.project+(!own&&!byName('work')?'<h3>Services</h3>':'')
  if(tab==='Markets')return '<div class="ps-heading"><h2>Markets</h2>'+(own?link('/markets/?watchlist=1','Edit watchlist'):'')+'</div>'+
    (!assets.length&&!$('.mf-profile .portfolio')?.textContent?'<p>No public market interests to show.</p>':'')
  if(tab==='Manage')return `<div class="ps-heading"><h2>Manage profile</h2>${btn('Overview','Done')}</div>
   <h3>Appearance</h3><div class="ps-grid">${btn('edit',$('.profile-editor')?'Cancel editing':'Edit profile')}${btn('custom','Customize showcase')}${link('/community/#profile','Banner & badges')}${link('/seasons/#career','Edit highlights')}</div>
   <h3>Work</h3><div class="ps-grid">${link('/shift/#resume','Edit résumé')}${link('/district/#space','Directory listing')}${link('/desk/','MAXI Desk')}${link('/shift/','MAXI HQ')}</div>
   <h3>Account</h3><div class="ps-grid">${btn('settings','Privacy & account')}${link('/membership/','My Membership')}${btn('out','Sign out')}</div>`
  if(tab==='More')return '<div class="ps-grid ps-more">'+(own?
   btn('Replies','Replies')+btn('Reposts','Reposts')+btn('Career Passport','Career Passport')+link('/boiler/?saved=1','Saved ideas')+btn('Manage','Manage profile'):
   ['Services','Teams','Reviews'].filter(byName).map(n=>btn(n,n)).join(''))+'</div>'
  if(!tabs.includes(tab))return '<div class="ps-heading"><h2>'+e(tab)+'</h2></div>'
  return ''
 }
 function refresh(){
  if(!valid())return
  const channel=$('.profile-channel.is-live a.main')
  live.hidden=!channel
  if(channel&&live.href!==channel.href)live.href=channel.href
  const next=content()
  if(next!==panel.rendered){panel.innerHTML=next;panel.rendered=next}
 }
 function select(name){
  tab=name
  const nativeBtn=byName(name)|| (name==='Work'?byName('services'):null)
  const activity=['Replies','Reposts'].includes(name)
  page.dataset.ps=name
  page.classList.toggle('ps-stream',!!nativeBtn||activity)
  sub.querySelectorAll('.ps-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ps===(tabs.includes(name)?name:'More'))))
  if(nativeBtn){
   if($('.profile-stream.activity-filtering'))byName('posts')?.click()
   nativeBtn.click()
  }
  if(activity)page.querySelectorAll('.profile-activity-popover button')[name==='Replies'?0:1]?.click()
  refresh()
 }
 function click(ev){
  const action=ev.target.closest('button[data-ps]')?.dataset.ps
  if(!action||!valid())return
  if(action==='proof'){
   category='Collaborations'
   select('Projects')
   const target=panel.querySelector('.v-filter [aria-pressed="true"]')||sub.querySelector('[data-ps="Projects"]')
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'center'})
   return
  }
  if(action.startsWith('filter:')){
   category=action.slice(7);refresh()
   Array.from(panel.querySelectorAll('.v-filter button')).find(b=>b.dataset.ps===action)?.focus({preventScroll:true})
   return
  }
  if(action==='share')return share(page,owner)
  if(action==='custom')return customize(page,data,style)
  if(action==='settings')return document.dispatchEvent(new Event('maxi:account'))
  if(action==='out')return $('.maxi-signout-button')?.click()
  if(action==='quick-edit'){
   select('Manage')
   if(!$('.profile-editor'))$('.edit-profile')?.click()
   requestAnimationFrame(()=>{refresh();$('.profile-editor input')?.focus()})
   return
  }
  if(action==='edit'){
   $('.edit-profile')?.click()
   requestAnimationFrame(()=>{refresh();$('.profile-editor input')?.focus()})
   return
  }
  select(action)
  if(action==='Manage')panel.scrollIntoView({block:'nearest'})
  else if(!ev.target.closest('.ps-tabs'))sub.querySelector('.ps-tabs').scrollIntoView({block:'nearest'})
 }
 page.addEventListener('click',click)
 page.addEventListener('maxi:resume',refresh)
 const watcher=new MutationObserver(changes=>{
  if(changes.some(c=>!panel.contains(c.target)&&!c.target.closest?.('.ps-dialog')))refresh()
 })
 watcher.observe(page,{childList:true,subtree:true,characterData:true})
 page.classList.add('ps-ready')
 select(tabs[0])
 return ()=>{
  clearInterval(presenceTimer)
  avatar.classList.remove('lf-online')
  if(avatar.title==='Online now')avatar.removeAttribute('title')
  watcher.disconnect()
  page.removeEventListener('click',click);page.removeEventListener('maxi:resume',refresh)
  page.classList.remove('ps-ready','ps-preview','ps-stream')
  for(const el of [sub,top,tools,banner,live,...page.querySelectorAll('.ps-dialog')])el.remove()
 }
}
let current=null
function mount(){
 const identity=document.querySelector('.profile-page .profile-identity')
 const page=identity?.closest('.profile-page')
 const own=page?.classList.contains('own-profile')
 const key=own?'self':pathId()
 if(current&&current.identity===identity&&current.key===key)return
 current?.remove?.()
 current=null
 if(!page||!key||!page.querySelector('.profile-tabs'))return
 const state=current={identity,key},start=token()
 api('/district/showcase'+(own?'':'?id='+key)).then(data=>{
  if(current===state&&start===token()&&identity.isConnected&&data.owner&&(own?data.mine:+key===data.owner)){
   state.remove=createProfile(page,identity,data,own)
   if(!own&&!data.mine&&start)import('./studio/visit.js').then(m=>m.visit('profile',data.owner)).catch(()=>{})
  }
 }).catch(()=>{}) // The standard profile stays usable if the showcase cannot load.
}
let scheduled=false
new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount()})}}).observe(document.body,{childList:true,subtree:true})
mount()
