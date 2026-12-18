const {esc:e}=window.MF
const $=s=>document.querySelector(s)
const field=(label,name,value='',max=120,opt='')=>`<label>${e(label)}<input name="${name}" maxlength="${max}" value="${e(value)}" ${opt}></label>`
const area=(label,name,value,max,opt='')=>`<label>${e(label)}<textarea name="${name}" maxlength="${max}" ${opt}>${e(value)}</textarea></label>`
const submit=(label,style='primary')=>`<button class="${style}" type="submit">${label}</button>`
const out='target="_blank" rel="noopener noreferrer"'
const when=ms=>new Date(ms).toLocaleString()
async function jpeg(file,banner){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000)throw Error('Choose a JPG, PNG or WebP under 8 MB.')
  const bitmap=await createImageBitmap(file)
  try{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    const ratio=banner?3:1,h=Math.min(bitmap.width/ratio,bitmap.height),w=h*ratio
    canvas.width=banner?1200:300
    canvas.height=banner?400:300
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,(bitmap.width-w)/2,(bitmap.height-h)/2,w,h,0,0,canvas.width,canvas.height)
    for(const quality of [.9,.76,.6,.44,.3]){
      const src=canvas.toDataURL('image/jpeg',quality)
      if(src.length<(banner?260000:60000))return src
    }
    throw Error('That image is too detailed. Choose a smaller file.')
  }finally{bitmap.close()}
}

