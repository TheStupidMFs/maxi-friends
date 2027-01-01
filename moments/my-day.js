// A suggestion is not a reward. Only the current day's activity response can
// supply mission progress or XP. Keep private calendar and asset names off the Floor.
import {plans} from '../daily-plans.js?v=nav3'

const roles = {
 Creator: ['post','reply','connect','conversation'],
 Builder: ['connect','post','reply','conversation'],
 Professional: ['connect','reply','post','conversation'],
 'Market watcher': ['reply','post','conversation','connect'],
 Explore: ['reply','connect','post','conversation']
}
const prompts = {
 Creator: ['Show the rough cut and the finished version. Which edit made the biggest difference?',
           'Share a trick you use to keep people watching past the first five seconds.',
           'What would you teach someone recording their first episode?'],
 Builder: ['Show one thing you shipped this week and ask what people would change.',
           'What did your first user try to do that you hadn’t planned for?',
           'Share a problem your project solves in one sentence.'],
 Professional: ['Show a before and after from your work. What changed for the client?',
                'Which part of your craft looks easy until someone tries it?',
                'What’s one question you always ask before taking on a project?'],
 'Market watcher': ['What changed your mind about a market this week?',
                    'Pick two charts and explain one difference you noticed.',
                    'Teach one chart term you wish you knew when you started.'],
 Explore: ['Share the last thing you learned from someone here.',
           'What are you working on that a second pair of eyes could help with?',
           'Which community got you started, and why did you stay?']
}
const topics = {
 Art:'art',Crypto:'crypto',Tech:'tech',Business:'business',Media:'media'
}
const actions = {
 post: ['Write a post','Write a post'],
 reply: ['Join a thread','Find a post'],
 connect: ['Meet someone','Find people','/district/#people'],
 conversation: ['Ask the Floor','Write a question']
}

export function dailyChoices({day,activity,focus,tracked}){
 const role=Object.hasOwn(roles,focus?.role)?focus.role:'Explore'
 const topic=Object.hasOwn(topics,focus?.topic)?topics[focus.topic]:''
 const index=Math.floor(Date.parse(day+'T12:00:00Z')/86400000)%3
 const list=activity?.day===day&&Array.isArray(activity.tasks)?activity.tasks:[]
 const valid=list.length===3&&new Set(list.map(t=>t?.key)).size===3&&list.every(t=>
  t&&Object.hasOwn(actions,t.key)&&typeof t.done==='boolean'&&typeof t.label==='string'&&t.label.trim()&&Number.isSafeInteger(t.xp)&&t.xp>0)
 const tasks=valid?roles[role].map(k=>list.find(t=>k===t.key&&!t.done)).filter(Boolean):[]
 const count=valid?list.length-tasks.length:null
 if(count===3)return {count,items:[{key:'complete',short:'All 3 done',title:'Daily missions complete',idea:'Take a look at your progress or plan your next session.',label:'View progress',href:'/shift/#missions'}]}
 if(!valid){
  const fallback={
   Creator:['Plan a show','Choose a date and a topic for your next recording.','Add event','/calendar#add'],
   Builder:['Pitch an idea','What would you build if you found the right teammate today?','Open Boiler Room','/boiler/'],
   Professional:['Find new work','Look for an opening where you can show a sample of your work.','See openings','/district/#jobs'],
   'Market watcher':tracked?['Review markets','Compare the markets you follow before writing about them.','My watchlist','/markets/?watchlist=1']:['Follow a coin','Star the coins you want to see in your daily brief.','Explore markets','/markets/'],
   Explore:['Meet someone','Find a creator who shares your interests.','Find people','/district/#people']
  }[role]
  const [short,idea,label,href]=fallback
  return {count,items:[{key:'suggestion',short,title:short,idea,label,href}]}
 }
 const field=topic||({Creator:'content',Builder:'projects',Professional:'work','Market watcher':'markets'})[role]
 const ideas={
  post:prompts[role][index],
  reply:tracked&&role==='Market watcher'?'Find a discussion about a coin on your watchlist. Ask what would change the author’s view.':
    field?'Find a post about '+field+'. Ask how the creator got started or share a detail they might have missed.':'Find a post that made you curious. Ask the author what happened next.',
  connect:field?'Find someone interested in '+field+' and send a handshake. It counts when you both connect.':'Send a handshake to a creator you’d like to work with. It counts when you both connect.',
  conversation:'Invite someone to weigh in on two options. This mission counts when another member replies to you.'
 }
 return {count,items:tasks.map(t=>{
  const [short,label,href]=actions[t.key]
  return {key:t.key,short,title:t.label,idea:ideas[t.key],label,href,xp:t.xp}
 })}
}

