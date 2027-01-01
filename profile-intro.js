// These suggestions are built locally from the public profile and the viewer's
// existing match. No draft is stored or submitted when switching suggestions.
export function starters({name,headline,style={},match={},open=false,services=false}){
 const short=(s,n=42)=>{
  const text=String(s||'').trim().replace(/\s+/g,' ')
  return text.length<=n&&!/[<>]|https?:|www\./i.test(text)?text:''
 }
 const who=short(name,24)
 const hi=who?'Hey '+who+'! ':'Hey! '
 const list=[]
 const add=(key,title,question)=>list.push({key,title,description:hi+question})
 const keyword=values=>Array.isArray(values)?values.map(value=>typeof value==='string'?short(value):'').find(Boolean):''
 const skill=keyword(match?.shared)
 const need=keyword(match?.needs)
 const offer=keyword(match?.offers)
 const project=short(style.working)
 const topic=short(style.feature?.title)
 const role=short(headline)
 if(need)add('need','An idea for your project',`You mentioned “${need}”. What part of the project could you use a hand with?`)
 if(offer&&offer!==need)add('offer','Trading tips',`I’m curious about “${offer}”. What’s one thing you wish you’d known when you started?`)
 if(skill&&skill!==need&&skill!==offer)add('common','Comparing notes',`We both listed “${skill}”. What’s one thing you’ve learned lately that surprised you?`)
 if(project)add('now','Your latest project',`I saw “${project}” on your profile. What part are you most excited about?`)
 if(topic&&topic!==project)add('feature','Behind the scenes',`What sparked the idea for “${topic}”?`)
 if(/\b(founder|co-founder)\b/i.test(role))add('founder','How you got started','What was the moment you knew you wanted to start your own thing?')
 else if(/\b(streamer|gamer|gaming)\b/i.test(role))add('stream','Your next stream','What’s been the most fun to play with your community lately?')
 else if(/\b(podcast|podcaster|host)\b/i.test(role))add('show','Your show','Which conversation on your show changed your mind about something?')
 else if(/\b(artist|director|designer|photographer|editor)\b/i.test(role))add('process','Your creative process','Which piece of your work has the best story behind it?')
 if(open&&services)add('work','Working together','What kind of project would you love to take on next?')
 add('first','A quick hello','If I’m new to your work, what should I check out first?')
 add('story','Behind the scenes','What’s one thing you’ve made that deserves a little more love?')
 add('idea','Trading ideas','What’s an idea you keep coming back to lately?')
 return list
}

const art=`<svg class="ps-pixel" aria-hidden="true" viewBox="0 0 44 32" shape-rendering="crispEdges">
 <path fill="#65c8b7" d="M4 28h36v2H4zM9 30h25v1H9z"/>
 <path fill="#172445" d="M7 3h20v2h2v2h2v11h-2v2H17v2h-2v2h-2v2H9v-6H7v-2H5V5h2z"/>
 <path fill="#ffdb43" d="M7 5h20v2h2v9h-2v2H15v2h-2v2h-2v-4H7z"/>
 <path fill="#fff9ca" d="M8 6h16v1H8z"/>
 <path fill="#ed4636" d="M12 9h3V8h2v2h2V8h3v1h2v3h-2v2h-2v2h-4v-2h-2v-2h-2z"/>
 <path fill="#172445" d="M21 12h16v2h2v10h-2v2h-2v4h-4v-2h-2v-2H19v-2h-2V14h4z"/>
 <path fill="#fffef8" d="M21 14h16v9h-2v1h-2v4h-1v-2h-2v-2H19v-8h2z"/>
 <path fill="#2746c5" d="M22 18h3v3h-3zm5 0h3v3h-3zm5 0h3v3h-3z"/>
 <path fill="#172445" d="M37 2h1v3h3v1h-3v3h-1V6h-3V5h3zM1 20h1v2h2v1H2v2H1v-2H0v-1h1z"/>
 <path fill="#fff" d="M3 0h1v2h2v1H4v2H3V3H1V2h2zM41 22h1v2h2v1h-2v2h-1v-2h-2v-1h2z"/>
</svg>`