export function controls({state,api,route,reload,button,person,copy,tell,listed}){
  const sheet=$('#sheet'),body=$('#sheet-content'),error=$('#error')
  const request=(name,data)=>api(route+name,data)
  async function sync(){
    await reload()
    if(state.failed){
      sheet.close()
      tell('Request saved. Refresh to see your changes.')
      return false
    }
    return true
  }
  let busy=false,images={},generation=0
  function show(title,html){
    generation++
    error.textContent=''
    $('#heading').textContent=title
    body.innerHTML=html
    if(!sheet.open)sheet.showModal()
    sheet.scrollTop=0
  }
  function claim(){
    const a=state.data.application
    if(a?.state==='pending'){
      show('Claim under review',`<p>Maxi Friends will check the public code and project account. Keep the proof visible until the review is complete.</p>
        <a ${out} href="${e(a.proof)}">View submitted proof</a>
        <p>Check Notifications for the decision.</p>${button('withdraw','Withdraw request')}`)
    }else if(a?.state==='draft'){
      show('Confirm project access',`<p>1. Publish this code with your Maxi username on the listed <a href="${listed.x}" ${out}>X account</a>, <a href="${listed.telegram}" ${out}>Telegram channel</a> or <a href="${listed.website}" ${out}>project page</a>.</p>
        <div class="proof hub-row"><code>${e(a.code)}</code>${button('code','Copy')}</div>
        <small>Submit by ${when(a.created+604800000)}. Never share private keys or sign a wallet transaction.</small>
        <p>2. Paste the public post link or project page below. A Maxi Friends manager will review it.</p>
        <form data-form="submit">${field('Your project role','role','',80,'required minlength="2" placeholder="Community lead"')}
          ${field('Public proof link','proof','',300,'type="url" placeholder="https://…" required')}
          ${field('Email for updates (optional)','email','',254,'type="email" autocomplete="email"')}
          <p>Confirm by email to get claim updates for 90 days. Turn them off anytime.</p>
          <div class="actions">${submit('Send for review')}${button('withdraw','Cancel claim')}</div></form>`)
    }else{
      show('Claim $STUCK',`${a?.reason?'<p class="proof">'+e(a.reason)+'</p>':''}
        <p>Represent Stuck to 5M? Use your public Maxi profile to request editing access.</p>
        <ol><li>Generate a one-time code for your account.</li><li>Post the code on a listed project channel.</li><li>Send the link to Maxi Friends for review.</li></ol>
        <p>Once approved, you’ll be listed as manager and can update the branding, pin announcements, invite teammates and list open roles.</p>
        <div class="proof"><b>Free pilot · No payment required</b><p>Planned pricing is $49.99 for activation and $9.99/month for optional Community Pro. No subscription starts here.</p></div>
        ${state.data.viewer?button('start','Generate code','primary'):button('login','Sign in to claim','primary')}`)
    }
  }
  const job=(j={})=>`<fieldset>${field('Role title','title',j.title,60,'required minlength="2"')}${area('What you need','details',j.details,220,'required minlength="3"')}${button('delete','Remove role','text')}</fieldset>`
  function edit(){
    const p=state.profile
    images={logo:p.logo||'',banner:p.banner||''}
    for(const k of ['logo','banner'])if(images[k]===listed[k])images[k]=''
    const picture=(key,label)=>`<label>${label}<input type="file" data-photo="${key}" accept="image/webp,image/png,image/jpeg"></label>`
    show('Edit community',`<form data-form="publish">
      <div class="preview"><img class="cover" id="banner" referrerpolicy="no-referrer" alt="" src="${e(images.banner||listed.banner)}">
      <img class="avatar" id="logo" referrerpolicy="no-referrer" alt="" src="${e(images.logo||listed.logo)}"></div>
      ${picture('banner','Banner · 3:1') }${picture('logo','Logo · square')}
      ${button('resetImages','Restore listing images','text')}
      <label>Accent color<select name="theme">${['blue','teal','plum','ink'].map(t=>`<option ${t===p.theme?'selected':''} value="${t}">${t[0].toUpperCase()+t.slice(1)}</option>`).join('')}</select></label>
      ${area('About the project','bio',p.bio,280,'required placeholder="What is your community building?"')}
      ${area('Pinned announcement','announcement',p.announcement,480,'placeholder="Clear this field to unpin"')}
      <h3>Project links</h3><small>Use full HTTPS links. Remove a link by clearing the field.</small>
      ${field('Website','website',p.website,300,'type="url"')}${field('X profile','x',p.x,300,'type="url"')}${field('Telegram','telegram',p.telegram,300,'type="url"')}
      <h3>Open roles</h3><small>List up to three roles. Interested people will be directed to your profile.</small>
      <div id="jobs">${p.jobs.map(job).join('')}</div>${button('add','+ Add role')}
      <div class="publish">${submit('Publish changes')}</div>
    </form>`)
    $('#sheet [data-action="add"]').hidden=p.jobs.length>=3
  }
  function team(){
    show('Project team',`<p>Invite public Maxi profiles. Members must accept before they appear. Only the manager can edit this page.</p>
      <form data-form="invite">${field('Maxi username','handle','',32,'required placeholder="@username"')}
      ${field('Team role','role','',50,'required placeholder="Designer"')}${submit('Send invitation')}</form>
      ${person(state.data.manager,'Community manager')}
      ${state.data.members.map(m=>`<div class="hub-row">${person(m,m.role+(m.accepted?'':' · Invited'))}${button('remove',m.accepted?'Remove':'Cancel','text',m.id)}</div>`).join('')}`)
  }
  async function review(){
    show('Community claims','<p>Loading manager queue…</p>')
    const rev=generation
    try{
      const {items}=await request('queue')
      if(rev!==generation||!sheet.open)return
      show('Community claims',`<p>Stuck to 5M · Solana · $STUCK</p>
        <p>Check the post author against the <a href="${listed.x}" ${out}>listed X</a>, <a href="${listed.telegram}" ${out}>Telegram</a> or <a href="${listed.website}" ${out}>website</a>. Confirm the exact code and the applicant’s Maxi username.</p>`+
        (items.length?items.map(c=>`<form data-form="review" data-record="${c.id}">
          <small>${c.state==='approved'?'CURRENT MANAGER':'PENDING'} · ${when(c.submitted)}</small>
          ${person({...c,id:c.applicant},'@'+(c.handle||'')+' · '+c.role)}
          <a href="${e(c.proof)}" ${out}>Inspect proof</a>
          ${c.state==='pending'?`<div class="proof"><code>${e(c.code)}</code></div>
          <label class="check"><input type="checkbox" name="checked"> I confirmed the code, username and channel.</label>
          <button type="submit" class="primary" name="approved" value="${e(c.code)}">Approve manager</button>`:''}
          ${field(c.state==='pending'?'Reason for declining':'Reason for removing access','reason','',200)}
          <button type="submit" class="soft" name="${c.state==='pending'?'declined':'revoked'}">${c.state==='pending'?'Decline request':'Revoke access and reset profile'}</button>
        </form>`).join(''):'<p>No claims to review.</p>'))
    }catch(err){error.textContent=err.message}
  }
  async function run(task){
    if(busy)return
    busy=true
    error.textContent=''
    body.inert=true
    try{await task()}
    catch(err){error.textContent=err.message||'Please try again.'}
    finally{body.inert=false;busy=false}
  }
  sheet.oncancel=event=>{if(busy)event.preventDefault()}
  sheet.onchange=event=>{
    const input=event.target,key=input.dataset.photo
    if(!key||!input.files.length)return
    run(async()=>{
      try{images[key]=await jpeg(input.files[0],key==='banner');$('#'+key).src=images[key]}
      finally{input.value=''}
    })
  }
  sheet.onclick=event=>{
    const b=event.target.closest('[data-action]')
    if(!b||busy)return
    const {action,id}=b.dataset
    if(action==='dismiss'){sheet.close();return}
    if(action==='login'){
      sheet.close()
      history.replaceState(null,'','/c/stuck/?claim=1')
      sessionStorage.setItem('maxi.auth.return','/c/stuck/?claim=1')
      MF.login()
      return
    }
    if(action==='code'){copy(state.data.application.code).then(()=>b.textContent='Copied');return}
    if(action==='resetImages'){
      for(const k of ['logo','banner']){images[k]='';$('#'+k).src=listed[k]}
      return
    }
    if(action==='add'||action==='delete'){
      if(action==='delete')b.closest('fieldset').remove()
      else if($('#jobs').children.length<3)$('#jobs').insertAdjacentHTML('beforeend',job())
      $('#sheet [data-action="add"]').hidden=$('#jobs').children.length>=3
      return
    }
    run(async()=>{
      if(action==='start'){await request('start',{});if(await sync())claim()}
      if(action==='withdraw'&&confirm('Withdraw this request?')){
        await request('withdraw',{id:state.data.application.id});await reload();sheet.close();tell('Request withdrawn')
      }
      if(action==='remove'&&confirm('Remove this person from the team or cancel their invite?')){
        await request('remove',{claim:state.data.editor.claim,employee:Number(id)});if(await sync())team()
      }
    })
  }
  sheet.onsubmit=event=>{
    event.preventDefault()
    const form=event.target,action=form.dataset.form,fields=Object.fromEntries(new FormData(form))
    const submitter=event.submitter
    run(async()=>{
      if(action==='review'){
        const decision=submitter?.name
        if(decision==='approved'&&!fields.checked)throw Error('Check the project proof before approving.')
        if(decision!=='approved'&&fields.reason.trim().length<3)throw Error('Give the applicant a reason.')
        if(!confirm(decision==='approved'?'Grant editing access and close other claims?':decision==='revoked'?'Remove access and reset the public page?':'Decline this claim?'))return
        await request(action,{decision,checked:!!fields.checked,code:submitter.value,reason:fields.reason,id:Number(form.dataset.record)})
        await reload()
        return review()
      }
      if(action==='submit'){
        const result=await request(action,{...fields,code:state.data.application.code})
        if(await sync()){
          claim()
          if(fields.email)sheet.querySelector('p')?.append(result.requested?' Check your inbox to confirm updates within 24 hours.':' Email updates unavailable. Check your status here.')
        }
        return
      }
      const {claim:claimId,revision}=state.data.editor
      if(action==='invite'){
        await request(action,{...fields,claim:claimId})
        if(await sync())team()
        return
      }
      const jobs=[...form.querySelectorAll('fieldset')].map(f=>({title:f.querySelector('input').value,details:f.querySelector('textarea').value}))
      await request('publish',{claim:claimId,revision,profile:{...fields,...images,jobs}})
      await reload()
      sheet.close()
      tell('Community changes published')
    })
  }
  return {claim,edit,team,review}
}
