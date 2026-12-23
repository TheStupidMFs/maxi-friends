const {api,token,login,esc:e}=window.MF
const room=document.querySelector('#room'),sheet=document.querySelector('#sheet')
const params=new URLSearchParams(location.search)
const id=Number(params.get('id')),projects=params.has('projects'),mine=params.has('mine'),saved=params.has('saved'),owner=Number(params.get('owner'))
const topics=['Art','Crypto','Tech','Business','Media','Other']
const stages=['Concept','Building','Testing','Launched']
const labels={potential:'The potential',problem:'The problem',solution:'The solution',join:'I’m in',update:'Milestone'}
const votes={build:'Build it',work:'Needs work',scrap:'Scrap it'}
const topic=topics.includes(params.get('topic'))?params.get('topic'):''
const opts=(list,v)=>list.map(x=>'<option '+(x===v?'selected':'')+'>'+e(x)+'</option>').join('')
const date=ms=>new Date(ms).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
let me=0, current, busy=false
function say(text){
 const n=document.querySelector('#notice')
 n.textContent=text;n.hidden=false
 clearTimeout(n.time);n.time=setTimeout(()=>n.hidden=true,3800)
}
function modal(title,fields,action,submit){
 sheet.innerHTML='<form><div class="br-flex"><h2 id="modal-title">'+e(title)+'</h2><button type="button" class="outline" id="cancel">Close</button></div>'+fields+'<output role="alert"></output><button class="go">'+e(action)+'</button></form>'
 sheet.setAttribute('aria-labelledby','modal-title')
 sheet.querySelector('#cancel').onclick=()=>sheet.close()
 const form=sheet.querySelector('form')
 bind(form,async values=>{await submit(values);sheet.close()})
 sheet.showModal()
}
function bind(form,fn){
 form.onsubmit=async ev=>{
  ev.preventDefault()
  if(!token())return login()
  if(busy)return
  const submit=form.querySelector('.go'),output=form.querySelector('output')
  busy=submit.disabled=true;output.textContent='Saving…'
  try{await fn(Object.fromEntries(new FormData(form)));output.textContent=''}
  catch(err){output.textContent=err.message}
  finally{busy=submit.disabled=false}
 }
}
async function compress(file){
 if(!file?.size)return ''
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12000000)throw Error('Choose a JPEG, PNG or WebP under 12 MB.')
 const img=await createImageBitmap(file)
 const ratio=Math.min(1,1350/Math.max(img.width,img.height))
 const canvas=document.createElement('canvas')
 canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio))
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
 for(const quality of [.88,.74,.6,.45]){
  const data=canvas.toDataURL('image/jpeg',quality)
  if(data.length<1190000)return data
 }
 throw Error('Use a smaller image.')
}
async function pitch(prompt){
 if(!token())return login()
 const {me:member}=await api('/access/hub')
 if(!member.visible){
  modal('Public profile needed','<p>Ideas and critiques show your display name. Turn on Public profile in Account to publish. You can still vote privately.</p>','Open account',()=>{document.querySelector('#v6hub').click()})
  return
 }
 modal('Pitch an idea',`<p class="sub">Public under ${e(member.name)}. Share work you own. No fundraising, token sales or wallet requests.</p>
 <label>Title<input name="title" placeholder="Give it a name" required minlength="4" maxlength="80"></label>
 <label>Category<select name="topic">${opts(topics,prompt||topic)}</select></label>
 <label>What are you building?<textarea name="body" rows="4" minlength="15" maxlength="1000" placeholder="What makes it worth doing? What have you tried?" required></textarea></label>
 <label>What feedback or help do you need?<textarea name="ask" minlength="6" maxlength="180" placeholder="Would this character work in a series? What would you change?" required></textarea></label>
 <label>Artwork · optional<input type="file" name="image" accept="image/jpeg,image/png,image/webp"></label>
 <label>YouTube video · optional<input type="url" name="video" maxlength="250" placeholder="https://youtu.be/…"></label>`,'Publish idea',async data=>{
  data.image=await compress(data.image)
  const result=await api('/ideas/pitch',data)
  location.assign('?id='+result.id)
 })
 if(prompt)sheet.querySelector('[name=ask]').value=({Art:'What stands out, and what would you change?',Tech:'Where does this feel confusing to use?',Business:'What assumption would you test first?'})[prompt]||''

}
document.querySelector('#pitch').onclick=()=>pitch().catch(err=>say(err.message))
function actions(x,note=0){
 if(x===me)return '<button data-remove="'+note+'">Remove</button>'
 return '<button data-report="'+note+'">Report</button>'
}
function meta(x){
 return '<div class="br-meta"><b>'+e(x.topic)+'</b> <span class="br-stage">'+stages[x.stage]+'</span><a href="/people/'+x.owner+'">'+e(x.author)+'</a> · '+date(x.created)+'</div>'
}
function ballot(x){
 const total=x.build+x.work+x.scrap
 return '<div class="br-divider"><small>'+total+' VOTE'+(total===1?'':'S')+'</small><div class="ballot">'+Object.entries(votes).map(([k,name])=>{
  const pct=total?Math.round(100*x[k]/total):0
  return '<button style="--pct:'+pct+'%" '+(me===x.owner?'disabled':'')+' data-pick="'+k+'" aria-pressed="'+(x.mine===k)+'">'+name+'<b>'+(total?pct+'%':'—')+'</b></button>'
 }).join('')+'</div><div class="sub">'+(x.owner===me?'Authors can’t vote on their own ideas.':x.mine?'Your vote is private. Tap again to remove it.':'Only the totals are public. One vote per account.')+'</div></div>'
}
function card(x,full=false){
 const href='?id='+x.id
 const media=x.photo?'<img loading="lazy" class="art" alt="Artwork for '+e(x.title)+'" src="https://maxi-friends-beta.foolyonsol.workers.dev/ideas/image?id='+x.id+'">':''
 return '<article class="br-card">'+meta(x)+'<h2><a href="'+href+'">'+e(x.title)+'</a></h2><p>'+e(full||x.body.length<=220?x.body:x.body.slice(0,220)+'…')+'</p>'+media+
 (x.video?'<a class="br-link" href="https://www.youtube.com/watch?v='+e(x.video)+'" target="_blank" rel="noopener noreferrer">Watch on YouTube</a>':'')+
 '<p class="ask"><small>LOOKING FOR</small>'+e(x.ask)+'</p>'+
 (full?'<div id="votes">'+ballot(x)+'</div><div class="br-flex br-divider"><button data-copy>Copy link</button><button data-save aria-pressed="'+!!x.saved+'">'+(x.saved?'Saved':'Save')+'</button><a class="br-link" href="/people/'+x.owner+'">View profile</a>'+actions(x.owner)+'</div>':
 '<div class="br-flex"><span class="sub">'+(x.build+x.work+x.scrap)+' votes · '+x.replies+' replies</span><a class="outline" href="'+href+'">Open idea</a></div>')+'</article>'
}
async function list(before){
 const query=new URLSearchParams()
 if(topic)query.set('topic',topic)
 if(projects)query.set('stage','projects')
 if(before)query.set('before',before)
 if(saved){
  if(!token()){room.innerHTML='<button class="go" data-sign>Sign in to see saved ideas</button>';return}
  query.set('saved','1')
 }
 if(owner)query.set('owner',owner)
 if(mine){
  if(!token()){room.innerHTML='<button class="go" data-sign>Sign in to see your ideas</button>';return}
  query.set('owner',(await api('/shift/state')).person.id)
 }
 const d=await api('/ideas/list?'+query)
 me=d.me
 if(!before){
  room.innerHTML=`<nav class="br-filters" aria-label="Browse ideas"><a href="./" class="${!mine&&!projects&&!owner&&!saved?'on':''}">Latest</a><a href="?projects=1" class="${projects?'on':''}">Projects</a><a href="?mine=1" class="${mine?'on':''}">Mine</a><a href="?saved=1" class="${saved?'on':''}">Saved</a><select aria-label="Category"><option value="">All topics</option>${opts(topics,prompt||topic)}</select></nav><div id="items"></div>`
  room.querySelector('select').onchange=ev=>{
   const url=new URL(location.href)
   if(ev.target.value)url.searchParams.set('topic',ev.target.value)
   else url.searchParams.delete('topic')
   location.assign(url)
  }
 }
 room.querySelector('[data-list]')?.remove()
 room.querySelector('#items').insertAdjacentHTML('beforeend',d.items.map(x=>card(x)).join(''))
 if(d.items.length===16)room.insertAdjacentHTML('beforeend','<button class="outline" data-list="'+d.items.at(-1).id+'">More ideas</button>')
 if(!room.querySelector('#items').children.length)room.insertAdjacentHTML('beforeend',`<div class="br-card"><small>${projects?'BUILD LOG':'OPEN FLOOR'}</small><h2>${saved?'No saved ideas here yet.':projects?'No projects here yet.':topic||mine?'No matching ideas yet.':'What are you working on?'}</h2><p>${saved?'Use Save on an idea to come back to it. Only you see this list.':projects?'Post a milestone and move your idea to Building to show it here.':mine?'Published ideas appear here while your profile is public.':'Show a sketch, share a demo or describe a problem. Ask one specific question so people know how to help.'}</p>${mine||saved||projects||topic?'<a class="outline" href="./">Browse ideas</a>':'<div class="br-starters"><button class="outline" data-prompt="Art">Review my artwork</button><button class="outline" data-prompt="Tech">Test my prototype</button><button class="outline" data-prompt="Business">Challenge my plan</button></div>'}</div>`)
}
function replies(notes){
 room.querySelector('[data-older]')?.remove()
 const target=room.querySelector('#notes')
 target.insertAdjacentHTML('beforeend',notes.map(n=>`<article class="br-card ${e(n.kind)}"><div class="br-meta"><b>${labels[n.kind]}</b> <a href="/people/${n.writer}">${e(n.author)}</a> · ${date(n.created)}
 ${actions(n.writer,n.id)}</div><p>${e(n.body)}</p>${n.kind==='join'?'<a class="br-link" href="/people/'+n.writer+'">Meet '+e(n.author)+'</a>':''}</article>`).join(''))
 if(notes.length===40)target.insertAdjacentHTML('beforeend','<button class="outline" data-older="'+notes.at(-1).id+'">Older replies</button>')
 if(!target.children.length)target.textContent='No feedback yet.'
}
async function detail(){
 const d=await api('/ideas/detail?id='+id)
 me=d.me;current=d.item
 const author=me===current.owner
 room.innerHTML='<a href="./" class="text">All ideas</a>'+card(current,true)+
 (author?'<a href="/boardroom/?kind=mine" class="text">Manage Boardroom listing</a>':'')+
 (me?`<form class="br-form"><h3>${author?'Post a milestone':'Give feedback'}</h3>
 <p class="sub">Public with your name. Critique the work. No solicitations.</p>
 ${author?'<label>Project stage<select name="stage">'+stages.map((s,i)=>i===current.stage||i===current.stage+1?'<option value="'+i+'">'+s+'</option>':'').join('')+'</select></label><input type="hidden" name="kind" value="update">':
 '<label>How can you help?<select name="kind">'+Object.entries(labels).filter(([k])=>k!=='update').map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'}
 <label>${author?'What changed?':'Your take'}<textarea rows="3" name="body" required minlength="6" maxlength="600" placeholder="${author?'Show what changed since your last update.':'Be specific. If you’re in, say what you can contribute.'}"></textarea></label>
 <output role="alert"></output><button class="go">${author?'Publish milestone':'Post feedback'}</button></form>`:
 '<button class="go" data-sign>Sign in to give feedback</button>')+'<h3 style="margin:18px 0">Feedback &amp; milestones · '+current.replies+'</h3><div id="notes"></div>'
 replies(d.notes)
 if(me)bind(room.querySelector('form'),async data=>{
  if(author)data.stage=Number(data.stage)
  const launching=author&&data.stage===3&&current.stage===2
  await api('/ideas/note',{id,...data})
  if(launching)document.dispatchEvent(new CustomEvent('maxi:moment',{detail:{kind:'Project launched',text:current.title}}))
  await detail()
  room.querySelector('#notes').scrollIntoView({block:'center'})
 })
}
async function review(){
 const {items}=await api('/ideas/reports')
 room.innerHTML='<a href="./" class="text">All ideas</a><h2>Private reports</h2>'+ (items.map(x=>`<article class="br-card"><small>${e(x.reason)}</small><h3>${e(x.title)}</h3><p>${e(x.body)}</p><a class="text" href="?id=${x.pitch}" target="_blank" rel="noopener">Review public thread</a><div class="br-flex"><button class="outline" data-case="${x.id}" data-decision="dismiss">Dismiss</button><button class="go" data-case="${x.id}" data-decision="hide">Hide ${x.note?'reply':'pitch'}</button></div></article>`).join('')||'<p class="copy">No open reports.</p>')
}
room.onclick=async ev=>{
 const btn=ev.target.closest('button')
 if(!btn||btn.form||busy)return
 const d=btn.dataset
 if('sign' in d)return login()
 btn.disabled=true
 try{
  if(d.prompt)return await pitch(d.prompt)
  if('list'in d)return await list(d.list)
  if('older'in d)return replies((await api('/ideas/detail?id='+id+'&before='+d.older)).notes)
  if('copy'in d){await navigator.clipboard.writeText(location.origin+'/boiler/?id='+id);return say('Idea link copied')}
  if(!token())return login()
  if('save'in d){
   const saved=!current.saved
   await api('/ideas/save',{id,saved})
   current.saved=saved
   btn.textContent=saved?'Saved':'Save'
   btn.setAttribute('aria-pressed',String(saved))
   say(saved?'Saved privately':'Removed from saved ideas')
  }
  if(d.pick){
   if(busy)return
   busy=true
   await api('/ideas/vote',{id,pick:current.mine===d.pick?'':d.pick})
   current=(await api('/ideas/detail?id='+id)).item
   room.querySelector('#votes').innerHTML=ballot(current)
  }
  if('remove'in d)modal('Remove this '+(+d.remove?'reply':'idea')+'?','<p>This will remove it from public view. Removing a milestone keeps the current stage.</p>','Remove',async()=>{
   await api('/ideas/remove',{id,note:+d.remove})
   if(+d.remove)await detail();else location.assign('./')
  })
  if('report'in d)modal('Report privately','<label>Reason<select name="reason">'+opts(['Spam','Harassment','Impersonation','Solicitation','Other'])+'</select></label>','Send to moderators',async values=>{
   await api('/ideas/report',{id,note:+d.report,...values});say('Report submitted')
  })
  if(d.case)modal('Confirm review','<p>This resolves open reports for the selected item.</p>',btn.textContent,async()=>{
   await api('/ideas/review',{id:+d.case,decision:d.decision});await review()
  })
 }catch(err){say(err.message)}finally{btn.disabled=false;busy=false}
}
if(id||params.has('reports')){
 document.querySelector('.br-hero').hidden=true
 document.title='Project thread · Boiler Room'
}
;(id?detail():params.has('reports')?review():list()).catch(err=>{
 room.innerHTML='<div class="br-card"><p>' +e(err instanceof TypeError?"Ideas couldn’t load. Please try again.":err.message)+'</p><a class="text" href="./">All ideas</a><button class="outline" onclick="location.reload()">Retry</button></div>'
})
