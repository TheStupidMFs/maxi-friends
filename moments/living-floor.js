import {clock,picks,quiet,categories,socialCounts} from './living.js'
import {showRecap,postLink} from './catch-up.js?v=pulse1'
import {newPosts,unchangedBatch} from './post-updates.js?v=pulse1'
import {presence} from './floor.js?v=pulse1'
import {modal} from './dialog.js'
const {api,token,login,esc:e}=window.MF
const row=(p,label)=>'<a class="lf-row" href="/?post='+p.id+'"><small>'+e(label)+'</small><strong>'+e(p.author||p.displayName)+'</strong><span>'+e((p.body||'Photo post').slice(0,150))+'</span></a>'
function write(text,dialog){
 if(!token()){dialog.close();login();return}
 const gate=document.querySelector('.floor-main .floor-posting-gate')
 const field=document.querySelector('.floor-main .floor-composer textarea')||gate?.previousElementSibling?.shadowRoot?.querySelector('textarea')
 const out=dialog.querySelector('output')
 if(!field||!field.getClientRects().length||field.disabled||field.readOnly){out.textContent='Posting is unavailable for this account right now.';return}
 if(field.value.trim()&&!field.value.includes(text)){out.textContent='Your draft is safe. Finish or clear it before starting another post.';return}
 dialog.close()
 if(!field.value.trim()){
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,text+'\n')
  field.dispatchEvent(new Event('input',{bubbles:true}))
 }
 field.focus();field.scrollIntoView({block:'center'})
}
let cleanup
export function living(el,state,showCreators,prefs){
 cleanup?.()
 let disposed=false
 const id=Number(state?.person?.id),identity=token(),valid=()=>!disposed&&el.isConnected&&identity===token()&&location.pathname==='/'
 const extras=el.querySelector('.floor-extras')
 // The floor worker returns UTC timestamps with whole-second precision.
 const owner=identity?id:null, since=Math.floor(Date.now()/1000)*1000
 const panel=document.createElement('div')
 panel.className='lf-now'
 const key='mf.floor.updates.'+id
 let selected=[],revision=0
 try{if(id)selected=Object.keys(categories).filter(k=>(localStorage.getItem(key)||'').split(',').includes(k))}catch{}
 let verifyRecap,posts=[],loaded=false,first=null,busy=false,active,unread=0,last=0
 panel.innerHTML='<button type="button" class="lf-question"><small></small><strong></strong></button><div class="lf-badges"><button type="button" hidden class="lf-new" aria-haspopup="dialog"></button><a hidden href="/alerts/" class="lf-alert"></a></div>'
 const quick=el.querySelector('.floor-quick')
 if(quick)quick.prepend(panel)
 else extras.before(panel)
 const question=panel.querySelector('.lf-question'),fresh=panel.querySelector('.lf-new'),alert=panel.querySelector('.lf-alert')
 extras.querySelector('summary').after(question)
 function paint(){
  const c=clock()
  el.dataset.sky=c.zone
  if(question.dataset.day!==c.tag){
   question.dataset.day=c.tag
   question.children[0].textContent=c.label
   question.children[1].textContent=c.question
  }
 }
 paint()
 function show(){
  if(!valid())return
  const c=clock(),d=active=modal(c.label)
  d.classList.add('lf-modal')
  const replies=posts.filter(p=>(p.body||'').includes(c.tag))
  const proposals=posts.filter(p=>/^#AskMAXI\s/i.test(p.body||''))
  const highlights=picks(posts)
  const section=d.querySelector('section')
  section.innerHTML=
   '<h2>'+e(c.question)+'</h2><p>Post your answer on the public Floor. You can edit it before posting.</p><button class="lf-start">'+(identity?'Write an answer':'Sign in to answer')+'</button><output role="status"></output>'+
   (id&&c.label==='Sunday recap'?'<a class="lf-row" href="/community/#wrapped">See your weekly recap</a>':'')+
   (replies.length?'<h3>Recent answers</h3>'+replies.map(p=>row(p,c.label)).join(''):'')+
   (highlights.length?'<h3>Worth a look</h3><p>From recent Floor posts visible to you.</p>'+highlights.map(({item,label})=>row(item,label)).join(''):'')+
   '<details><summary>Suggest a question</summary><p>Share a question publicly with #AskMAXI. Suggestions appear here for the community to discuss.</p><button class="lf-suggest">Draft a suggestion</button>'+proposals.slice(0,4).map(p=>row(p,'Suggestion')).join('')+'</details>'+
   (id?'<details><summary>Floor alerts</summary><p>Choose what appears on this device.</p>'+Object.entries(categories).map(([k,v])=>'<label><input type="checkbox" value="'+k+'" '+(selected.includes(k)?'checked':'')+'> '+v+'</label>').join('')+'<p>Count recent unread replies, mentions and community activity while the Floor is open. Quiet hours use this device’s time.</p><a href="/alerts/">Notification settings</a></details>':'')
  section.querySelector('.lf-start').onclick=()=>write(c.question+' '+c.tag,d)
  section.querySelector('.lf-suggest').onclick=()=>write('#AskMAXI',d)
  const boxes=[...section.querySelectorAll('input')]
  for(const checkbox of boxes)checkbox.onchange=()=>{
   const next=boxes.filter(x=>x.checked).map(x=>x.value)
   try{localStorage.setItem(key,next.join(','))}catch{checkbox.checked=!checkbox.checked;section.querySelector('output').textContent='Device settings unavailable.';return}
   selected=next;alert.hidden=true;revision++
   if(selected.length)notifications()
  }
 }
 question.onclick=show
 let verifyList,confirmed=0
 // Background tabs can sleep through many refreshes. Recheck before displaying
 // a preview if the last successful feed load is more than two polls old.
 const recent=()=>confirmed>0&&Date.now()-confirmed<120000
 function preview(){
  const items=recent()?newPosts(posts,owner,first,since):[]
  fresh.hidden=!items.length
  fresh.textContent=items.length+' new post'+(items.length===1?'':'s')
  return items
 }
 fresh.onclick=()=>{
  if(!valid()||document.hidden||active?.open)return
  const items=preview()
  if(!items.length)return
  const d=active=modal('New on the Floor')
  d.classList.add('lf-modal','lf-posts','return-dialog')
  const current=()=>d.open&&valid()&&recent()&&unchangedBatch(items,posts,owner,since)
  const section=d.querySelector('section')
  for(const post of items)section.append(postLink({post,reason:'New post'},el,current))
  first=items[0].id
  fresh.hidden=true
  verifyList=()=>{if(!current())d.close()}
  d.addEventListener('close',()=>{
   if(active!==d)return
   active=verifyList=undefined
   if(valid()&&document.activeElement===document.body)
    (fresh.hidden?extras.querySelector('summary'):fresh).focus({preventScroll:true})
  },{once:true})
 }
 async function notifications(){
  if(!selected.length||!valid())return
  const request=++revision
  try{
   const data=await api('/notifications?unread=1')
   if(!valid()||revision!==request)return
   const counts=socialCounts(data.items,data.preferences,selected)
   unread=Object.values(counts).reduce((a,b)=>a+b,0)
   alert.hidden=!unread||quiet(data.preferences)
   alert.textContent=Object.keys(counts).length===1?unread+' · '+categories[Object.keys(counts)[0]]:unread+' social alerts'
   alert.title=alert.textContent
  }catch{if(request===revision)alert.hidden=true}
 }
 // Feed previews have no independent permission or cache. Retire them
 // together on load failure and prevent late responses reviving a disposed view.
 function clearPosts(){
  verifyRecap?.()
  fresh.hidden=true
  posts=[]
  confirmed=0
  verifyList?.()
  showCreators?.(posts)
 }
 async function refresh(){
  if(!valid()){dispose();return}
  if(document.hidden||busy||Date.now()-last<55000)return
  if(!recent()){fresh.hidden=true;verifyList?.()}
  paint()
  busy=true;last=Date.now()
  notifications()
  try{
   const data=await api('/floor/posts?living=1')
   if(!valid()){dispose();return}
   posts=data.items.filter(p=>Number.isSafeInteger(p?.id)&&p.id>0)
   confirmed=Date.now()
   verifyRecap?.(posts)
   if(!loaded){
    if(identity)verifyRecap=showRecap(el,posts,id,prefs,valid)
    const showing=Array.from(document.querySelectorAll('.floor-main .feed .floor-post[data-post]'),p=>Number(p.dataset.post)).filter(Number.isSafeInteger)
    first=Math.max(0,...posts.map(p=>p.id),...showing);loaded=true
   }
   verifyList?.()
   preview()
   pulse({detail:presence()})
   const highlight=picks(posts).find(p=>p.label==='Yesterday’s highlight')
   const face=el.querySelector('.bell-face')
   if(face)face.dataset.yesterday=highlight?.item.id||''
   if(showCreators)showCreators(posts)
   document.dispatchEvent(new Event('maxi:refresh-reactions'))
  }catch{if(!disposed)clearPosts()}
  finally{busy=false}
 }
 function pulse(ev){
  if(!valid())return
  const online=(Array.isArray(ev.detail?.friends)?ev.detail.friends:[]).map(f=>Number(f?.id))
  for(const link of document.querySelectorAll('.floor-post a.post-avatar')){
   const here=online.includes(Number(link.pathname.split('/')[2]))
   link.classList.toggle('lf-online',here)
   if(here)link.title='Online now'
   else if(link.title==='Online now')link.removeAttribute('title')
  }
 }
 function clear(){if(!valid())dispose()}
 const timer=setInterval(refresh,60000)
 const dispose=()=>{
  if(disposed)return
  disposed=true
  clearInterval(timer)
  document.removeEventListener('maxi:floor-presence',pulse)
  document.removeEventListener('visibilitychange',refresh)
  window.removeEventListener('storage',clear)
  active?.close();panel.remove()
  clearPosts()
 }
 cleanup=dispose
 document.addEventListener('maxi:floor-presence',pulse)
 pulse({detail:presence()})
 document.addEventListener('visibilitychange',refresh)
 window.addEventListener('storage',clear)
 refresh()
 return dispose
}
