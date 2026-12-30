const {api,token,esc:e,login}=window.MF
const goals={
 collab:['Collaborate','Find a collaborator or an open collaboration.','Skills you need'],
 guest:['Book a guest','Find people who cover your topic. Ask about availability before scheduling.','Guest expertise'],
 hire:['Hire talent','Find creators who list the skills you need.','Skills you need'],
 work:['Find work','Find open roles and creators looking for your skills.','Skills you offer']
}
const examples=[['Video editor','hire','','Video editing'],['Solana guest','guest','Solana',''],['Design gigs','work','','Design'],['Gaming collab','collab','Gaming','']]
const matches=item=>'<span class="radar-tags">'+item.matches.map(t=>'<span>'+e(t)+'</span>').join('')+'</span>'
function results({creators,jobs,checked},intent,face,pitch){
 const people=creators.map(p=>{
  const link='/people/'+Number(p.id)
  return `<article class="radar-card">
  <a class="radar-person" href="${link}">${face(p)}<b>${e(p.name)}</b></a>
  ${p.headline?'<p>'+e(p.headline)+'</p>':''}
  ${p.need?'<p><strong>Looking for</strong> · '+e(p.need)+'</p>':''}
  ${p.mode&&p.until>Date.now()?'<small data-until="'+Number(p.until)+'">'+e(p.mode)+'</small>':''}
  <div>${intent==='work'?'Needs match':'Profile matches'} ${matches(p)}</div>
  <footer><a href="${link}">View profile</a>${pitch(p.id,p.name)}</footer></article>`
 })
 const openings=jobs.map(j=>`<article class="radar-card">
  <small>${e(j.kind)} · ${e(j.project)}</small>
  <b>${e(j.title)}</b>
  <div>Role matches ${matches(j)}</div>
  <footer><a href="/work/${Number(j.id)}">View opportunity</a></footer>
 </article>`)
 const section=(name,items)=>items.length?'<h2>'+name+'</h2><div class="radar-grid">'+items.join('')+'</div>':''
 const found=creators.length+jobs.length
 const count=checked.profiles+' public profile'+(checked.profiles===1?'':'s')+
  (['collab','work'].includes(intent)?' and '+checked.roles+' open role'+(checked.roles===1?'':'s'):'')
 return '<p>Checked '+count+'. '+(found?'Showing '+found+' match'+(found===1?'':'es')+'.':'No matches yet. Try a broader topic or just one skill.')+'</p>'+
 (intent==='work'?section('Open roles',openings)+section('People looking for help',people):section('Creators',people)+section('Open collaborations',openings))
}
export function creatorRadar({root,account,face,pitch}){
 root.innerHTML=`<form id="creator-radar">
 <fieldset><legend>What’s your goal?</legend><div class="radar-goals">
 ${Object.entries(goals).map(([id,[label]])=>'<label><input type="radio" name="intent" value="'+id+'" '+(id==='collab'?'checked':'')+'><span>'+label+'</span></label>').join('')}
 </div></fieldset>
 <p id="radar-guide">${goals.collab[1]}</p>
 <div class="radar-fields">
 <label>Topic or community<input name="topic" maxlength="64" placeholder="Solana, gaming, music"></label>
 <label><span id="radar-skill">${goals.collab[2]}</span><input name="skill" maxlength="64" placeholder="Editing, design, streaming"></label>
 <button id="radar-run" class="btn" type="submit">${account?'Scan Network':'Sign in to scan'}</button>
 </div>
 <div class="radar-examples">Try ${examples.map(([label],i)=>'<button type="button" data-example="'+i+'">'+label+'</button>').join('')}</div>
 <p class="radar-detail">Enter a topic, a skill or both. Radar checks up to 180 recently updated public profiles and 80 open roles. Nothing is sent to other members.</p>
 <div class="radar-access">Included with MAXI+ or a verified Stupid MF NFT. <a href="#people">Browse people for free</a></div>
 </form><div id="radar-output" role="status"></div>`
 const form=root.querySelector('#creator-radar')
 const {intent,topic,skill}=form.elements
 const run=form.querySelector('#radar-run'),out=root.querySelector('#radar-output')
 const changed=()=>{
  const goal=goals[intent.value]
  form.querySelector('#radar-guide').textContent=goal[1]
  form.querySelector('#radar-skill').textContent=goal[2]
  out.replaceChildren()
 }
 form.oninput=changed
 form.onclick=ev=>{
  const b=ev.target.closest('button[data-example]')
  if(!b)return
  const [,goal,subject,talent]=examples[Number(b.dataset.example)]
  intent.value=goal;topic.value=subject;skill.value=talent
  changed()
  run.focus()
 }
 form.onsubmit=async ev=>{
  ev.preventDefault()
  ev.stopPropagation()
  if(run.disabled||token()!==account)return
  if(!account)return login()
  if(!topic.value.trim()&&!skill.value.trim()){
   out.textContent='Choose a topic or a skill to start.'
   topic.focus()
   return
  }
  const request={intent:intent.value,topic:topic.value.trim(),skill:skill.value.trim()}
  const controls=form.querySelectorAll('button,input')
  for(const c of controls)c.disabled=true
  form.setAttribute('aria-busy','true')
  out.textContent='Checking public matches…'
  try{
   const data=await api('/district/scan',request)
   if(token()===account&&out.isConnected)out.innerHTML=results(data,request.intent,face,pitch)
  }catch(err){
   if(token()!==account||!out.isConnected)return
   if(err.message.startsWith('Creator Radar requires'))out.innerHTML='<p>Unlock creator and opportunity matching with MAXI+ or a verified Stupid MF NFT. <a href="/membership/">View membership</a></p>'
   else out.textContent=window.MF.viewError(err)
  }finally{
   for(const c of controls)c.disabled=false
   form.removeAttribute('aria-busy')
  }
 }
}
