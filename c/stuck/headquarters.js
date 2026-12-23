import {crosspost} from '/crosspost.js'
export function headquarters({state,asset,api,route,studio,feed,identity,person,ticker,tell,listed,copy}){
 const {esc:e,token,login}=MF
 const $=s=>document.querySelector(s)
 const root=$('#hq'),sheet=$('#sheet')
 const sandbox=state.data.sandbox
 const endpoint=route+'studio'
 let h,section='Overview',loaded=false,busy=false,rehearsal=false
 const labels=['Overview','Branding','About & links','Announcements','Team','Roadmap','Events','Recruitment','Analytics','Settings']
 const glyph=['home','spark','book','send','person','check','clock','ticket','eye','more','ticket']
 const stage=['Upcoming','In progress','Completed']
 const opts=a=>a.map(s=>`<option>${e(s)}</option>`).join('')
 const button=(action,label,id='',style='soft')=>`<button type="button" class="${style}" data-hq="${action}" data-key="${e(id)}">${e(label)}</button>`
 const submit=label=>`<button class="primary" type="submit">${e(label)}</button>`
 const field=(name,label,v='',max=90,required=false)=>`<label>${e(label)}${max>95?`<textarea name="${name}" maxlength="${max}" ${required?'required':''}>${e(v)}</textarea>`:`<input name="${name}" maxlength="${max}" value="${e(v)}" ${required?'required':''}>`}</label>`
 const date=t=>new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
 const list=kind=>h.entries.filter(x=>x.kind===kind)
 const infoFields=[['mission','Mission'],['ecosystem','Ecosystem'],['partners','Partnerships'],['releases','Coming next']]
 const alias=()=>h.info.alias?.split(':').pop()||''
 const manager=()=>!!state.data?.editor
 const renderInfo=()=>infoFields.map(([key,label])=>h.info[key]?`<article><h3>${label}</h3><p>${e(h.info[key])}</p></article>`:'').join('')
 function cards(kind,edit=false){
  const rows=list(kind)
  if(kind==='Event')rows.sort((x,y)=>(x.starts<Date.now())-(y.starts<Date.now())||x.starts-y.starts)
  return rows.map(x=>{
   const past=kind==='Event'&&x.starts<Date.now()
   const open=past&&!sandbox&&Date.now()<x.starts+3600000
   const attendance=open?(manager()?button('host','Show check-in code',x.id):x.reacted?button('attend','Check in · 25 XP',x.id):''):''
   const history=h.history.filter(a=>a.item===x.id)
   return `<article class="hq-story"><small>${kind==='News'?'TEAM UPDATE':e(x.stage)} · ${date(x.starts||x.created)}${past?(open?' · Started':' · Past'):''}</small><h3>${e(x.title)}</h3><p>${e(x.body)}</p>
   ${kind==='Roadmap'?`<details><summary>Update history</summary>${history.map(a=>`<p>${e(a.stage)} · ${date(a.created)}</p>`).join('')}</details>
   ${edit?stage.map(s=>s===x.stage?'':button('stage',s,x.id+'|'+s)).join(''):''}`:
   `<div class="actions">${past?'':button(kind==='News'?'like':'rsvp',kind==='News'?(x.reacted?'Liked':'Like'):(x.reacted?'Cancel RSVP':'RSVP'),x.id,x.reacted?'dark':'soft')}
   ${attendance}
   ${kind==='Event'&&!sandbox&&!past?'<small>RSVP before the start. Use the host code in the first hour for 25 XP once a day.</small>':''}
   <small>${x.responses} ${kind==='News'?'likes':'going'}</small>
   ${kind==='Event'&&!past?button('calendar','Add to calendar',x.id,'text'):''}</div>`}
   ${edit?button('archive','Archive',x.id,'text'):''}</article>`
  }).join('')||`<p>${kind==='News'?'No team updates yet.':kind==='Event'?'No events scheduled.':'No milestones shared yet.'}</p>`
 }
 function content(tab){
  if(!h)return ''
  if(tab==='Updates')return cards('News')
  if(tab==='Roadmap')return cards('Roadmap')
  if(tab==='Events')return cards('Event')
  return ''
 }
 function jobs(j){
  if(!h||manager()&&!sandbox)return ''
  const a=h.applications.find(a=>a.role===j.title&&a.member===state.data.viewer)
  return a?`<p>Application · ${e(a.state)}</p>${button('withdraw','Withdraw application',a.id,'text')}`:button('apply',sandbox?'Try applying':'Apply with my profile',j.title,'primary')
 }
 function draw(){
  if(!h||!state.data?.manager){root.innerHTML='';return}
  const p=state.profile
  const checks=[!!p.bio,!!(p.website||p.x||p.telegram),!!h.info.mission,!!(p.announcement||list('News').length),!!list('Roadmap').length,!!list('Event').length]
  const percent=Math.round(100*checks.filter(Boolean).length/checks.length)
  const next=['About & links','About & links','About & links','Announcements','Roadmap','Events'][checks.indexOf(false)]
  const nextEvent=list('Event').filter(x=>x.starts>Date.now()).sort((a,b)=>a.starts-b.starts)[0]
  const latest=list('News')[0]
  const intro=`<div class="hq-line"><div><strong>${h.total} ${h.total===1?'member':'members'}</strong> · ${e(h.info.role||'Manager')} <a href="/people/${Number(state.data.manager.id)}">@${e(state.data.manager.handle)}</a></div>${button('membership',h.member?'Joined':'Join community','',h.member?'soft':'primary')}</div>`
  let work=''
  if(manager()){
   const nav=labels.map((name,i)=>`<button type="button" data-hq="section" data-key="${i}" aria-pressed="${section===name}">${e(name)}</button>`).join('')
   const tab=section
   if(tab==='Overview'){
    work=`<div class="hq-summary"><div><small>PROFILE COMPLETION</small><strong>${percent}%</strong><progress value="${percent}" max="100"></progress></div><div><small>MEMBERS</small><strong>${h.total}</strong></div><div><small>APPLICATIONS</small><strong>${h.applications.length}</strong></div></div>
    <div class="actions">${next?button('section','Next · '+next,labels.indexOf(next),'primary'):''}${button('edit','Edit profile','all')}${button('membership','Community passport')}</div>
    <div class="hq-grid">${labels.slice(1).map((l,i)=>`<button data-hq="section" data-key="${i+1}"><i class="mi mi-${glyph[i+1]}" aria-hidden="true"></i>${e(l)}</button>`).join('')}</div>
    ${sandbox&&h.member?.visible?`<div class="hq-sample"><small>PRIVATE PASSPORT PREVIEW</small><b>${e(ticker)}</b> · ${e(h.info.role||'Manager')}</div>`:''}
    ${sandbox?'<p>Everything here stays in your test studio. Try joining, applying or accepting a practice invitation.</p>':''}`
   }
   if(tab==='Branding')work=`<p>Customize your banner, logo and accent color.</p>${button('edit','Edit branding','brand','primary')}`
   if(tab==='About & links')work=`${button('edit','Edit bio & links','about','primary')}<form data-hq-form="info">${infoFields.map(([k,l])=>field(k,l,h.info[k],360)).join('')}${submit('Save project details')}</form>`
   if(tab==='Team')work=person(state.data.manager,h.info.role||'Community manager')+state.data.members.filter(x=>x.accepted).map(x=>person(x,x.role)).join('')+(sandbox?
    (h.demo?`<p>Practice teammate · ${e(h.demo.role)} · ${h.demo.accepted?'Accepted':'Invited'}</p>${h.demo.accepted?'':button('accept','Accept as teammate')}${button('remove','Remove practice teammate','','text')}`:`<form data-hq-form="demo">${field('role','Practice teammate role','Designer',50,true)}<small>Try invitation and acceptance privately. No invitation will be sent.</small>${submit('Create practice invite')}</form>`):button('team','Manage invitations','','primary'))
   if(['Announcements','Roadmap','Events'].includes(tab)){
    const kind=tab==='Announcements'?'News':tab==='Events'?'Event':'Roadmap'
    work=`${kind==='News'?button('edit','Edit pinned note','pin'):''}
    ${kind==='Event'?(sandbox?`<p>Test the team broadcast card privately. Camera and streaming stay off.</p>${button('rehearse',rehearsal?'End rehearsal':'Preview team livestream')}${rehearsal?`<div class="hq-sample"><small>PRIVATE PREVIEW · TEAM LIVE</small>${e(ticker)} · ${e(list('Event').find(x=>x.stage==='Livestream')?.title||'Community livestream')}</div>`:''}`:`<p>Include ${e(ticker)} in the stream title to feature your team broadcast here.</p><a class="primary" href="/creator-studio/">Open Creator Studio</a>`):''}
    <form data-hq-form="create"><input type="hidden" name="kind" value="${kind}">
    ${field('title',kind==='News'?'Headline':kind==='Event'?'Event name':'Milestone','',90,true)}
    ${kind==='Event'?`<label>Format<select name="stage">${opts(['AMA','Livestream','Meeting','Tournament','Launch','Watch party'])}</select></label><label>Start · your local time<input name="starts" type="datetime-local" required></label>`:''}
    ${field('body','Details','',640)}<div class="hq-sample" hidden></div>
    ${sandbox?'':'<label class="check"><input type="checkbox" name="shareFloor"> Also post the title and community link publicly on my Floor profile</label>'}
    ${submit(sandbox?'Save private '+(kind==='News'?'update':kind==='Event'?'event':'milestone'):kind==='News'?'Publish to community & Floor':kind==='Event'?'Schedule event':'Add milestone')}</form>
    ${sandbox&&kind==='News'?'<small>Floor preview · only you can see these updates</small>':''}${cards(kind,true)}`
   }
   if(tab==='Recruitment')work=`${button('edit','Manage open roles','jobs','primary')}${p.jobs.map(j=>`<article><h3>${e(j.title)}</h3><p>${e(j.details)}</p>${jobs(j)}</article>`).join('')}
    <h3>Applications</h3>${h.applications.map(a=>`<article><a href="/people/${a.member}">@${e(a.handle)}</a> · ${e(a.role)} · ${e(a.state)}<p>${e(a.note)}</p>${['Shortlisted','Accepted','Declined'].filter(s=>s!==a.state).map(s=>button('decision',s,a.id+'|'+s)).join('')}</article>`).join('')||'<p>No applications yet.</p>'}`
   if(tab==='Analytics'){
    const stat=k=>h.stats.find(x=>x.kind===k)?.total||0
    work=`<h3>Last 7 days</h3><div class="hq-summary">${[['visit','Visits'],['growth','New members'],['returning','Returning'],['link','Link clicks']].map(([k,l])=>`<div><small>${l}</small><strong>${stat(k)}</strong></div>`).join('')}<div><small>Ticker mentions</small><strong>${state.data.editor.stats.mentions}</strong></div></div>
    <small>Signed-in visits only. Returning visitors came on multiple UTC days. Mentions can include other contracts with the same ticker.</small>
    <h3>Current engagement</h3><p>${stat('like')} likes · ${stat('rsvp')} RSVPs</p>
    <h3>Top contributors</h3>${h.contributors.map(c=>`<p>@${e(c.handle)} · ${c.total} interactions</p>`).join('')||'<p>Likes and RSVPs from public profiles will appear here.</p>'}`
   }
   if(tab==='Settings')work=`<form data-hq-form="info">${field('role','Your project role',h.info.role||'Manager',50,true)}
    ${field('alias','Custom address · maxifriends.com/c/',alias(),32)}<small>3–32 letters, digits or hyphens. ${sandbox?'This is a preview only. No public address will be reserved.':'Your original market link will still work.'}</small>${submit('Save settings')}</form>
    ${alias()?`<p>maxifriends.com/c/${e(alias())}/</p>`:''}${button('copy','Copy community link')}`
   work=`<section class="hq-work"><header><div><small>${sandbox?'PRIVATE TEST':'MANAGER'} / ${e(ticker)}</small><h2>Community Studio</h2></div>${button('preview','Preview')}</header>
   <nav aria-label="Studio tools">${nav}</nav><div class="hq-pane"><h3>${e(section)}</h3>${work}</div></section>`
  }
  root.innerHTML=work+`<section class="panel hq-public">${intro}${latest?`<button class="hq-highlight" data-hq="Updates"><small>TEAM UPDATE</small>${e(latest.title)} <i class="mi mi-next" aria-hidden="true"></i></button>`:''}${nextEvent?`<button class="hq-highlight" data-hq="Events"><small>NEXT EVENT · ${date(nextEvent.starts)}</small>${e(nextEvent.title)} <i class="mi mi-next" aria-hidden="true"></i></button>`:''}</section>`
  const selected=root.querySelector('[aria-pressed=true]')
  if(selected)selected.parentElement.scrollLeft=Math.max(0,selected.offsetLeft-20)
  $('#about .hq-info')?.remove()
  $('#about').insertAdjacentHTML('beforeend','<div class="hq-info">'+renderInfo()+'</div>')
 }
 function redraw(){draw();feed()}
 async function refresh(){
  if(!state.data?.manager){h=null;draw();return}
  try{
   h=await api(endpoint)
   redraw()
   if(!loaded&&token())api(endpoint,{hub:h.hub,action:'visit'}).catch(()=>{})
   loaded=true
  }catch(err){h=null;root.innerHTML=`<p>${e(err.message)}</p>${button('retry','Retry studio')}`}
 }
 const send=async(action,extra={})=>{
  const {shareFloor,...data}=extra,session=token()
  await api(endpoint,{...data,action,hub:h.hub})
  let message=sandbox?'Private test saved':'Saved'
  if(action==='create'&&shareFloor&&!sandbox){
   try{
    await crosspost(api,{...data,sandbox,asset:asset.assetKey,ticker,stuck:route==='/token/stuck/'},session,token)
    message='Saved and posted to the Floor'
   }catch{message='Community saved. Could not confirm the Floor post. Check your profile.'}
  }
  if(sheet.open)sheet.close()
  await refresh()
  tell(message)
 }
 const requireLogin=()=>{if(!token()){login();return true}}
 function calendar(x){
  const stamp=n=>new Date(n).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
  const text=x.title.replace(/[\\,;]/g,'\\$&').replace(/[\r\n]/g,' ')
  const file=new Blob([['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Maxi Friends//HQ//EN','BEGIN:VEVENT','UID:'+h.hub+'-'+x.id+'@maxifriends.com','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(x.starts),'SUMMARY:'+text,'END:VEVENT','END:VCALENDAR',''].join('\r\n')],{type:'text/calendar'})
  const a=document.createElement('a');a.download='maxi-event.ics';a.href=URL.createObjectURL(file);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 async function act(b){
  const action=b.dataset.hq,k=b.dataset.key||'', [n,s]=k.split('|'),item=Number(n)
  if(action==='retry')return refresh()
  if(action==='section'){section=labels[item];draw();if(root.getBoundingClientRect().top<0)root.scrollIntoView({block:'start'});if(section==='Analytics')await refresh();return}
  if(action==='preview'){
   const p=state.profile
   return studio.show('Page preview',`<div class="preview"><img class="cover" alt="" src="${e(p.banner||listed.banner)}"><img class="avatar" alt="" id="logo" src="${e(p.logo||listed.logo)}"></div><h2>${e(asset.name)}</h2><p>${e(p.bio)}</p><strong>${e(p.announcement)}</strong>${renderInfo()}<h3>Updates</h3>${cards('News')}<h3>Roadmap</h3>${cards('Roadmap')}<h3>Events</h3>${cards('Event')}`)
  }
  if(action==='edit')return studio.edit(k)
  if(action==='rehearse'&&sandbox){rehearsal=!rehearsal;draw();return}
  if(action==='team')return studio.team()
  if(action==='Events'||action==='Updates'){state.tab=action;feed();$('#tabs').scrollIntoView({block:'center'});return}
  if(action==='calendar')return calendar(h.entries.find(x=>x.id===item))
  if(action==='copy')return copy(location.origin+(alias()&&!sandbox?'/c/'+alias()+'/':asset.symbol==='STUCK'&&route==='/token/stuck/'?'/c/stuck/':'/c/token/?asset='+encodeURIComponent(asset.assetKey)))
  if(requireLogin())return
  if(action==='host'){
   const r=await api('/shift/attendance',{action,item,hub:h.hub})
   return studio.show('Event check-in','<p>Give attendees this code during your event.</p><h2>'+e(r.code)+'</h2><p>Expires at '+e(date(r.expires))+'. Reopen for a new code after it expires.</p>')
  }
  if(action==='attend')return studio.show('Event check-in','<form data-hq-form="attendance"><input type="hidden" name="item" value="'+item+'"><label>Host code<input name="code" required maxlength="8" autocomplete="off" autocapitalize="characters"></label><p>25 XP for your first event today. Eligible members also earn activity Bucks within the daily limit.</p>'+submit('Check in')+'</form>')
  if(action==='membership')return studio.show('Community passport',`<form data-hq-form="follow"><h3>${e(ticker)} · ${e(manager()?h.info.role||'Manager':state.data.members.find(m=>m.accepted&&m.id===state.data.viewer)?.role||'Member')}</h3>
   <p>${sandbox?'Preview membership on the Studio overview. Nothing appears on your public profile or Floor.':'Get team updates on your Floor. Your likes and RSVPs can appear in manager analytics.'}</p>
   <label class="check"><input type="checkbox" name="visible" ${h.member?.visible?'checked':''}> Show on my ${sandbox?'test passport':'public profile'}</label>
   ${submit(h.member?'Save visibility':'Join community')}${h.member?button('unfollow','Leave community','','text'):''}</form>`)
  if(action==='apply')return studio.show('Apply for '+k,`<form data-hq-form="apply"><input type="hidden" name="role" value="${e(k)}"><p>Share your public profile and note with the manager. ${sandbox?'Only you will see this test application.':''}</p>${field('note','Why are you interested?','',500,true)}${submit('Send application')}</form>`)
  if(action==='unfollow')return send('follow',{enabled:false})
  if(action==='accept'||action==='remove')return send('demo',{accept:action==='accept',remove:action==='remove'})
  if(action==='stage')return send(action,{item,stage:s})
  if(action==='decision')return send('decide',{item,state:s})
  if(action==='archive'||action==='withdraw'){if(confirm(action==='archive'?'Archive this entry?':'Withdraw this application?'))await send(action,{item});return}
  if(action==='like'||action==='rsvp')return send(action,{item,enabled:!h.entries.find(x=>x.id===item).reacted})
 }
 async function guard(fn){
  if(busy)return
  busy=true
  try{await fn()}catch(err){if(sheet.open)$('#error').textContent=err.message;else tell(err.message)}finally{busy=false}
 }
 document.addEventListener('click',ev=>{
  if(ev.target.closest('#about .links a')&&token()&&h)api(endpoint,{action:'link',hub:h.hub}).catch(()=>{})
  const b=ev.target.closest('[data-hq]')
  if(b){ev.preventDefault();ev.stopPropagation();guard(()=>act(b))}
 },true)
 document.addEventListener('submit',ev=>{
  const f=ev.target,action=f.dataset.hqForm
  if(!action)return
  ev.preventDefault();ev.stopPropagation()
  const values=Object.fromEntries(new FormData(f))
  if(action==='attendance')return guard(async()=>{
   const result=await api('/shift/attendance',{action:'attend',hub:h.hub,item:Number(values.item),code:values.code})
   sheet.close();tell(result.credited?'Checked in · +25 XP':'Attendance reward already claimed for this event or day.')
  })
  if(action==='follow')Object.assign(values,{visible:!!values.visible,enabled:true})
  if(values.starts)values.starts=new Date(values.starts).valueOf()
  guard(()=>send(action,action==='info'?{...h.info,alias:alias(),...values}:values))
 },true)
 // Keep the check-in action current for visitors who arrive before the start.
 let clock=Date.now()
 setInterval(()=>{
  const now=Date.now()
  if(!document.hidden&&h){
   if(list('Event').some(x=>[x.starts,x.starts+3600000].some(t=>clock<=t&&t<now))){
    if(state.tab==='Events')feed()
    if(section==='Events'&&!root.querySelector('form input[name=title]')?.value)draw()
   }
   clock=now
  }
 },15000)
 root.oninput=ev=>{
  const f=ev.target.form,preview=f?.querySelector('.hq-sample')
  if(preview){preview.hidden=false;preview.textContent=ticker+' · '+f.elements.title.value+'\n'+f.elements.body.value}
 }
 return {refresh,draw,content,jobs,role:()=>h?.info.role,practice:()=>h?.demo?.accepted?`<p>Practice teammate · ${e(h.demo.role)}</p>`:'',url:()=>h&&alias()&&!sandbox?location.origin+'/c/'+alias()+'/':''}
}
