import {clock,picks,quiet,categories,socialCounts} from './living.js'
import {showRecap} from './catch-up.js?v=return1'
import {presence} from './floor.js?v=living1'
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
 const panel=document.createElement('div')
 panel.className='lf-now'
 const key='mf.floor.updates.'+id
 let selected=[],revision=0
 try{if(id)selected=Object.keys(categories).filter(k=>(localStorage.getItem(key)||'').split(',').includes(k))}catch{}
 let verifyRecap,posts=[],loaded=false,first=null,busy=false,active,unread=0,last=0,online=[],total
 panel.innerHTML='<button type="button" class="lf-question"><small></small><strong></strong></button><div class="lf-badges"><button hidden class="lf-new"></button><a hidden href="/alerts/" class="lf-alert"></a></div>'
 extras.before(panel)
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
 function show(mode){
  if(!valid())return
  const c=clock(),daily=mode==='day',d=active=modal(daily?c.label:'New on the Floor')
  d.classList.add('lf-modal')
  const replies=posts.filter(p=>(p.body||'').includes(c.tag))
  const proposals=posts.filter(p=>/^#AskMAXI\s/i.test(p.body||''))
  const highlights=picks(posts)
  const section=d.querySelector('section')
  section.innerHTML=daily?
   '<h2>'+e(c.question)+'</h2><p>Post your answer on the public Floor. You can edit it before posting.</p><button class="lf-start">'+(identity?'Write an answer':'Sign in to answer')+'</button><output role="status"></output>'+
   (id&&c.label==='Sunday recap'?'<a class="lf-row" href="/community/#wrapped">See your weekly recap</a>':'')+
   (replies.length?'<h3>Recent answers</h3>'+replies.map(p=>row(p,c.label)).join(''):'')+
   (highlights.length?'<h3>Worth a look</h3><p>From recent Floor posts visible to you.</p>'+highlights.map(({item,label})=>row(item,label)).join(''):'')+
   '<details><summary>Suggest a question</summary><p>Share a question publicly with #AskMAXI. Suggestions appear here for the community to discuss.</p><button class="lf-suggest">Draft a suggestion</button>'+proposals.slice(0,4).map(p=>row(p,'Suggestion')).join('')+'</details>'+
   (id?'<details><summary>Floor alerts</summary><p>Choose what appears on this device.</p>'+Object.entries(categories).map(([k,v])=>'<label><input type="checkbox" value="'+k+'" '+(selected.includes(k)?'checked':'')+'> '+v+'</label>').join('')+'<p>Count recent unread replies, mentions and community activity while the Floor is open. Quiet hours use this device’s time.</p><a href="/alerts/">Notification settings</a></details>':''):
   posts.filter(p=>p.id>first&&!p.mine).map(p=>row(p,'New post')).join('')
  if(!daily){first=Math.max(first,...posts.map(p=>p.id));fresh.hidden=true;return}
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
 question.onclick=()=>show('day')
 fresh.onclick=()=>show('posts')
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
  }catch{if(request===revision)alert.hidden=true}
 }
 // Feed previews have no independent permission or cache. Retire them
 // together on load failure and prevent late responses reviving a disposed view.
 function clearPosts(){
  verifyRecap?.()
  fresh.hidden=true
  posts=[]
  showCreators?.(posts)
 }
 async function refresh(){
  if(!valid()){dispose();return}
  if(document.hidden||busy||Date.now()-last<55000)return
  paint()
  busy=true;last=Date.now()
  notifications()
  try{
   const data=await api('/floor/posts?living=1')
   if(!valid()){dispose();return}
   posts=data.items.filter(p=>Number.isSafeInteger(p.id)&&p.id>0)
   verifyRecap?.(posts)
   if(!loaded){
    if(identity)verifyRecap=showRecap(el,posts,id,prefs,valid)
    const showing=Array.from(document.querySelectorAll('.floor-main .feed .floor-post[data-post]'),p=>Number(p.dataset.post))
    first=Math.max(0,...posts.map(p=>p.id),...showing);loaded=true
   }
   const count=posts.filter(p=>p.id>first&&!p.mine).length
   fresh.hidden=!count;fresh.textContent='Show '+count+' new post'+(count===1?'':'s')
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
  const {friends,shifts}=ev.detail
  online=friends.map(f=>Number(f.id))
  for(const link of document.querySelectorAll('.floor-post a.post-avatar')){
   const here=online.includes(Number(link.pathname.split('/')[2]))
   link.classList.toggle('lf-online',here)
   if(here)link.title='Online now'
   else if(link.title==='Online now')link.removeAttribute('title')
  }
  const display=el.querySelector('.punch-meta')
  if(total!=null&&shifts>total&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
   display?.animate([{opacity:.6},{opacity:1}],{duration:500})
  total=shifts
  const label=extras.querySelector('summary span')
  if(label&&!label.classList.contains('pulse-new'))label.textContent=online.length?online.length+' online · Pulse':'Boiler Room · Pulse'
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
