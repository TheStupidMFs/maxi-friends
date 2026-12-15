const {api,token,esc:e,login}=window.MF
const $=s=>document.querySelector(s)
const root=$('#results'),sheet=$('#sheet'),params=new URLSearchParams(location.search)
const tabs={all:'Explore',project:'Projects',person:'People',team:'Teams',studio:'Studios',work:'Open work'}
const titles={...tabs,saved:'My shortlist',mine:'My listings'}
const kind=Object.hasOwn(titles,params.get('kind'))?params.get('kind'):'all'
const term=(params.get('q')||'').trim().slice(0,80)
const offset=Math.max(0,parseInt(params.get('offset'))||0)
const stages=['Concept','Building','Testing','Launched']
const types={project:'Project',person:'Member',team:'Team',studio:'Studio',work:'Opening'}
const session=token()
const url=(k,q=term,start=0)=>'?'+new URLSearchParams({kind:k,...(q?{q}:{}),...(start?{offset:start}:{})})
const link=(path,label)=>'<a href="'+e(path)+'">'+e(label)+'</a>'
const profile=id=>'/people/'+id
const source=x=>({project:'/boiler/?id='+x.id,person:profile(x.id),team:'/teams/'+x.id,studio:profile(x.owner),work:'/work/'+x.id})[x.kind]
const btn=(act,label,cls='manage')=>'<button class="'+cls+'" data-act="'+act+'">'+e(label)+'</button>'
const search=$('#search')
search.elements.q.value=term
search.hidden=kind==='mine'
search.onsubmit=ev=>{ev.preventDefault();location.assign(url(kind,search.elements.q.value.trim()))}
$('#tabs').innerHTML=Object.entries(tabs).map(([key,label])=>'<a '+(key===kind?'aria-current="page"':'')+' href="'+e(url(key))+'">'+label+'</a>').join('')
let items=[],me=0,moderator=false,version=0,busy=false
function notice(text){
 const el=$('#notice')
 el.textContent=text;el.hidden=false
 clearTimeout(el.timer);el.timer=setTimeout(()=>el.hidden=true,3800)
}
function labels(value){
 try{const list=JSON.parse(value);if(Array.isArray(list))return list.join(' · ')}catch{}
 return value
}
function card(x){
 const isProject=x.kind==='project'
 const meta=[x.featured?'★ Spotlight':types[x.kind],isProject?stages[x.stage]:null].filter(Boolean).join(' · ')
 const detail=isProject?x.detail:labels(x.detail)
 const purpose=({project:'From the pitch',person:'Skills',team:'Seeking'})[x.kind]
 const by=x.kind==='person'?'':link(profile(x.owner),x.author)
 const time=isProject?' · '+new Date(x.updated).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):''
 const action={project:'View project',person:'Profile',team:'View team',studio:'Host profile',work:'View opening'}[x.kind]
 return `<article data-index="${items.indexOf(x)}" class="${x.featured?'featured':''}">
 <div class="line"><small>${e(meta)}</small>
 <button class="save" data-act="save" aria-pressed="${!!x.saved}" aria-label="${x.saved?'Edit shortlist note for':'Shortlist'} ${e(x.title)}"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="M3 2h14v19l-7-5-7 5z"/></svg>${x.saved?'Saved':'Save'}</button></div>
 <h3>${link(source(x),x.title)}</h3>
 ${x.photo?'<a href="'+source(x)+'"><img class="preview" loading="lazy" alt="Artwork for '+e(x.title)+'" src="https://maxi-friends-beta.foolyonsol.workers.dev/ideas/image?id='+x.id+'"></a>':''}
 <div class="by">${by}${by&&x.tag?' · ':''}${e(x.tag)}${e(time)}</div>
 ${x.summary?'<p>'+(isProject?'<strong>Latest milestone</strong><br>':x.kind==='person'?'<strong>Looking for</strong> ':'')+e(x.summary)+'</p>':''}
 ${detail?'<p>'+(purpose?'<strong>'+purpose+'</strong><br>':'')+e(detail)+'</p>':''}
 ${kind==='saved'&&x.note?'<p class="note"><b>Private note</b><br>'+e(x.note)+'</p>':''}
 <div class="actions">${x.owner!==me?btn('intro','Ask for intro','intro'):isProject?link('?kind=mine','Manage'):''}
 ${link(source(x),action+' →')}
 ${isProject&&moderator?btn('feature',x.featured?'Remove spotlight':'Spotlight project'):''}</div></article>`
}
function ownerCard(x){
 const reason=!x.public?'Turn on your public profile in Me → My account.':!x.headline?'Add a headline or publish a résumé with your specialty.':!x.ready?'Post a milestone in the Boiler Room and choose Building or a later stage.':''
 const state=x.published?(x.ready?'Listed':'Paused'):x.ready?'Ready to list':'Not listed'
 return `<article data-index="${items.indexOf(x)}"><div class="line"><small>${state} · ${stages[x.stage]}</small></div>
 <h3>${e(x.title)}</h3><p>${e(reason||x.milestone)}</p>
 <div class="actions">${x.published||x.ready?btn('listing',x.published?'Unlist':'List project','intro'):''}
 ${!x.headline?link('/shift/#resume','Edit résumé'):''}
 ${x.public?link('/boiler/?id='+x.id,'Open pitch →'):''}</div></article>`
}
function empty(title,text,action){
 return '<div class="empty"><div><h3>'+e(title)+'</h3><p>'+e(text)+'</p></div>'+action+'</div>'
}
const header=(name,action='')=>'<div class="heading"><h2>'+e(name)+'</h2>'+action+'</div>'
function section(k){
 const rows=items.filter(x=>k==='saved'||k==='mine'||x.kind===k)
 const preview=kind==='all'
 if(preview&&!rows.length&&(k!=='project'||term))return ''
 let result=header(titles[k],preview&&rows.length?link(url(k),'View all →'):'')
 if(k==='mine')result+='<p class="helper">Only you see this page. Listing is optional. A public profile, a headline or published specialty and a visible milestone at Building or later are required. Listings pause when requirements change and resume when restored.</p>'
 if(k==='saved')result+='<p class="helper">Only you see these notes. Select Saved to edit a note or remove an item. Unavailable listings stay hidden.</p>'
 if(rows.length)return result+'<div class="tiles">'+rows.map(k==='mine'?ownerCard:card).join('')+'</div>'
 if(term)return result+empty('No matches for “'+term+'”','Try a different skill or name.',link(url(k,''),'Clear search'))
 if(k==='project'||k==='mine')return result+empty(k==='project'?'What are you building?':'Start with a pitch','Share an idea in the Boiler Room, post a milestone and choose My listings to bring it here.','<a class="outline" href="/boiler/">Go to Boiler Room →</a>')
 if(k==='saved')return result+empty('Save a first find','Choose Save on a listing to keep it here with a private note.',link('./','Browse the Boardroom →'))
 return result+empty('No listings here yet','Browse other categories or check back later.',link('./','Explore →'))
}
root.addEventListener('error',event=>{if(event.target.matches?.('img.preview'))event.target.parentNode.remove()},true)
function paint(more){
 let html=kind==='all'?Object.keys(types).map(section).join(''):section(kind)
 if(!html)html=empty('No matches for “'+term+'”','Try a different name or skill.',link('./','Clear search'))
 if(more||offset)html+='<div class="pager">'+(offset?link(url(kind,term,Math.max(0,offset-12)),'← Previous'):'<span></span>')+(more?link(url(kind,term,offset+12),'Next →'):'')+'</div>'
 root.innerHTML=html
}
async function load(){
 const v=++version
 root.setAttribute('aria-busy','true')
 try{
  if(!session&&['mine','saved'].includes(kind)){
   root.innerHTML=header(titles[kind])+empty('Sign in to continue','Your listings and shortlist are tied to your account.',btn('login','Sign in','go'))
   return
  }
  const path=kind==='mine'?'mine?offset='+offset:'browse'+url(kind,term,offset)
  const data=await api('/boardroom/'+path)
  if(v!==version||token()!==session)return
  items=data.items;me=data.me
  paint(data.more)
 }catch(err){
  if(v===version)root.innerHTML=empty('Couldn’t load the Boardroom',err.message,btn('retry','Try again','go'))
 }finally{if(v===version)root.setAttribute('aria-busy','false')}
}
function dialog(title,fields,label,submit,remove=false){
 sheet.innerHTML=`<form><div class="br-flex"><h2 id="sheet-title">${e(title)}</h2><button type="button" class="outline">Close</button></div>${fields}
 <output role="alert"></output><div class="tools"><button class="go">${e(label)}</button>${remove?'<button class="remove" value="remove" formnovalidate>Remove from shortlist</button>':''}</div></form>`
 const form=sheet.querySelector('form')
 form.querySelector('.outline').onclick=()=>sheet.close()
 form.onsubmit=async ev=>{
  ev.preventDefault()
  if(busy||token()!==session)return
  busy=true
  const out=form.querySelector('output')
  out.textContent='Saving…'
  for(const b of form.querySelectorAll('button'))b.disabled=true
  try{
   const message=await submit(Object.fromEntries(new FormData(form)),ev.submitter?.value==='remove')
   sheet.close();notice(message);await load()
  }catch(err){out.textContent=err.message}
  finally{busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false}
 }
 sheet.showModal()
}
sheet.oncancel=ev=>{if(busy)ev.preventDefault()}
root.onclick=ev=>{
 const action=ev.target.closest('[data-act]')?.dataset.act
 if(!action||busy)return
 if(action==='retry')return load()
 if(!session||action==='login')return login()
 const x=items[Number(ev.target.closest('article')?.dataset.index)]
 if(!x)return
 const id=x.id
 if(action==='save')dialog(x.saved?'Edit shortlist':'Add to shortlist',
 `<p><strong>${e(x.title)}</strong></p><label>Private note · optional<textarea name="note" maxlength="500" rows="4" placeholder="What stood out?">${e(x.note)}</textarea></label><p>Only you can see this note.</p>`,
 x.saved?'Save changes':'Save to shortlist',async(data,remove)=>{
  await api('/boardroom/save',{id,kind:x.kind,note:data.note,save:!remove})
  return remove?'Removed from shortlist.':'Shortlist saved.'
 },!!x.saved)
 if(action==='intro')dialog('Introduce yourself',
 `<p>To <b>${e(x.author)}</b> · Both profiles must be public. Chat opens after they accept.</p>
 <label>Purpose<select name="kind"><option>Collaboration</option><option>Recruitment</option><option>Partnership</option></select></label>
 <label>Project title<input name="title" value="${x.kind==='person'?'':e(x.title.slice(0,80))}" required maxlength="80"></label>
 <label>How would you like to work together?<textarea required name="description" minlength="6" maxlength="350" rows="4"></textarea></label>
 <p>Keep it about the work. No fundraising or token sales. Track replies in Network → Requests.</p>`,
 'Send request',async data=>{
  await api('/district/pitch',{...data,peer:x.owner})
  return 'Introduction sent. Check Network → Requests.'
 })
 if(action==='listing')dialog(x.published?'Unlist this project?':'List in the Boardroom?',
 '<p><b>'+e(x.title)+'</b></p><p>'+(x.published?'This removes the listing. The original Boiler Room pitch stays unchanged.':'Visitors will see your name, pitch, latest milestone and request for help. Members can ask for introductions. No fundraising or presales.')+'</p>',
 x.published?'Unlist':'Publish listing',async()=>{
  await api('/boardroom/listing',{id,publish:!x.published})
  return x.published?'Project unlisted.':'Project listed in the Boardroom.'
 })
 if(action==='feature'&&moderator)dialog('Boardroom spotlight','<p>'+e(x.title)+'</p>',x.featured?'Remove spotlight':'Feature project',async()=>{
  await api('/boardroom/feature',{id,featured:!x.featured})
  return 'Spotlight updated.'
 })
}
if(session)api('/access/hub').then(d=>{if(d.moderator&&token()===session){moderator=true;if(items.length)load()}}).catch(()=>{})
load()
