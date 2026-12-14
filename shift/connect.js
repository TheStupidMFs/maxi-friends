(()=>{
 const {api,token,esc:e}=window.MF
 const $=s=>document.querySelector(s)
 const date=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date())
 let session,until=0,data
 function status(){
  if(!token())return Promise.resolve(null)
  if(session!==token()||Date.now()>until){
   session=token();until=Date.now()+60000
   data=api('/shift/state').catch(()=>null)
  }
  return data
 }
 function link(url,title){return '<a href="'+url+'">'+e(title)+'</a>'}
 function external(url,title){
  if(!url||!/^https:\/\//i.test(url))return ''
  try{return '<a target="_blank" rel="noreferrer noopener" href="'+e(new URL(url).href)+'">'+e(title)+' ↗</a>'}catch{return ''}
 }
 function section(title,body){return body?'<section><small>'+e(title)+'</small><p>'+body+'</p></section>':''}
 function publish(d){
  const p=d.profile||{}
  const items={
   specialty:section('MAXI of',e(p.specialty)),
   open:section('Open to',e(p.open)),
   project:section('Selected work',[e(p.project),external(p.url,'Portfolio')].filter(Boolean).join(' · ')),
   experience:section('Experience · self-reported',e(p.experience)),
   goal:section('What’s next',e(p.goal))
  }
  const order=p.preset==='Creator'?['project','specialty','open','experience','goal']:p.preset==='Social'?['open','goal','specialty','project','experience']:['specialty','experience','project','open','goal']
  return order.map(k=>items[k]).join('')+d.businesses.map(b=>'<article class="shift-shop '+e(b.theme)+'">'+(b.logo?'<img width="72" height="72" alt="" src="'+e(b.logo)+'">':'')+'<small>'+e(b.category)+'</small><h3>'+e(b.name)+'</h3><p>'+e(b.description)+'</p>'+external(b.url,'Visit website')+'</article>').join('')+d.credits.map(r=>section('Confirmed collaboration · '+r.skill,'<strong>'+e(r.project)+'</strong><br>'+e(r.body)+'<br>'+link('/people/'+r.author,r.name))).join('')
 }
 function recommend(zone,id){
  zone.insertAdjacentHTML('beforeend','<details><summary>Credit a collaborator</summary><form><input name="project" maxlength="90" placeholder="Project you worked on together" required><input name="skill" maxlength="48" placeholder="Skill you endorse" required><textarea name="note" maxlength="240" placeholder="What did they contribute?" required></textarea><p>They can publish this on their public profile with your name.</p><button>Send for approval</button><output></output></form></details>')
  const f=zone.querySelector('form')
  f.onsubmit=async ev=>{
   ev.preventDefault()
   const b=f.querySelector('button')
   b.disabled=true
   try{
    await api('/shift/credit',{peer:id,...Object.fromEntries(new FormData(f))})
    f.textContent='Sent for approval.'
   }catch(err){f.querySelector('output').textContent=err.message;b.disabled=false}
  }
 }
 function mount(){
  if(location.pathname.replace(/\/$/,'')==='/clock-in'&&token()){location.replace('/shift/');return}
  const floor=$('.floor-main .floor-tabs')
  if(floor&&!$('.floor-main .shift-banner')){
   const banner=document.createElement('a')
   banner.className='shift-banner';banner.href='/shift/'
   banner.innerHTML='<i aria-hidden="true"></i><div><b>MAXI HQ · Morning Shift</b><span>Clock in for your daily briefing</span></div><strong>Open →</strong>'
   floor.after(banner)
   status().then(d=>{
    if(!d||!banner.isConnected)return
    banner.querySelector('span').textContent=d.active?'Report ready · '+d.streak+' day streak':'Clock in for your daily briefing'
    banner.querySelector('strong').textContent=d.active?'Open HQ →':'Clock in →'
   })
  }
  if(floor&&$('.shift-banner')&&!$('.district-shortcut')){
   $('.shift-banner').insertAdjacentHTML('afterend','<a href="/district/" class="district-shortcut" style="display:flex;justify-content:space-between;padding:12px 16px;background:#fff9e6;color:#202237;font-size:13px"><b>The District</b> Studios, projects & meetups →</a>')
  }
  const shortcut=$('.district-shortcut')
  if(shortcut&&token()&&shortcut.dataset.checked!=='yes'){
   shortcut.dataset.checked='yes'
   api('/district/pending').then(({total})=>{
    if(total&&shortcut.isConnected){
     shortcut.href='/district/#projects'
     shortcut.innerHTML='<b>The District</b> '+Number(total)+' new project request'+(total===1?'':'s')+' →'
    }
   }).catch(()=>{})
  }
  const work=$('.work-direct')
  if(work&&!work.querySelector('.district-work'))work.insertAdjacentHTML('beforeend','<a class="district-work" href="/district/#projects">Project requests &amp; completed work →</a>')
  const page=$('.profile-page'),identity=page?.querySelector('.profile-identity')
  if(!identity)return
  const own=page.classList.contains('own-profile')
  const key=own?'self':location.pathname.match(/^\/people\/(\d+)/)?.[1]
  const old=page.querySelector('.shift-cv')
  if(!key||old?.dataset.key===key)return
  old?.remove()
  const zone=document.createElement('div')
  zone.className='shift-cv';zone.dataset.key=key;identity.after(zone)
  if(own)zone.innerHTML='<div class="shift-links">'+link('/shift/#resume','Edit résumé')+link('/shift/#membership','Membership')+link('/shift/','My desk')+link('/district/#projects','Projects')+'</div>'
  Promise.resolve(own?status():null).then(d=>{
   const id=own?d?.person.id:Number(key)
   if(!id)return
   return api('/shift/profile?id='+id).then(r=>{
    if(!zone.isConnected)return
    zone.insertAdjacentHTML('beforeend',publish(r))
    if(!own&&token())recommend(zone,id)
    const member=id
    return api('/district/history?id='+member).then(x=>{
      if(!zone.isConnected)return
      const actions=(x.home?link('/play/?space=h'+member,'Visit '+x.home):'')+(own?link('/district/#space','My space'):link('/district/?pitch='+member,'Pitch a project'))
      zone.insertAdjacentHTML('afterbegin','<div class="shift-links">'+actions+'</div>'+x.jobs.map(item=>section('Completed on MAXI Work',e(item.title)+' · '+link('/people/'+item.peer,item.name))).join('')+x.history.map(item=>section('Both members confirmed · '+item.kind,e(item.title)+' · '+link('/people/'+item.peer,item.name))).join(''))
    })
   })
  }).catch(()=>{})
 }
 document.addEventListener('click',ev=>{
  if(ev.target.closest('.clock-button')&&token()){
   ev.preventDefault();ev.stopPropagation();location.assign('/shift/')
  }
 },true)
 let pending=false
 new MutationObserver(()=>{if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;mount()})}}).observe(document.body,{childList:true,subtree:true})
 mount()
})()