function writeIntro({page,dialog,owner,valid,who,suggestion,card,draft,podcast=false}){
 const {api,token}=window.MF
 if(!valid()||!token())return
 const el=dialog(page,podcast?'Podcast invitation':'Introduce yourself',`<form class="ps-form ps-intro-form">
  <p class="ps-recipient"></p>
  <label>Subject<input name="title" required maxlength="80"></label>
  <label>Introduction<textarea name="description" required rows="4" maxlength="350"></textarea></label>
  <p>Chat opens if they accept your request. Both profiles must be public. Your draft stays here until you leave this profile.</p>
  <output role="alert"></output>
  <button type="submit">Send introduction</button>
  <button type="button" class="ps-discard" style="color:inherit;min-height:44px;width:100%" hidden>Discard draft</button>
 </form>`)
 const form=el.querySelector('form'),{title,description}=form.elements
 const submit=form.querySelector('button'),status=form.querySelector('output')
 form.querySelector('.ps-recipient').textContent='To '+who
 const discard=form.querySelector('.ps-discard')
 const saved=draft.value
 title.value=podcast&&!saved?.customTitle?'Podcast invitation':saved?.title??suggestion.title
 description.value=saved?.description??suggestion.description
 const active=()=>valid()&&el.open&&el.isConnected
 form.oninput=()=>{
  if(!active()||submit.disabled)return
  draft.value={title:title.value,description:description.value,customTitle:title.value!==suggestion.title}
  if(discard)discard.hidden=false
 }
 if(discard){
  discard.hidden=!saved
  discard.onclick=()=>{
   if(!active()||submit.disabled||!confirm('Discard this unsent introduction?'))return
   draft.value=null
   el.close()
  }
 }
 form.onsubmit=async event=>{
  event.preventDefault()
  if(!active()||submit.disabled)return
  const body={peer:owner,kind:'Collaboration',title:title.value.trim(),description:description.value.trim()}
  if(!body.title||!body.description){status.textContent='Add a subject and an introduction.';return}
  submit.disabled=true
  title.readOnly=description.readOnly=true
  status.textContent='Sending…'
  try{
   await api('/district/pitch',body)
   if(!valid())return
   draft.value=null
   card.innerHTML='<div role="status"><strong>Introduction sent</strong><p>You can chat if they accept.</p></div><a href="/district/#projects">View requests</a>'
   if(active()){el.close();card.querySelector('a').focus({preventScroll:true})}
  }catch(err){
   if(!active())return
   status.textContent=err.message||'Could not send your introduction. Try again.'
   submit.disabled=false
   title.readOnly=description.readOnly=false
  }
 }
}

export function addIntroductions({page,details,dialog,data,valid,services}){
 const {owner,match,style}=data
 const {token,login}=window.MF
 const name=page.querySelector('.profile-identity h1')?.textContent.trim()
 const handle=page.querySelector('.profile-identity .handle')?.textContent.trim()
 const who=[name,handle].filter(Boolean).join(' · ')||'Member #'+owner
 const options=starters({name,match,style:style||{},services,open:!!page.querySelector('.profile-meta .available'),
  headline:page.querySelector('.profile-identity .headline')?.textContent})
 const card=document.createElement('section')
 card.className='ps-intro'
 card.setAttribute('aria-label','Break the ice')
 card.innerHTML=`<div class="ps-question"><strong>Break the ice</strong><p aria-live="polite" aria-atomic="true"></p></div>${art}
  <div class="ps-intro-actions">
   <button type="button" class="ps-write" aria-haspopup="dialog">${token()?'Edit intro':'Sign in to say hi'} <svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></button>
   <button type="button" class="ps-next"><svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg>Try another</button>
  </div>`
 details.after(card)
 // Scoped to this profile mount and its authenticated session. Never copy
 // free text to storage or a URL. Both forms submit the same collaboration.
 const draft={value:null}
 let index=0
 const show=()=>{card.querySelector('p').textContent=options[index].description}
 const edit=(podcast=false)=>{
  if(!valid())return
  if(!token()){
   // Carry only the preset key through sign-in. Never put message text in a URL.
   sessionStorage.setItem('maxi.auth.return',location.pathname+location.search+'#intro-'+options[index].key)
   return login()
  }
  writeIntro({page,dialog,owner,valid,who,suggestion:options[index],card,draft,podcast})
 }
 card.querySelector('.ps-next').onclick=()=>{
  if(draft.value&&!confirm('Replace your unsent introduction with another suggestion?'))return
  draft.value=null
  index=(index+1)%options.length
  show()
 }
 card.querySelector('.ps-write').onclick=()=>edit()
 page.querySelector('.ps-shortcuts a[href*="purpose=podcast"]')?.addEventListener('click',event=>{
  if(!draft.value||!valid()||!token()||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
  event.preventDefault()
  edit(true)
 })
 const resume=options.findIndex(item=>location.hash==='#intro-'+item.key)
 if(token()&&resume>=0){
  index=resume
  history.replaceState(history.state,'',location.pathname+location.search)
  requestAnimationFrame(()=>edit())
 }
 show()
}