function goToFloor(key,output,owner){
 const floor=document.querySelector('.floor-main')
 const gate=floor?.querySelector('.floor-posting-gate')
 const field=floor?.querySelector('.floor-composer textarea')||gate?.previousElementSibling?.shadowRoot?.querySelector('textarea')
 const feed=key==='reply'
 const target=feed?Array.from(floor?.querySelectorAll('.feed .floor-post')||[]).find(e=>{
  const author=e.querySelector('.post-author')?.pathname
  return e.getClientRects().length&&author&&author!=='/people/'+owner
 }):field
 if(!target||target.disabled||target.readOnly||!target.getClientRects().length){
  output.textContent=feed?'No posts are visible yet. Try another feed tab.':'Posting isn’t available here right now.'
  return
 }
 // Never replace a draft, trigger a reaction or send a post.
 if(feed&&!target.hasAttribute('tabindex'))target.tabIndex=-1
 target.focus({preventScroll:true})
 target.scrollIntoView({block:'center'})
}

export function mountDay(el,{day,owner,focus,tracked,valid}){
 const toggle=el.querySelector('.roof-expand'),panel=el.querySelector('#roof-shift-panel')
 if(!toggle||!panel||!valid())return
 const controller=new AbortController(),options={signal:controller.signal}
 const box=document.createElement('section')
 box.className='md-focus'
 box.setAttribute('aria-label','My day')
 box.innerHTML=`<div class="md-copy">
  <div class="md-line"><b></b><span></span></div>
  <h3></h3><p></p><output></output></div>
  <div class="md-options"><a class="md-action"></a><button type="button" class="md-action"></button>
  <button type="button" class="md-cycle">Next mission<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button></div>`
 panel.prepend(box)
 const get=s=>box.querySelector(s)
 const streak=toggle.querySelector('b').textContent
 const meter=document.createElement('span')
 meter.className='md-track'
 meter.setAttribute('aria-hidden','true')
 meter.innerHTML='<i></i><i></i><i></i>'
 toggle.querySelector('span').replaceChildren(document.createElement('i'),streak)
 toggle.append(meter)
 let current,model,stamp
 const action=get('button.md-action'),link=get('a.md-action'),cycle=get('.md-cycle')
 function select(item){
  const inControls=box.contains(document.activeElement)
  current=item
  get('.md-line b').textContent=model.count==null?'For you':'My day · '+model.count+'/3 done'
  get('.md-line span').textContent=item.xp?'+'+item.xp+' XP':''
  get('h3').textContent=item.title
  get('p').textContent=item.idea
  get('output').textContent=''
  action.hidden=!!item.href
  link.hidden=!item.href
  if(item.href)link.href=item.href
  const active=item.href?link:action
  active.textContent=item.label
  cycle.hidden=model.items.length<2
  if(inControls&&!box.contains(document.activeElement))active.focus({preventScroll:true})
  toggle.querySelector('b').textContent=item.short
  toggle.setAttribute('aria-label','My day, clocked in, '+streak+(model.count==null?'':', '+model.count+' of 3 missions complete')+'. '+item.short)
  meter.hidden=model.count==null
  Array.from(meter.children).forEach((n,i)=>n.classList.toggle('done',i<model.count))
 }
 function update(){
  if(!valid())return
  const next=dailyChoices({day,focus,tracked,activity:window.mfDailyActivity})
  const key=JSON.stringify(next)
  if(stamp===key)return
  stamp=key;model=next
  select(model.items.find(t=>t.key===current?.key)||model.items[0])
 }
 cycle.onclick=()=>{if(valid())select(model.items[(model.items.indexOf(current)+1)%model.items.length])}
 action.onclick=()=>{if(valid())goToFloor(current.key,get('output'),owner)}
 get('.md-copy').setAttribute('aria-live','polite')
 function agenda(){
  if(!valid())return
  const a=el.querySelector('.roof-calendar')
  if(!a)return
  const now=Date.now()
  const next=plans(owner).find(p=>!p.done&&p.at>now&&p.at-now<=86400000)
  let hint=a.querySelector('.md-time')
  if(!next){hint?.remove();return}
  if(!hint){hint=document.createElement('small');hint.className='md-time';a.append(hint)}
  const time=next.start.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
  hint.textContent=next.start.toDateString()===new Date(now).toDateString()?time:'Tomorrow'
 }
 window.addEventListener('mf-activity',update,options)
 window.addEventListener('mf-plans',agenda,options)
 window.addEventListener('focus',agenda,options)
 toggle.addEventListener('click',agenda,options)
 update();agenda()
 return ()=>controller.abort()
}
