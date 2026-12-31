import {pack,clip,refine,modelOptions,prompts,titles,suggestions,reminder} from './create.js'
import {paint,cutFlat,animate} from './art.js?v=proof1'
import {code,image} from '../media/design.js'
import {publicURL,shareURL,checkedPreview} from '../media/links.js'
const $=id=>document.getElementById(id),{api,token,login,esc}=window.MF
const session=token()
let timer,state,kit,avatar,photo,upload,qr,writing=false,drafts=[],week=[],track='',videoURL,ideaIndex=0
const say=text=>{clearTimeout(timer);$('status').textContent=text;timer=setTimeout(()=>$('status').textContent='',4500)}
const bind=(el,fn)=>{el.onclick=async()=>{
 if(el.disabled)return
 el.disabled=true
 try{await fn()}catch(err){say(err.message||'Please try again.')}finally{el.disabled=false;if(state)quota()}
}}
function check(){if(session!==token()){location.reload();throw Error('Your account changed.')}}
window.addEventListener('storage',check)
window.addEventListener('pageshow',check)
async function call(body){
 check()
 const r=await api('/desk/studio',body);check()
 return r
}
const art={x:.79,y:.43,zoom:.83,cut:false}
function view(){
 return {...art,typeSize:Number($('typeSize').value)/100,align:$('align').value,tag:titles[$('topic').selectedIndex],color:$('accent').value,shape:$('shape').value,look:$('look').value,title:$('headline').value||titles[$('topic').selectedIndex],cta:$('cta').value,name:kit.name,font:kit.font,photo,qr}
}
function render(){
 paint($('card'),view())
 $('movie').hidden=true
}
function quota(){
 const left=Math.max(0,state.limit-state.used)
 $('quota').textContent=left+' of '+state.limit+' packs left · Resets monthly (UTC)'
 $('make').disabled=left===0||writing
 $('make').textContent=writing?'Preparing drafts…':left?'Create content pack':'Monthly limit reached'
}
function currentTab(){
 const id=location.hash.slice(1)
 return ['create','clips','brand','week','insights','press'].includes(id)?id:'create'
}
function show(id,push=true){
 if(push&&currentTab()!==id)history.pushState(history.state,'','#'+id)
 const locked=!state.premium&&['week','insights','press'].includes(id)
 for(const key of ['create','clips','week','insights','press','brand','upgrade'])$(key).hidden=key!==(locked?'upgrade':id)
 for(const b of document.querySelectorAll('nav [data-go]'))b.setAttribute('aria-current',b.dataset.go===id?'page':'false')
 if(id==='clips')clipTools()
 if(id==='press'&&!locked)press()
 window.scrollTo(0,0)
}
let clipsReady=false
async function clipTools(){
 if(clipsReady)return
 clipsReady=true
 try{
  const {mountClips}=await import('./clips.js?v=1')
  check()
  mountClips({check,premium:state.premium,plan:addDraft,design:(headline,idea)=>{
   if(($('idea').value.trim()||$('headline').value.trim())&&!confirm('Replace the current idea and headline in Create? Your clip picks will stay here.'))return
   $('idea').value=idea
   $('headline').value=headline
   $('headline').dispatchEvent(new Event('change',{bubbles:true}))
   render()
   show('create')
   $('idea').focus()
   say('Preview ready. No pack used.')
  }})
 }catch{
  clipsReady=false
  $('clip-status').textContent='Clip desk couldn’t load. Reopen the tab to try again.'
 }
}
function reset(){
 photo=upload||avatar
 Object.assign(art,{x:.79,y:.43,zoom:.83,cut:false})
 $('zoom').value=83;render()
}
async function fileImage(input){
 const file=input.files[0]
 if(!file)return
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8000000)throw Error('Choose a JPG, PNG or WebP up to 8 MB.')
 const url=URL.createObjectURL(file)
 try{const img=await image(url);if(!img||img.width*img.height>24000000)throw Error('Try a smaller image.');return img}
 finally{URL.revokeObjectURL(url)}
}
function thumb(src){
 $('logoThumb').hidden=!src
 if(src)$('logoThumb').src=src
 else $('logoThumb').removeAttribute('src')
}
async function save(next=kit){
 if(!state.premium)return
 if(writing)throw Error('Finish the previous action first.')
 writing=true
 try{
  if(week[0]?.day!==dateKey(0))throw Error('A new day has started. Copy unsaved drafts before reloading.')
  const r=await call({action:'save',kit:next,plan:week})
  state.version=r.version;state.hasSaved=true
  $('erase').hidden=false;say('Brand and weekly drafts saved privately.')
 }finally{writing=false}
}
// Use the export renderer without changing the current artwork or spending a pack.
function brandProof(form){
 const canvas=$('kitPreview'),accent=$('kitAccent')
 const tones=[...form.querySelectorAll('[data-tone]')]
 const fields=form.elements
 let shape='Post',frame=0
 function draw(){
  frame=0
  const name=fields.namedItem('name').value.trim()||'Your name'
  const title=clip(fields.namedItem('bio').value.trim()||'Meet '+name,55)
  const color=accent.value,font=fields.namedItem('font').value
  const thumb=$('logoThumb')
  const photo=!thumb.hidden&&thumb.complete&&thumb.naturalWidth?thumb:null
  paint(canvas,{name,title,font,color,look:'Electric',shape,photo,qr,
    x:.79,y:.43,zoom:.83,tag:'Spotlight',cta:state.profile.public?'View my profile':'Made with MAXI Friends'})
  canvas.setAttribute('aria-label',shape+' preview for '+name+'. '+title)
  $('kitFormat').textContent=canvas.width+' × '+canvas.height
  $('kitTypeface').textContent=font
  $('kitColor').textContent=color.toUpperCase()
  $('kitColor').style.setProperty('--swatch',color)
  for(const b of tones)b.setAttribute('aria-pressed',String(color===b.dataset.tone))
 }
 function queue(){if(!frame)frame=requestAnimationFrame(draw)}
 for(const b of tones){
  b.style.setProperty('--swatch',b.dataset.tone)
  b.onclick=()=>{accent.value=b.dataset.tone;accent.dispatchEvent(new Event('input',{bubbles:true}))}
 }
 const views=document.querySelectorAll('#brand [data-proof]')
 for(const button of views)button.onclick=()=>{
  shape=button.dataset.proof
  for(const b of views)b.setAttribute('aria-pressed',String(b===button))
  queue()
 }
 $('logoThumb').addEventListener('load',queue)
 $('logoThumb').addEventListener('error',()=>{$('logoThumb').hidden=true;queue()})
 form.addEventListener('input',e=>{
  if(e.target!==$('logo')){dirty();queue()}
 })
 function dirty(){
  if(!$('kitState').textContent)$('kitState').textContent=state.premium?'Unsaved changes':'Preview only'
 }
 document.fonts.ready.then(queue)
 queue()
 return ()=>{dirty();queue()}
}
function brandTools(refreshTiles){
 const form=$('kit')
 for(const key in kit)if(key!=='logo'&&form.elements.namedItem(key))form.elements.namedItem(key).value=kit[key]
 const changed=brandProof(form)
 let logo=kit.logo,logoRequest=0,uploading=false
 thumb(logo||state.portrait)
 $('saveNote').textContent=state.premium?'Saving stores your kit, small logo and weekly drafts on your account.':'Try your branding for this visit. MAXI+ saves it across devices.'
 $('saveKit').textContent=state.premium?'Save brand kit':'Use for this visit'
 $('logo').onchange=async()=>{
  const request=++logoRequest
  uploading=true
  try{
   const img=await fileImage($('logo'));if(!img||request!==logoRequest)return
   const c=document.createElement('canvas'),g=c.getContext('2d')
   c.width=c.height=160;g.fillStyle='white';g.fillRect(0,0,160,160)
   const scale=160/Math.max(img.width,img.height),w=img.width*scale,h=img.height*scale
   g.drawImage(img,(160-w)/2,(160-h)/2,w,h)
   const src=c.toDataURL('image/jpeg',.74)
   if(src.length>24000)throw Error('Try a smaller logo.')
   thumb(logo=src);changed()
  }catch(e){if(request===logoRequest)say(e.message)}
  finally{if(request===logoRequest)uploading=false}
 }
 $('clearLogo').onclick=()=>{logoRequest++;uploading=false;logo='';$('logo').value='';thumb(state.portrait);changed()}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(uploading)return say('Your logo is still loading. Try again in a moment.')
  if($('saveKit').disabled)return
  const next={...Object.fromEntries(new FormData(form)),logo}
  if(!next.name.trim()||next.link&&!/^https:\/\//i.test(next.link))return say('Add a name and use HTTPS for your website.')
  $('saveKit').disabled=true
  form.inert=true
  try{
   const oldHeadline=clip(kit.bio||'Meet '+kit.name,55)
   await save(next)
   kit=next
   $('kitState').textContent=''
   $('welcome').textContent='My Brand  /  '+kit.name
   avatar=await image(kit.logo||state.portrait)
   if($('headline').value===oldHeadline)$('headline').value=clip(kit.bio||'Meet '+kit.name,55)
   $('accent').value=kit.color
   if(!upload)reset();else render()
   refreshTiles()
   show('create')
  }catch(e){say(e.message)}finally{form.inert=false;$('saveKit').disabled=false}
 }
 for(const id of ['erase','forget']){
  $(id).hidden=!state.hasSaved
  bind($(id),async()=>{
   if(!confirm('Delete your saved brand kit and weekly drafts? Scheduled posts and monthly usage will stay unchanged.'))return
   await call({action:'clear',version:state.version});location.reload()
  })
 }
}
function editor(){
 const canvas=$('card')
 $('accent').value=kit.color;$('cta').value=state.profile.public?'Meet me on MAXI Friends':'Made with MAXI Friends'
 $('headline').value=clip(kit.bio||'Meet '+kit.name,55)
 $('custom').onclick=()=>{
  const open=$('controls').hidden
  $('controls').hidden=!open;$('custom').setAttribute('aria-expanded',open);$('custom').textContent=open?'Close −':'Customize +'
 }
 if(!state.premium)while($('look').options.length>2)$('look').remove(2)
 for(const id of ['headline','accent','cta','shape','look','typeSize','align'])$(id).oninput=render
 $('zoom').oninput=()=>{art.zoom=Number($('zoom').value)/100;render()}
 $('photo').onchange=async()=>{try{const img=await fileImage($('photo'));if(img){upload=img;reset()}}catch(e){say(e.message)}}
 $('reset').onclick=()=>{upload=null;$('photo').value='';reset()}
 bind($('cut'),()=>{if(!photo)throw Error('Add a photo first.');if(art.cut){reset();return}photo=cutFlat(photo);art.cut=true;render();say('Top-left background removed. Tap again to undo.')})
 const move=(x,y)=>{art.x=Math.min(.96,Math.max(.04,x));art.y=Math.min(.94,Math.max(.06,y));render()}
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return
  const rect=canvas.getBoundingClientRect();move((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)
 }
 canvas.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();move(art.x+({ArrowLeft:-.02,ArrowRight:.02}[e.key]||0),art.y+({ArrowUp:-.02,ArrowDown:.02}[e.key]||0))
 }
 bind($('png'),()=>{const a=document.createElement('a');a.href=canvas.toDataURL();a.download='MAXI-'+$('shape').value+'.png';a.click()})
 const type=canvas.captureStream&&window.MediaRecorder&&['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
 if(type&&state.premium){
  $('motion').hidden=false
  bind($('motion'),async()=>{
   say('Rendering on your device…')
   const v=await animate(view(),type)
   if(videoURL)URL.revokeObjectURL(videoURL)
   const a=$('movie');a.href=videoURL=URL.createObjectURL(v);a.download='MAXI-card.'+type.slice(6);a.hidden=false;say('Your video is ready.')
  })
 }
 reset();historyTools(canvas);document.fonts.ready.then(render)
}
function creator(){
 const channel=$('channel'),idea=$('idea'),topic=$('topic')
 const recent=state.posts?.filter(p=>p.body)||[]
 for(const p of recent)$('source').add(new Option(clip(p.body,54),p.id))
 $('source').onchange=()=>{idea.value=clip(recent[$('source').selectedIndex].body,260)}
 topic.onchange=()=>{
  $('recent').hidden=topic.selectedIndex!==7||!recent.length
  if(!$('recent').hidden&&!idea.value.trim())$('source').onchange()
  $('ideaHint').hidden=true
  idea.placeholder=prompts[topic.selectedIndex];render()
 }
 $('prompt').onclick=()=>{
  const i=ideaIndex++%7
  topic.selectedIndex=i
  topic.onchange()
  $('ideaHint').textContent=prompts[i]
  $('ideaHint').hidden=false
  $('prompt').textContent='Another idea'
  idea.placeholder='Write your answer here'
  idea.focus()
 }
 if(window.LanguageModel)LanguageModel.availability(modelOptions).then(result=>{
  if(result==='available')$('aiRow').hidden=false
 }).catch(()=>{})
 channel.onchange=()=>{$('copy').value=drafts[channel.selectedIndex]}
 $('copy').oninput=()=>{drafts[channel.selectedIndex]=$('copy').value}
 bind($('make'),async()=>{
  const text=idea.value.trim(),index=topic.selectedIndex
  if(!text){idea.focus();throw Error('Add your idea first.')}
  if(writing)return
  writing=true;quota()
  try{
   const localAI=$('ai').checked&&!$('aiRow').hidden
   Object.assign(state,await call({action:'generate'}))
   let caption=text,mode='Template pack ready'
   if(localAI)try{caption=await refine(LanguageModel,text,kit);mode='On-device draft · Review facts before sharing'}catch{mode='On-device AI unavailable · Template pack ready'}
   check();drafts=pack(caption,index,kit);channel.selectedIndex=0;channel.onchange()
   $('mode').textContent=mode;$('copyArea').hidden=false
   $('headline').value=clip(text,60);render();say('Six drafts ready. Review before sharing.')
   $('copyArea').scrollIntoView({block:'nearest'})
  }finally{writing=false}
 })
 bind($('copyText'),async()=>{
  try{await navigator.clipboard.writeText($('copy').value);say('Copied.')}
  catch{$('copy').select();say('Select Copy to finish.')}
 })
 $('plan').onclick=()=>addDraft($('copy').value)
}
function addDraft(caption){
 if(!state.premium)return show('week')
 const i=week.findIndex(d=>!d.body.trim())
 if(i<0)return say('Your week is full. Edit a day in My week.')
 week[i].body=caption;days(i);show('week');say('Draft added. Save drafts to keep it.')
}
function dateKey(offset){
 const d=new Date();d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function days(open){
 $('days').replaceChildren()
 week.forEach((d,i)=>{
  const el=document.createElement('details')
  el.open=i===open
  el.innerHTML='<summary></summary><textarea maxlength="800" rows="4" aria-label="Draft for '+d.day+'"></textarea><div class="row"><button>Use in Create</button><button>Calendar reminder</button></div>'
  const field=el.querySelector('textarea'),[use,calendar]=el.querySelectorAll('button')
  field.value=d.body
  field.oninput=()=>{d.body=field.value;el.querySelector('summary').textContent=new Date(d.day+'T12:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})+' · '+clip(d.body||'Add draft',50)}
  field.oninput()
  use.onclick=()=>{$('idea').value=clip(d.body,260);show('create');$('idea').focus()}
  calendar.onclick=()=>{
   if(!d.body.trim())return say('Add a draft first.')
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([reminder(d.day,d.body)],{type:'text/calendar'}))
   a.download='MAXI-'+d.day+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  if(state.premium){
   const when=document.createElement('input'),button=document.createElement('button')
   when.type='time';when.setAttribute('aria-label','Local posting time');button.textContent='Schedule text on the Floor'
   let key='',prior=''
   bind(button,async()=>{
    check()
    const due=new Date(d.day+'T'+when.value).getTime()
    if(!d.body.trim()||!(due>Date.now()))throw Error('Add text and choose a future time.')
    if(!confirm('Publish this text publicly on the Floor at '+new Date(due).toLocaleString()+'?\n\n'+d.body))return
    if(prior!==due+d.body){key=crypto.randomUUID();prior=due+d.body}
    await api('/floor/scheduled',{action:'create',key,body:d.body,due})
    button.hidden=when.hidden=true;say('Scheduled. Manage it in MAXI Desk.')
   })
   el.append(when,button)
  }
  $('days').append(el)
 })
}
function planner(){
 week=Array.from({length:7},(_,i)=>{const day=dateKey(i);return {day,body:state.plan?.find(p=>p.day===day)?.body||''}})
 const posts=state.posts||[],top=[...posts].sort((a,b)=>b.likes+b.replies-a.likes-a.replies)
 $('policy').textContent=state.holder?'All times are local. Only explicitly scheduled text publishes. Manage your queue in MAXI Desk.':'Save drafts and add reminders to your calendar. Schedule text after 24 hours with a verified email or Google account. Membership is checked again at posting. Manage the queue in MAXI Desk.'
 $('suggest').textContent=top.length?'Today’s idea · Follow up on “'+clip(top[0].body||'your recent post',70)+'”':'Today’s idea · '+prompts[0]
 $('fill').onclick=()=>{const ideas=suggestions(kit,top);week.forEach((d,i)=>{if(!d.body.trim())d.body=ideas[i]});days(0);say('Empty days filled with prompts. Edit before using.')}
 bind($('saveWeek'),()=>save());days()
 const now=Date.now(),daysAgo=p=>(now-Date.parse(p.created_at?.replace(' ','T')+'Z'))/86400000
 const weekPosts=posts.filter(p=>daysAgo(p)<7),prior=posts.filter(p=>daysAgo(p)>=7&&daysAgo(p)<14)
 const delta=weekPosts.length-prior.length
 $('summary').textContent=state.posts?'This week you shared '+weekPosts.length+' personal post'+(weekPosts.length===1?'':'s')+' ('+(delta===0?'same as the previous seven days':Math.abs(delta)+(delta>0?' more':' fewer')+' than the previous seven days')+'). '+(weekPosts.length?'Try a follow-up to your strongest conversation.':'Start by sharing one thing you finished.'):'Post history is unavailable.'
 const stats={'Profile visits · 7 days':state.opens?.profiles??0,'Post link opens · 7 days':state.opens?.posts??0,'New followers · 7 days':state.followers?.week,'Incoming handshakes · 7 days':state.requests,'Personal posts · 30 days':state.posts?.length,'Likes + replies':state.posts?.reduce((n,p)=>n+p.likes+p.replies,0)}
 for(const [key,v] of Object.entries(stats))$('metrics').insertAdjacentHTML('beforeend','<div><b>'+esc(v??'—')+'</b>'+key+'</div>')
 $('best').innerHTML=top.slice(0,3).map(p=>'<p><a href="'+esc(shareURL('post',p.id))+'">'+esc(clip(p.body||'Open post',110))+'</a><br>'+p.likes+' likes · '+p.replies+' replies</p>').join('')||'<p>Post on the Floor to start seeing conversations here.</p>'
}
function press(){
 const sheet=$('sheet')
 sheet.replaceChildren()
 if(avatar){const img=document.createElement('img');img.src=avatar.src;img.width=img.height=90;sheet.append(img)}
 function add(tag,text){const el=document.createElement(tag);el.textContent=text;sheet.append(el)}
 add('h1',kit.name);add('p',kit.bio)
 for(const [key,value] of Object.entries({Audience:kit.audience,Projects:kit.projects,Highlights:kit.wins,Contact:kit.contact,Website:kit.link,Followers:state.followers?.total,Profile:state.profile.public?shareURL('profile',state.owner):''})){
  if(value||value===0){add('h2',key);add('p',value)}
 }
 sheet.style.borderColor=kit.color
 $('print').onclick=()=>window.print()
}
async function boot(){
 if(!session){
  $('loading').innerHTML='<h1>Design a post</h1><p>Turn an idea into six drafts and a shareable graphic. Start with three packs a month.</p><button class="primary" id="login">Sign in to create</button><p>Making a podcast? <a href="/studio/record/">Open Podcast</a></p>'
  if(currentTab()==='clips'){
   $('loading').querySelector('h1').textContent='Clip desk'
   $('loading').querySelector('p').textContent='Turn your transcript into clip ideas and editable captions. Your source stays in this tab.'
   $('login').textContent='Sign in to find moments'
  }
  if(currentTab()==='brand'){
   $('loading').querySelector('h1').textContent='Brand kit'
   $('loading').querySelector('p').textContent='Choose a color, typeface and logo. See how they look on a post before saving.'
   $('login').textContent='Sign in to try it'
  }
  $('login').onclick=login;return
 }
 state=await call()
 const p=state.profile
 kit=state.kit||{name:clip(p.name||p.handle||'MAXI member',48),bio:clip(p.bio||'',280),voice:'Conversational',color:'#183ec6',font:'Display',projects:'',wins:'',audience:'',contact:'',link:'',logo:''}
 $('tier').textContent=state.holder?'Holder':state.premium?'MAXI+':'Upgrade'
 $('welcome').textContent='My Brand  /  '+kit.name
 if(state.premium&&state.posts?.length){
  const last=state.posts[0]
  const nudge=document.createElement('button')
  nudge.className='plain'
  nudge.textContent='Follow up on my latest post'
  nudge.onclick=()=>{ $('topic').selectedIndex=7;$('topic').onchange();$('idea').value=clip(last.body||'',260);$('idea').focus() }
  $('prompt').after(nudge)
 }
 if(p.public){
  const url=publicURL('profile',state.owner)
  const link=await checkedPreview(url,shareURL('profile',state.owner))
  qr=code(link)
  try{
   const r=await fetch(url+'/public.json',{credentials:'omit',signal:AbortSignal.timeout(3500)})
   if(r.ok)state.portrait=(await r.json()).portrait
  }catch{}
 }
 const me=(await api('/auth/me').catch(()=>null))?.profile
 check()
 state.portrait=me?.avatarUrl||state.portrait||me?.nftImage
 avatar=await image(kit.logo||state.portrait)
 if(!avatar&&me?.nftImage)avatar=await image(me.nftImage)
 check()
 for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>show(b.dataset.go)
 if(state.premium)planner()
 brandTools(tiles);editor();creator();quota()
 const gallery=document.createElement('div')
 gallery.className='tf-gallery';gallery.setAttribute('aria-label','Personalized templates')
 $('today').before(gallery)
 const choices=()=>[
  ['Spotlight',0,kit.bio||me?.headline||'Meet '+kit.name,'Electric','View my profile'],
  ['Contact card',1,me?.headline||me?.skills?.join(' · ')||kit.projects||kit.name,'Paper','Connect with '+kit.name],
  ['Podcast',4,'In conversation with '+kit.name,'After dark','Join the conversation'],
  ['Community',2,kit.projects||'Build with '+kit.name,'Street','Meet the team'],
  ['Milestone',6,kit.wins||(me?.totalClockIns?me.totalClockIns+' shifts on MAXI Friends':kit.name+' on MAXI Friends'),'Paper','See my work'],
  ['Live',4,kit.name+' goes live','Electric','Watch on MAXI Friends'],
  ['Portfolio',0,kit.projects||me?.headline||'Work by '+kit.name,'Street','Explore my portfolio'],
  ['Quote',7,state.posts?.find(p=>p.body)?.body||kit.bio||kit.name,'After dark','Read my posts'],
  ['Weekly recap',6,state.posts?state.posts.filter(p=>Date.now()-Date.parse(p.created_at)<604800000).length+' posts this week':'This week with '+kit.name,'Paper','Catch up with me']
 ]
 const detail=document.createElement('details'),more=document.createElement('div')
 more.className='tf-gallery';detail.append(Object.assign(document.createElement('summary'),{textContent:'More designs'}),more)
 gallery.after(detail)
 function tiles(){
  gallery.replaceChildren();more.replaceChildren()
  choices().forEach(([label,index,text,look,cta],i)=>{
   const b=document.createElement('button'),thumb=document.createElement('canvas')
   thumb.setAttribute('aria-hidden','true');b.type='button'
   if(!state.premium&&!['Electric','Paper'].includes(look))look=i%2?'Paper':'Electric'
   const opts={...view(),shape:'Square',tag:label,title:clip(text,60),look,cta,photo:avatar,x:.79,y:.43,zoom:.83}
   const source=document.createElement('canvas')
   paint(source,opts);thumb.width=thumb.height=270;thumb.getContext('2d').drawImage(source,0,0,270,270);source.width=0
   b.append(thumb,label);(i<3?gallery:more).append(b)
   b.onclick=()=>{
    if($('idea').value.trim()&&$('idea').value!==clip(text,260)&&!confirm('Replace your current text with this design?'))return
    for(const item of document.querySelectorAll('.tf-gallery button'))item.setAttribute('aria-pressed',String(item===b))
    $('topic').selectedIndex=index;$('topic').onchange()
    $('idea').value=clip(text,260);$('look').value=look;$('cta').value=cta;$('headline').value=opts.title
    $('headline').dispatchEvent(new Event('change',{bubbles:true}));render()
    if(matchMedia('(max-width:740px)').matches)$('card').scrollIntoView({block:'center'})
   }
  })
 }
 tiles()
 const selected=new URLSearchParams(location.search).get('design')
 if(selected==='podcast')gallery.children[2].click()
 if(selected==='live')more.children[2].click()
 if(new URLSearchParams(location.search).has('today')){
  const box=$('today')
  box.hidden=false
  box.innerHTML='<b>Today’s starting points</b><small>Pick one to edit. No pack is used until you create.</small>'
  const recent=state.posts?.find(p=>p.body)
  const start=new Date().getDay()
  const options=[
   [0,kit.bio||'I’m working on '],
   [1,kit.projects||'One problem I can help solve is '],
   [2,'What’s one thing '+(kit.audience||'our community')+' should build together?'],
   [6,kit.wins||'One thing I finished this week is '],
   [4,'Join me for a conversation about ']]
  const picks=[recent?[7,recent.body]:options[start%5],options[(start+1)%5],options[(start+2)%5]]
  for(const [i,text] of picks){
   const button=document.createElement('button')
   button.textContent=clip(text,74)
   button.onclick=()=>{ $('topic').selectedIndex=i;$('topic').onchange();$('idea').value=clip(text,260);$('idea').focus() }
   box.append(button)
  }
 }
 const post=new URLSearchParams(location.search).get('post')
 if(post&&/^[1-9]\d{0,14}$/.test(post)){
  const match=state.posts?.find(x=>String(x.id)===post)
  $('topic').selectedIndex=7;$('topic').onchange()
  if(match)$('idea').value=clip(match.body||'',260)
  else try{
   const r=await fetch(publicURL('post',post)+'/public.json',{credentials:'omit',signal:AbortSignal.timeout(3500)})
   if(r.ok){const data=await r.json();$('idea').value=clip(data.detail||data.headline||'',260)}
  }catch{}
 }
 $('loading').hidden=true;$('workspace').hidden=false;show(currentTab(),false)
 window.addEventListener('hashchange',()=>show(currentTab(),false))
}
boot().catch(err=>{console.warn('Studio load failed',err.message);$('loading').innerHTML='<h1>Studio unavailable</h1><p>Your drafts have not been changed.</p><button id="retry">Try again</button> <a href="/">Back to Floor</a>';$('retry').onclick=()=>location.reload()})

function historyTools(canvas){
 const keys=['headline','cta','accent','align','typeSize','zoom','look','shape']
 const read=()=>({fields:Object.fromEntries(keys.map(k=>[k,$(k).value])),x:art.x,y:art.y})
 const stack=[read()]
 let at=0
 function refresh(){
  $('undo').disabled=at===0
  $('redo').disabled=at===stack.length-1
 }
 function record(){
  const value=read()
  if(JSON.stringify(stack[at])===JSON.stringify(value))return
  stack.splice(at+1);stack.push(value)
  if(stack.length>40)stack.shift()
  at=stack.length-1;refresh()
 }
 function restore(value){
  for(const k of keys)$(k).value=value.fields[k]
  Object.assign(art,{x:value.x,y:value.y,zoom:Number($('zoom').value)/100})
  render();refresh()
 }
 for(const k of keys)$(k).addEventListener('change',record)
 canvas.addEventListener('lostpointercapture',record)
 canvas.addEventListener('keyup',record)
 $('reset').addEventListener('click',record)
 $('undo').onclick=()=>{if(at)restore(stack[--at])}
 $('redo').onclick=()=>{if(at<stack.length-1)restore(stack[++at])}
 $('saveLayout').onclick=()=>{
  const a=document.createElement('a')
  a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({layout:1,...read()}))
  a.download='maxi-layout.json';a.click()
 }
 $('openLayout').onclick=()=>$('layoutInput').click()
 $('layoutInput').onchange=async ev=>{
  const file=ev.target.files[0];ev.target.value=''
  if(!file)return
  try{
   if(file.size>8000)throw Error()
   const v=JSON.parse(await file.text());check()
   if(v.layout!==1||!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.x<0||v.x>1||v.y<0||v.y>1)throw Error()
   for(const k of keys){
    const el=$(k),val=v.fields[k]
    if(typeof val!=='string'||val.length>(el.maxLength>0?el.maxLength:80))throw Error()
    if(el.options&&![...el.options].some(o=>o.value===val))throw Error()
    if(el.type==='range'&&(!Number.isInteger(+val)||+val<+el.min||+val>+el.max))throw Error()
   }
   if(!/^#[\da-f]{6}$/i.test(v.fields.accent))throw Error()
   record();restore(v);record();say('Layout opened. Add your image separately.')
  }catch{say('Choose a MAXI layout compatible with your plan.')}
 }
 $('openFloor').onclick=async e=>{
  e.preventDefault();check()
  try{await navigator.clipboard.writeText($('copy').value);check();location.assign('/')}
  catch{$('copy').select();say('Copy the text, then paste it on the Floor.')}
 }
}
