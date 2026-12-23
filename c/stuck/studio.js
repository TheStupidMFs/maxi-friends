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

export function controls({state,api,route,home,asset,ticker,generic,reload,button,person,copy,tell,listed}){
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
    const paid=a&&['draft','pending','reserved'].includes(a.state)?a.fee:state.data.paidMode
    const stage=a?.state==='pending'?2:a?.state==='reserved'?3:a?.state==='draft'?1:0
    const steps=`<div class="claim-track" aria-label="Claim progress">${['Start','Proof','Review','Studio'].map((title,i)=>`<span class="${i<=stage?'reached':''}" ${i===stage?'aria-current="step"':''}>${title}</span>`).join('')}</div>`
    const price=paid?'$49.99 once after approval, plus applicable tax':'Free pilot · No payment required'
    const {sandbox,open,tester}=state.data
    const channels=asset.channels?.length?'<p>Listed accounts · '+e(asset.channels.join(' · '))+'</p>':''
    const contract=`<div class="proof"><small>${e(asset.chainId)} · ${e(ticker)}</small><code>${e(asset.tokenAddress)}</code></div>`
    if(a?.state==='reserved'&&['pending_refund','dispute'].includes(a.billing)){
      return show('Editing paused',contract+'<p>'+e(a.reason)+'</p><p>You don’t need to pay again.</p>'+button('status','Refresh status','primary')+'<a href="/support/?topic=Markets">Get help</a>')
    }
    if(!open&&(!a||!['pending','reserved'].includes(a.state))){
      return show('Claim '+ticker,`<div class="claim-offer"><small>COMMUNITY STUDIO</small><strong>$49.99 once</strong>After project approval</div>
        ${contract}<p>Claiming is coming soon. Build your project headquarters with team profiles, announcements on the Floor, a public roadmap, events, applications and private analytics.</p>
        <p>Claims are independent of TKS coverage. Public checkout is closed.</p>
        ${tester?'<a class="primary" href="'+home+'sandbox=1&claim=1">Test community claim</a>':''}`)
    }
    if(sandbox&&stage===0){
      return show('Test claim for '+ticker,steps+(a?.reason?'<p>'+e(a.reason)+'</p>':'')+`<div class="claim-offer"><small>PRIVATE SANDBOX</small><strong>$49.99 once</strong>No real charge</div>${contract}
        <p>Choose a practice approval or have a manager review a real post. Only a Stripe test card is needed. Studio edits stay private.</p>
        ${!state.data.visible||!state.data.handle?'<a href="/profile">Set a public username first</a>':button('start','Generate test code','primary')}`)
    }
    if(state.data.reserved){
      if(a?.state!=='reserved')return show('Claim reserved','<p>Another representative has been approved. Contact support if you believe this is an error.</p><a href="/support/?topic=Markets">Get help</a>')
      return show('Activate '+ticker,steps+contract+(sandbox?'<p class="test-banner">Private sandbox · Use a Stripe test card only.</p>':'')+`${new URLSearchParams(location.search).get('return')==='cancel'?'<p>Checkout canceled. You can resume here.</p>':''}<div class="claim-offer"><small>PROOF APPROVED</small><strong>$49.99 once</strong>Community studio access</div>
        <p>Your spot is reserved. You can edit the page after we verify payment. No recurring charges.</p>
        <p>Stripe shows applicable tax and the final total before you pay. We review refund requests individually.</p>
        <p><a href="/terms/">Terms</a> · <a href="/billing/">Billing and refunds</a></p>
        <div class="actions">${state.data.checkoutReady?button('checkout',sandbox?'Open Stripe test checkout':'Continue to Stripe','primary'):'<p>Checkout is paused. Your reservation is saved.</p>'}
        ${button('status','Check payment status','text')}</div>`)
    }
    if(a?.state==='pending'){
      show('Claim under review',steps+`<div class="proof"><b>${e(a.role)}</b><small>Submitted ${when(a.submitted)}</small><small>${price}</small></div><p>Maxi Friends will check the public code and project account. Keep the proof visible until the review is complete.</p>
        <a ${out} href="${e(a.proof)}">View submitted proof</a>
        ${sandbox?`<p>Send the review link to a separate Maxi Friends manager. Only a manager can open it. Return here to check the decision.</p>${button('reviewLink','Copy private review link','primary')}${button('refreshProof','Check review status','soft')}`:'<p>Check Notifications for the decision.</p>'}${button('withdraw','Withdraw request')}`)
    }else if(a?.state==='draft'){
      show('Confirm project access',steps+contract+(sandbox?`<p>Practice privately without posting or paying real money.</p>${button('simulate','Simulate approval','soft')}<h3>Request a real proof review</h3><p>Your social post will be public. Only your test claim will be reviewed.</p>`:'')+`<small>${price}</small><p>1. Post this code, your Maxi username and contract on the project’s official X or Telegram channel${generic?'':' or the listed project website'}. Use the account linked to this exact contract.</p>${channels}
        <div class="proof hub-row"><code>${e(a.code)}</code>${button('code','Copy code','text')}</div>
        ${state.data.handle?button('proofPost','Copy ready-to-post message','primary'):''}
        <small>Submit by ${when(a.created+604800000)}. Never share private keys or sign a wallet transaction.</small>
        <p>2. Paste the public post link below. A Maxi Friends manager will review it.</p>
        <form data-form="submit">${field('Your project role','role','',80,'required minlength="2" placeholder="Community lead"')}
          ${field('Public proof link','proof','',300,'type="url" placeholder="https://…" required')}
          ${sandbox?'':field('Email for updates (optional)','email','',254,'type="email" autocomplete="email"')}
          ${sandbox?'<p>Only a Maxi Friends manager can review this test. It won’t change the public listing.</p>':'<p>Confirm by email to get claim updates for 90 days. Turn them off anytime.</p>'}
          <div class="actions">${submit('Send for review')}${button('withdraw','Cancel claim')}</div></form>`)
    }else{
      show('Claim '+ticker,steps+contract+`${a?.reason?'<p class="proof">'+e(a.reason)+'</p>':''}
        <div class="claim-offer"><small>${e(asset.name)} · ${e(asset.chainId)}</small><strong>Make this page yours.</strong>${price}</div>
        <p>Represent the project? Confirm access through your public Maxi profile.</p>
        <ol><li>Generate a one-time code for your account.</li><li>Post the code on a listed project channel.</li><li>Send the link to Maxi Friends for review.</li></ol>
        <p>Once approved, you’ll be listed as manager and can update the branding, pin announcements, invite teammates and list open roles.</p>
        <maxi-coverage></maxi-coverage>
        <small>Claiming grants page access only. It does not verify the token or grant access to funds.</small>
        <div class="claim-next">
        ${state.data.viewer&&(!state.data.visible||!state.data.handle)?'<a href="/profile">Set a username and make your profile public to continue</a>':state.data.viewer?button('start','Generate code','primary'):button('login','Sign in to claim','primary')}</div>`)
    }
  }
  const job=(j={})=>`<fieldset>${field('Role title','title',j.title,60,'required minlength="2"')}${area('What you need','details',j.details,220,'required minlength="3"')}${button('delete','Remove role','text')}</fieldset>`
  function edit(section='all'){
    const p=state.profile
    images={logo:p.logo||'',banner:p.banner||''}
    for(const k of ['logo','banner'])if(images[k]===listed[k])images[k]=''
    const picture=(key,label)=>`<label>${label}<input type="file" data-photo="${key}" accept="image/webp,image/png,image/jpeg"></label>`
    show('Edit community',`<form data-form="publish">
      <div data-part="brand"><div class="preview"><img class="cover" id="banner" referrerpolicy="no-referrer" alt="" src="${e(images.banner||listed.banner)}">
      <img class="avatar" id="logo" referrerpolicy="no-referrer" alt="" src="${e(images.logo||listed.logo)}"></div>
      ${picture('banner','Banner · 3:1') }${picture('logo','Logo · square')}
      ${button('resetImages','Restore listing images','text')}
      <label>Accent color<select name="theme">${['blue','teal','plum','ink'].map(t=>`<option ${t===p.theme?'selected':''} value="${t}">${t[0].toUpperCase()+t.slice(1)}</option>`).join('')}</select></label></div>
      <div data-part="about">${area('About the project','bio',p.bio,280,'placeholder="What is your community building?"')}
      </div><div data-part="pin">${area('Pinned announcement','announcement',p.announcement,480,'placeholder="Clear this field to unpin"')}
      </div><div data-part="about"><h3>Project links</h3><small>Use full HTTPS links. Remove a link by clearing the field.</small>
      ${field('Website','website',p.website,300,'type="url"')}${field('X profile','x',p.x,300,'type="url"')}${field('Telegram','telegram',p.telegram,300,'type="url"')}
      </div><div data-part="jobs"><h3>Open roles</h3><small>List up to three roles. Review applications in Recruitment.</small>
      <div id="jobs">${p.jobs.map(job).join('')}</div>${button('add','+ Add role')}</div><div class="hq-sample" hidden></div>
      <div class="publish">${submit(state.data.sandbox?'Save private test':'Publish changes')}</div>
    </form>`)
    for(const block of body.querySelectorAll('[data-part]'))block.hidden=section!=='all'&&block.dataset.part!==section
    const form=body.querySelector('form')
    form.oninput=()=>{
      const preview=form.querySelector('.hq-sample')
      preview.hidden=false
      preview.replaceChildren()
      const line=(tag,text)=>{if(!text)return;const el=document.createElement(tag);el.textContent=text;preview.append(el)}
      line('small','COMMUNITY PREVIEW')
      line('h3',ticker)
      line('p',form.elements.bio.value)
      if(form.elements.announcement.value){line('b','Pinned announcement');line('p',form.elements.announcement.value)}
      line('small',['website','x','telegram'].filter(k=>form.elements[k].value).map(k=>({website:'Website',x:'X',telegram:'Telegram'})[k]).join(' · '))
      sheet.dataset.theme=form.elements.theme.value
    }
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
      show('Community claims',`<h3>${e(asset.name)} · ${e(ticker)}</h3>
        <div class="proof"><small>${e(asset.chainId)}</small><code>${e(asset.tokenAddress)}</code></div>
        <a href="https://dexscreener.com/${encodeURIComponent(asset.chainId)}/${encodeURIComponent(asset.pairAddress)}" ${out}>Check project listing</a>
        <p>Confirm the contract, project account, exact code and Maxi username independently. Decline if the official channel cannot be verified.</p>`+
        (items.length?items.map(c=>`<form data-form="review" data-record="${c.id}">
          <small>${['pending_refund','dispute'].includes(c.billing)?'PAYMENT REVIEW · EDITING PAUSED':c.state==='approved'?'CURRENT MANAGER':c.state==='reserved'?'AWAITING PAYMENT':'PENDING'} · ${when(c.submitted)}</small>
          <b>${c.fee?(c.state==='approved'?'Paid activation':'$49.99 activation'):'Free pilot'}</b>
          ${person({...c,id:c.applicant},'@'+(c.handle||'')+' · '+c.role)}
          ${c.state==='approved'&&c.fee?button('reconcile','Check Stripe status','soft',c.id):''}
          ${c.proof?`<a href="${e(c.proof)}" ${out}>Open proof post</a>`:'<small>Practice approval</small>'}
          ${c.state==="approved"?"<maxi-coverage handoff></maxi-coverage>":"<maxi-coverage></maxi-coverage>"}
          ${c.state==='pending'?`<div class="proof"><code>${e(c.code)}</code></div>
          ${area('Paste the text from the official post','evidence','',1800,'placeholder="We’ll check the code, @username and contract."')}
          <label class="check"><input type="checkbox" name="checked"> I opened the post and confirmed the project controls this channel.</label>
          <button type="submit" class="primary" name="approved" value="${e(c.code)}">${c.fee?'Approve proof and reserve':'Approve manager'}</button>`:''}
          ${c.state==='reserved'&&c.started?`<p>Check the latest payment status. A paid reservation stays protected during review.</p>${button('reconcile','Check Stripe status','soft',c.id)}`:`
          ${field(c.state==='reserved'?'Reason for releasing reservation':c.state==='pending'?'Reason for declining':'Reason for removing access','reason','',200)}
          <button type="submit" class="soft" name="${c.state==='reserved'?'released':c.state==='pending'?'declined':'revoked'}">${c.state==='reserved'?'Release reservation':c.state==='pending'?'Decline request':'Revoke access and reset profile'}</button>`}
        </form>`).join(''):'<p>No claims to review.</p>'))
    }catch(err){error.textContent=err.message}
  }
  async function run(task){
    if(busy)return
    busy=true
    error.textContent=''
    body.inert=true
    try{await task()}
    catch(err){
      const payment=state.data?.application?.state==='reserved'
      error.textContent=/personnel system/i.test(err.message)&&payment?'We couldn’t check your payment. Your spot is saved. Use Check payment status before paying again.':/personnel system/i.test(err.message)?'We couldn’t confirm this request. Refresh the page to check its status before trying again.':err.message||'Please try again.'
    }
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
      history.replaceState(null,'',home+'claim=1')
      sessionStorage.setItem('maxi.auth.return',home+'claim=1')
      MF.login()
      return
    }
    if(action==='reviewLink'){copy(location.origin+home+'review=1').then(()=>b.textContent='Review link copied');return}
    if(action==='refreshProof'){run(async()=>{if(await sync())claim()});return}
    if(action==='proofPost'){
      copy(`${state.data.sandbox?'Practice verification only. ':''}I’m confirming access to the ${ticker} community page (${asset.chainId} · ${asset.tokenAddress}) on Maxi Friends as @${state.data.handle}. ${state.data.application.code}`).then(()=>b.textContent='Message copied')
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
      if(action==='reconcile'){
        const result=await request(action,{id:Number(id)})
        if(['pending_refund','dispute'].includes(result.status)){error.textContent='Editing is paused during payment review. No new payment is needed.';return}
        if(result.status==='waiting'){error.textContent='Payment is pending. Keep this reservation until the session expires.';return}
        await reload()
        return review()
      }
      if(action==='status'||action==='checkout'){
        const result=await request(action,{id:state.data.application.id})
        if(result.url&&new URL(result.url).origin==='https://checkout.stripe.com'){location.assign(result.url);return}
        if(['pending_refund','dispute','lost','refunded'].includes(result.status)){
          if(await sync()){
            if(result.status==='lost'||result.status==='refunded'){sheet.close();tell(state.data.application.reason)}
            else claim()
          }
          return
        }
        if(result.status==='paid'){
          await reload()
          sheet.close()
          $('#hq').scrollIntoView({block:'start'})
          tell('Payment confirmed. Your studio is ready.')
        }else error.textContent=result.status==='expired'?'Checkout expired. Start again when ready.':'Payment hasn’t been confirmed yet. Check again after completing checkout.'
        return
      }
      if(action==='simulate'){await request('simulate',{code:state.data.application.code});if(await sync())claim()}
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
        if(!confirm(decision==='approved'?'Approve proof and close other claims? Paid claims require activation before editing.':decision==='released'?'Release this unpaid reservation?':decision==='revoked'?'Remove access and reset the public page?':'Decline this claim?'))return
        await request(action,{decision,checked:!!fields.checked,code:submitter.value,evidence:fields.evidence,reason:fields.reason,id:Number(form.dataset.record)})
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
      tell(state.data.sandbox?'Private test saved':'Community changes published')
    })
  }
  return {claim,edit,team,review,show}
}
