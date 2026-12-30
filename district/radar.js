const {api,token,esc:e,login}=window.MF
const goals={
 collab:['Collaborate','Find a collaborator or an open collaboration.','Skills you need'],
 guest:['Book a guest','Find people who cover your topic. Ask about availability before scheduling.','Guest expertise'],
 hire:['Hire talent','Find creators who list the skills you need.','Skills you need'],
 work:['Find work','Find open roles and creators looking for your skills.','Skills you offer']
}
const examples=[['Video editor','hire','','Video editing'],['Solana guest','guest','Solana',''],['Design gigs','work','','Design'],['Gaming collab','collab','Gaming','']]
// One opt-in search per account on this browser. No session tokens, profile data,
// proposals, contact details or result payloads are written to storage.
function matchKey(id){
 if(!Number.isSafeInteger(id)||id<1)throw Error('Account unavailable.')
 return 'mf.network.matches.v1.'+id
}
function normalize(value){
 if(!value||!Object.hasOwn(goals,value.intent)||!Array.isArray(value.reviewed))return
 const {intent,topic,skill}=value
 if(![topic,skill].every(s=>typeof s==='string'&&s.length<=64)||!(topic+skill).trim())return
 return {intent,topic,skill,reviewed:value.reviewed.filter(k=>typeof k==='string'&&/^[pj][1-9]\d{0,15}$/.test(k)).slice(-180)}
}
function read(id){
 try{return normalize(JSON.parse(localStorage.getItem(matchKey(id))))}catch{return null}
}
function save(id,preferences,previous){
 // A second tab may already have removed or changed the digest.
 if(JSON.stringify(read(id))!==JSON.stringify(previous))throw Error('Your saved matches changed. Reload Network to continue.')
 const key=matchKey(id)
 if(!preferences){localStorage.removeItem(key);return}
 const clean=normalize(preferences)
 if(!clean)throw Error('Check your search and try again.')
 localStorage.setItem(key,JSON.stringify(clean))
 return clean
}
const ids=({creators,jobs})=>[...jobs.map(j=>'j'+j.id),...creators.map(p=>'p'+p.id)]
const pending=(data,saved)=>ids(data).filter(key=>!saved.reviewed.includes(key))
const requestFor=({intent,topic,skill})=>({intent,topic,skill,digest:true})
const nameFor=({intent,topic,skill})=>[goals[intent][0],topic,skill].filter(Boolean).join(' · ')
let lastPreview=0
export async function previewMatches(owner,account,show){
 if(!account||account!==token())return
 const saved=read(owner)
 if(!saved)return
 show({label:'My matches',text:nameFor(saved)})
 // Throttle route changes. Never poll or serve a cached result after an access change.
 if(Date.now()-lastPreview<60000)return
 lastPreview=Date.now()
 try{
  const data=await api('/district/scan',requestFor(saved))
  if(account!==token()||JSON.stringify(read(owner))!==JSON.stringify(saved))return
  const fresh=pending(data,saved)
  const first=data.jobs.find(j=>fresh.includes('j'+j.id))?.title||data.creators.find(p=>fresh.includes('p'+p.id))?.name
  show({label:'My matches · '+fresh.length+' new',text:first||'No new matches. View or adjust your search.'})
 }catch{
  if(account===token())show({label:'My matches',text:'Open your digest to check for updates.'})
 }
}
function roleDetails(job){
 const pay=job.pay==='USDC'?[job.amount,'USDC'].filter(Boolean).join(' '):job.pay==='FREE'?'Unpaid':job.pay==='OTHER'?'':job.pay
 const date=Number(job.deadline)>0?'Closes '+new Date(job.deadline).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):''
 return [pay,job.terms,date].filter(Boolean).map(e).join(' · ')
}
const matches=item=>'<span class="radar-tags">'+item.matches.map(t=>'<span>'+e(t)+'</span>').join('')+'</span>'
function results({creators,jobs,checked},intent,face,pitch,fresh=[]){
 const badge=key=>fresh.includes(key)?'<span class="match-new">New</span>':''
 const people=creators.map(p=>{
  const link='/people/'+Number(p.id)
  return `<article class="radar-card">
  ${badge('p'+p.id)}<a class="radar-person" href="${link}">${face(p)}<b>${e(p.name)}</b></a>
  ${p.headline?'<p>'+e(p.headline)+'</p>':''}
  ${p.need?'<p><strong>Looking for</strong> · '+e(p.need)+'</p>':''}
  ${p.mode&&p.until>Date.now()?'<small data-until="'+Number(p.until)+'">'+e(p.mode)+'</small>':''}
  <div>${intent==='work'?'Needs match':'Profile matches'} ${matches(p)}</div>
  <footer><a href="${link}">View profile</a>${pitch(p.id,p.name)}</footer></article>`
 })
 const openings=jobs.map(j=>`<article class="radar-card">
  ${badge('j'+j.id)}<small>${e(j.kind)} · ${e(j.project)}</small>
  <b>${e(j.title)}</b>
  <div>${roleDetails(j)}</div>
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
export function creatorRadar({root,account,face,pitch,digest=false,owner}){
 root.innerHTML=`${digest?'<div id="match-panel"></div><div id="match-status" role="status"></div>':''}<form id="creator-radar">
 <fieldset><legend>What’s your goal?</legend><div class="radar-goals">
 ${Object.entries(goals).map(([id,[label]])=>'<label><input type="radio" name="intent" value="'+id+'" '+(id==='collab'?'checked':'')+'><span>'+label+'</span></label>').join('')}
 </div></fieldset>
 <p id="radar-guide">${goals.collab[1]}</p>
 <div class="radar-fields">
 <label>Topic or community<input name="topic" maxlength="64" placeholder="Solana, gaming, music"></label>
 <label><span id="radar-skill">${goals.collab[2]}</span><input name="skill" maxlength="64" placeholder="Editing, design, streaming"></label>
 <button id="radar-run" class="btn" type="submit">${!account?'Sign in to scan':digest?'Preview matches':'Scan Network'}</button>
 </div>
 <div class="radar-examples">Try ${examples.map(([label],i)=>'<button type="button" data-example="'+i+'">'+label+'</button>').join('')}</div>
 <p class="radar-detail">Enter a topic, a skill or both. Radar checks up to 180 recently updated public profiles and 80 open roles. Nothing is sent to other members.${digest?' Roles you’ve already applied to are excluded.':''}</p>
 <div class="radar-access">Included with MAXI+ or a verified Stupid MF NFT. <a href="#people">Browse people for free</a> · ${digest?'<a href="#scan">One-time scan</a>':'<a href="#matches">Set up my matches</a>'}</div>
 </form><div id="radar-output" role="status"></div>`
 const form=root.querySelector('#creator-radar')
 const {intent,topic,skill}=form.elements
 const run=form.querySelector('#radar-run'),out=root.querySelector('#radar-output')
 const changed=()=>{
  const goal=goals[intent.value]
  form.querySelector('#radar-guide').textContent=goal[1]
  form.querySelector('#radar-skill').textContent=goal[2]
  out.replaceChildren()
  if(digest)setStatus('')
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
 let saved=digest&&account?read(owner):null
 const panel=digest?root.querySelector('#match-panel'):null
 const current=()=>token()===account&&out.isConnected
 const setStatus=msg=>{root.querySelector('#match-status').textContent=msg}
 const warn=err=>setStatus(err.message.startsWith('Your saved matches')?err.message:'This browser cannot save your digest. Check site storage and try again.')
 function renderPanel(){
  if(!digest)return
  form.hidden=!!saved
  panel.innerHTML=saved?`<div><strong>${e(nameFor(saved))}</strong><span>Checked when you open Network or this digest. Saved on this browser only.</span></div>
   <div class="match-actions"><button type="button" id="match-edit">Edit search</button><button type="button" id="match-clear">Remove digest</button></div>`:
   '<div><strong>Choose a focus</strong><span>Preview first. Save one search on this browser to highlight new matches on Network. No emails or automatic pitches.</span></div>'
  if(!saved)return
  panel.querySelector('#match-edit').onclick=()=>{
   if(!current()||run.disabled)return
   changed()
   form.hidden=false
   topic.focus()
  }
  panel.querySelector('#match-clear').onclick=()=>{
   if(!current())return
   try{save(owner,null,saved)}catch(err){warn(err);return}
   creatorRadar({root,account,face,pitch,digest,owner})
   setStatus('Saved search and review history removed.')
  }
 }
 function display(data,query){
  const fresh=pending(data,saved)
  const roles=data.jobs.length,people=data.creators.length
  out.innerHTML=`<div class="match-summary"><strong>${fresh.length} new · ${roles} open ${roles===1?'role':'roles'} · ${people} ${people===1?'person':'people'}</strong>
   ${fresh.length?'<button type="button" id="match-read">Mark all reviewed</button>':''}</div>`+results(data,query.intent,face,pitch,fresh)
  const review=out.querySelector('#match-read')
  if(review)review.onclick=()=>{
   if(!current())return
   try{
    saved=save(owner,{...saved,reviewed:[...new Set([...saved.reviewed,...fresh])]},saved)
    display(data,query)
    setStatus('Reviewed. New matches will be highlighted on your next visit.')
   }catch(err){warn(err)}
  }
 }
 async function search(request,automatic=false){
  const controls=form.querySelectorAll('button,input')
  for(const c of controls)c.disabled=true
  form.setAttribute('aria-busy','true')
  out.textContent='Checking public matches…'
  try{
   const data=await api('/district/scan',request)
   if(!current())return
   if(!digest){out.innerHTML=results(data,request.intent,face,pitch);return}
   if(automatic){
    if(saved&&JSON.stringify(read(owner))===JSON.stringify(saved))display(data,request)
    else out.textContent='Your saved matches changed. Reload Network to continue.'
    return
   }
   const same=saved&&JSON.stringify(requestFor(saved))===JSON.stringify(request)
   out.innerHTML='<div class="match-summary"><strong>'+e(nameFor(request))+'</strong><button id="match-save" type="button">'+(same?'Return to digest':saved?'Replace saved search':'Save my digest')+'</button></div>'+results(data,request.intent,face,pitch)
   out.querySelector('#match-save').onclick=()=>{
    if(!current())return
    try{
     saved=save(owner,{...request,reviewed:same?saved.reviewed:[]},saved)
     renderPanel()
     display(data,request)
     setStatus('Saved on this browser. Mark matches reviewed when you’re done.')
    }catch(err){warn(err)}
   }
  }catch(err){
   if(!current())return
   if(err.message.startsWith('Creator Radar requires'))out.innerHTML='<p>Unlock creator and opportunity matching with MAXI+ or a verified Stupid MF NFT. <a href="/membership/">View membership</a></p>'
   else out.textContent=window.MF.viewError(err)
   if(automatic)form.hidden=false
  }finally{
   for(const c of controls)c.disabled=false
   form.removeAttribute('aria-busy')
  }
 }
 form.onsubmit=async ev=>{
  ev.preventDefault()
  ev.stopPropagation()
  if(run.disabled||!current())return
  if(!account)return login()
  if(!topic.value.trim()&&!skill.value.trim()){
   out.textContent='Choose a topic or a skill to start.'
   topic.focus()
   return
  }
  const request={intent:intent.value,topic:topic.value.trim(),skill:skill.value.trim()}
  if(digest)request.digest=true
  return search(request)
 }
 if(digest){
  intent.value=saved?.intent||'work'
  topic.value=saved?.topic||''
  skill.value=saved?.skill||''
  changed()
  renderPanel()
  if(saved)return search(requestFor(saved),true)
 }
}
