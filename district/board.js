import {acceptsInterest,hasReward,isBucksAmount,rewardLabel} from './rewards.js?v=bucks3'
const {esc:e,api,login,token}=window.MF
const $=id=>document.getElementById(id)
export function opening(j){
 const community=!!j.asset
 const url=community?'/c/token/?asset='+encodeURIComponent(j.asset)+'#Work':'/work/'+Number(j.id)
 const terms=rewardLabel(j)
 const applicants=Number(j.applicants)||0
 const meta=community?[j.asset.split(':')[0],j.asset.split(':')[1]?.slice(0,5)+'…'+j.asset.slice(-5)]:
  [applicants+' interested',j.deadline?'Closes '+new Date(j.deadline).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Until filled']
 return `<article class="listing">
 <div class="byline"><small>${e(j.kind||'Job')}${community?'':' · '+e(j.category)}</small><span>${e(j.project)}</span></div>
 <h3><a href="${url}">${e(j.title)}</a></h3><p>${e(j.brief||'')}</p>
 ${j.match?.length?'<em>Matches · '+e(j.match.join(', '))+'</em>':''}
 <footer><div>${community?'':'<b>'+e(terms)+'</b>'}<span>${e(meta.join(' · '))}</span></div>
 ${community?'<a class="btn" href="'+url+'">View community role</a>':j.applied?'<a class="text-link" href="'+url+'">Interest sent</a>':!acceptsInterest(j)?'<a class="btn" href="'+url+'">View details</a>':'<button class="btn" data-apply="'+Number(j.id)+'">I’m interested</button>'}
 </footer></article>`
}
const groups={'All':()=>true,'MAXI Bucks':j=>!j.asset&&hasReward(j),'Community roles':j=>!!j.asset,'Jobs':j=>!j.asset&&(!j.kind||j.kind==='Job'),'Collaborations':j=>j.kind==='Collaboration','Sponsorships':j=>j.kind==='Sponsorship','Skill matches':j=>j.match?.length}
export function board(jobs,search){
 const current=new URLSearchParams(location.hash.split('?')[1]).get('group')
 const active=Object.hasOwn(groups,current)?current:'All'
 const rows=jobs.filter(groups[active])
 const chips=Object.keys(groups).map(k=>'<a href="#jobs?'+e(new URLSearchParams({group:k,q:search}).toString())+'" '+(k===active?'aria-current="page"':'')+'>'+k+'</a>').join('')
 return `<div class="board-tags">${chips}</div><div class="group-heading"><h2>Open roles · ${rows.length}</h2><button class="btn" data-post>+ Post</button></div>`+
 (rows.length?'<div class="net-list">'+rows.map(opening).join('')+'</div>':'<div class="blank">'+(search||active!=='All'?'No matching roles. <a href="#jobs">Reset filters</a>':'No openings yet. <a href="#talent">Find someone to invite</a>')+'</div>')
}
export function enableBoard(account,lookup,refresh){
 const dialog=$('op-dialog'),form=$('op-form'),submit=$('op-submit'),error=$('op-error')
 const {compensationType,compensationAmount,compensationDetail}=form.elements
 function syncTerms(){
  $('bucks-fields').hidden=compensationAmount.disabled=compensationType.value!=='MAXI BUCKS'
  $('exchange-fields').hidden=compensationDetail.disabled=compensationType.value!=='OTHER'
  error.textContent=''
 }
 compensationType.onchange=syncTerms
 let pending=false
 document.addEventListener('click',event=>{
  const button=event.target.closest('#desk [data-post],#desk [data-apply]')
  if(!button||pending)return
  if(!account||account!==token())return login()
  const job=button.dataset.apply?lookup(Number(button.dataset.apply)):null
  if(button.dataset.apply&&(!job||job.applied||job.asset||!acceptsInterest(job)))return
  form.reset()
  syncTerms()
  for(const field of form.querySelectorAll('fieldset'))field.hidden=field.disabled=(field.id==='post-fields')===!!job
  $('op-title').textContent=job?job.title:'Post an opportunity'
  $('apply-reward').textContent=job?rewardLabel(job)+(hasReward(job)?' · The organizer reserves the Bucks when they select you. You receive them when they approve your work.':''):''
  submit.textContent=job?'Send interest':'Publish to Network'
  form.onsubmit=async ev=>{
   ev.preventDefault()
   if(pending||account!==token())return
   const data=Object.fromEntries(new FormData(form))
   if(!job){
    if(!data.title.trim()||!data.projectName.trim()||!data.brief.trim())return error.textContent='Add a title, project and requirements.'
    if(data.deadline){
     data.deadline=new Date(data.deadline).getTime()
     if(!(data.deadline>Date.now()))return error.textContent='Choose a future deadline.'
    }else delete data.deadline
    if(data.compensationType==='MAXI BUCKS'&&!isBucksAmount(data.compensationAmount))return error.textContent='Enter a whole number from 5 to 500 MAXI Bucks.'
    if(data.compensationType==='OTHER'&&!data.compensationDetail.trim())return error.textContent='Describe the exchange of skills or services.'
   }
   pending=submit.disabled=true
   error.textContent=''
   try{
    const res=await api(job?'/jobs/apply':'/jobs',job?{jobId:job.id,note:data.note}:data)
    if(account!==token())return
    dialog.close()
    if(job){job.applied=true;refresh('Interest sent. Track it in My work.')}
    else location.assign('/work/'+Number(res.id))
   }catch(err){error.textContent=err.message}
   finally{pending=submit.disabled=false}
  }
  dialog.showModal()
 })
 $('op-close').onclick=()=>dialog.close()
 addEventListener('hashchange',()=>dialog.close())
}
