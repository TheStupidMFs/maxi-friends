// Private plans stay in this browser. A partner link contains only the selected time.
import {dayString,eventFile} from './account-data.js?v=ticket2'
const kinds=['Podcast','Stream','Meetup','Focus']
const key=id=>'mf.plans.v1.'+id
const valid=id=>Number.isSafeInteger(+id)&&+id>0
// A plan can point back to an existing direct thread. Never put messages,
// names, handles, session credentials or an arbitrary URL in the reference.
export function threadRef(owner,plan){
 const {dmOwner,dmThread,dmPeer}=plan||{}
 if(![dmOwner,dmThread,dmPeer].every(n=>Number.isSafeInteger(n)&&n>0)||
     dmOwner!==owner||dmPeer===owner)return null
 return {dmOwner,dmThread,dmPeer}
}
export async function threadPath(owner,session,plan,get){
 const link=threadRef(owner,plan)
 const current=()=>link&&session&&session===window.MF?.token()&&window.MFAccount?.current()!==false&&
  plans(owner).some(p=>p.uid===plan.uid&&p.dmThread===link.dmThread&&p.dmPeer===link.dmPeer&&p.dmOwner===owner)
 if(!current())return null
 // Use the normal authenticated read. A removed or changed conversation
 // must never send someone to a different chat with the same name.
 const result=await get('/messages/thread?conversationId='+link.dmThread)
 return current()&&result?.canSend===true&&result.otherId===link.dmPeer&&Array.isArray(result.items)
   ?'/inbox/'+link.dmThread:null
}
function readPlans(id,strict=false){
  const raw=JSON.parse(localStorage.getItem(key(id))||'[]')
  const rows=raw.filter(x=>kinds.includes(x.type)&&typeof x.title==='string'&&Number.isFinite(x.at)&&/^plan-[a-f0-9-]{36}$/.test(x.uid))
  if(strict&&rows.length!==raw.length)throw Error('Invalid plan')
  return rows.sort((a,b)=>a.at-b.at).map(x=>{
   const start=new Date(x.at)
   return {...x,source:'Mine',start,key:dayString(start),display:start.toLocaleTimeString([],{hour:'numeric',minute:'2-digit',timeZoneName:'short'})}
  })
}
export function plans(id){
 if(!valid(id))return []
 try{return readPlans(id)}catch{return []}
}
export const when=x=>x.start.toLocaleDateString([],{month:'short',day:'numeric'})+' · '+x.display
export function file(x){
 const body=eventFile(x)
 return x.rem&&[10,30,60].includes(x.rem)?body.replace(/^END:VEVENT$/m,['BEGIN:VALARM','TRIGGER:-PT'+x.rem+'M','ACTION:DISPLAY','DESCRIPTION:MAXI Friends event','END:VALARM','END:VEVENT'].join('\r\n')):body
}
export function exportURL(x){return 'data:text/calendar;charset=utf-8,'+encodeURIComponent(file(x))}
export function series(date,time,n,cadence='weekly'){
 if(!Number.isInteger(n)||n<1||n>12||!['daily','weekdays','weekly','biweekly','monthly'].includes(cadence))throw Error('Choose a repeat schedule.')
 const first=new Date(date+'T'+time)
 if(dayString(first)!==date||first.toTimeString().slice(0,5)!==time)throw Error('Choose a valid future time.')
 if(cadence==='weekdays'&&!(first.getDay()%6))throw Error('Choose a weekday as the first day.')
 let offset=0
 return Array.from({length:n},(_,i)=>{
  const dt=new Date(first)
  if(cadence==='monthly'){
   dt.setMonth(first.getMonth()+i,1)
   dt.setDate(Math.min(first.getDate(),new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate()))
  }else if(cadence==='weekdays'){
   if(i)do{dt.setDate(first.getDate()+(++offset))}while(!(dt.getDay()%6))
  }else dt.setDate(first.getDate()+({daily:1,weekly:7,biweekly:14})[cadence]*i)
  if(!Number.isFinite(+dt)||dt.getFullYear()>9999||dt.toTimeString().slice(0,5)!==time||+dt<=Date.now())throw Error('Choose a valid future time for every occurrence.')
  return +dt
 })
}
function save(id,rows,at){
 if(!valid(id))throw Error('Please sign in again.')
 try{localStorage.setItem(key(id),JSON.stringify(rows.map(row=>{
  const {uid,title,type,at,rem,description,checkin,done,batch,channel}=row
  return {uid,title,type,at,rem,description,checkin,done,batch,channel,...threadRef(id,row)}
 })))}
 catch{throw Error('Storage is unavailable. Allow site storage and try again.')}
 window.dispatchEvent(new CustomEvent('mf-plans',{detail:at}))
}
// Check the latest local schedule at commit time. Save the whole batch or none of it.
export function addPlans(id,session,events){
 if(!valid(id)||!session||session!==window.MF?.token()||window.MFAccount?.current()===false)throw Error('Account changed. Reopen Calendar.')
 if(!events.length)throw Error('Choose at least one event.')
 let existing
 try{existing=readPlans(id,true)}catch{throw Error('Unable to read your saved events. No changes made.')}
 const taken=new Set(existing.map(x=>x.at))
 const created=events.map(({title,type,at,rem,description,checkin})=>{
  if(!kinds.includes(type)||!title.trim()||!Number.isFinite(at)||at<=Date.now())throw Error('Choose a future time for each event.')
  if(taken.has(at))throw Error('Another plan starts on '+new Date(at).toLocaleString()+'. Choose another time.')
  taken.add(at)
  return {uid:'plan-'+crypto.randomUUID(),at,type,title,rem,description,checkin:checkin===true||undefined,start:new Date(at)}
 })
 save(id,[...existing,...created],created[0].at)
 return created
}
export function setDone(id,session,event){
 if(!valid(id)||!session||session!==window.MF?.token()||window.MFAccount?.current()===false)throw Error('Account changed. Reopen Calendar.')
 const rows=readPlans(id,true)
 const item=rows.find(x=>x.uid===event.uid&&x.at===event.at&&x.checkin===true)
 if(!item||item.done!==event.done)throw Error('This check-in changed. Refresh Calendar.')
 item.done=!item.done
 save(id,rows,0)
}
export function edit(id,{type='Meetup',day,original,title='',starts,channel=original?.channel,conversation,onView,returnFocus}={}){
 const session=window.MF?.token()
 if(!valid(id)||!session)return window.MF?.login()
 if(document.querySelector('.day-form'))return
 const linked=threadRef(id,original||conversation)
 if(conversation&&!linked)throw Error('Reopen the conversation to plan a time.')
 const d=document.createElement('dialog')
 d.className='day-form'
 d.setAttribute('aria-labelledby','planTitle')
 d.innerHTML=`<form>
 <div class="dy-row"><strong id="planTitle">${original?'Edit event':'Add event'}</strong><button type="button" aria-label="Close" id="planClose">×</button></div>
 ${linked?'<p class="dy-note" id="planChat">Your plan links back to the chat. No invite will be sent.</p>':''}
 <div class="dy-kinds">${kinds.map(t=>'<button type="button">'+t+'</button>').join('')}</div>
 <label>Title<input required name="subject" maxlength="80" placeholder="Name your event" autocomplete="off"></label>
 <label>Prep notes (optional)<textarea name="notes" maxlength="500" rows="2" autocomplete="off" style="display:block;width:100%;margin-top:5px;font:normal 16px system-ui;resize:vertical;padding:8px;border-radius:12px;background:#f8f9fc;color:inherit;border:1px solid #dce2ed" placeholder="What do you need to have ready?"></textarea></label>
 <div class="dy-two"><label>Day<input required type="date" name="date"></label><label>Start time<input required type="time" name="time"></label></div>
 <div class="dy-chips"><button type="button">Today</button><button type="button">Tomorrow</button><button type="button">Next week</button></div>
 <label>Reminder<select name="rem"><option value="0">Off</option><option value="10">10 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option></select></label>
 ${original?'':`<div class="dy-two"><label>Repeat<select name="repeat">
 <option value="once">Once</option><option value="daily">Daily</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option><option value="biweekly">Every 2 weeks</option><option value="monthly">Monthly</option></select></label>
 <label hidden>Events<select name="count">${Array.from({length:11},(_,i)=>'<option>'+(i+2)+'</option>').join('')}</select></label></div>
 <p class="dy-note" id="planSummary" aria-live="polite"></p>`}
 <p class="dy-note" id="planZone"></p><div role="alert"></div>
 <button class="dy-primary">${original?'Save this event':'Add to my calendar'}</button>
 ${original?'<button type="button" id="planDelete">Remove this event</button>':''}
 ${original?.batch?'<button type="button" id="planSeries">Remove this and later repeats</button>':''}
 </form>`
 document.body.append(d)
 const f=d.querySelector('form'),a=f.elements,warning=f.querySelector('[role=alert]')
 const start=original?.start||starts||new Date(Math.ceil((Date.now()+15*60000)/1800000)*1800000)
 a.date.min=dayString(new Date())
 a.date.value=original?dayString(start):day>=a.date.min?day:dayString(start)
 a.time.value=start.toTimeString().slice(0,5)
 a.subject.value=original?.title||title
 a.notes.value=original?.description||''
 a.rem.value=original?.rem??(linked?0:10)
 const pick=t=>{
  type=t
  f.querySelectorAll('.dy-kinds button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===type))
  a.subject.placeholder=({Podcast:'Episode title',Stream:'Stream title',Meetup:'Meetup name',Focus:'What will you work on?'})[t]
 }
 pick(original?.type||type)
 f.querySelectorAll('.dy-kinds button').forEach(b=>b.onclick=()=>pick(b.textContent))
 const repeating=()=>a.repeat&&a.repeat.value!=='once'
 const occurrences=()=>{
  // Date/time inputs lose seconds and the UTC offset during a repeated hour.
  // An unchanged one-off show must still point at its original instant.
  if(channel&&!repeating()&&+start>Date.now()&&a.date.value===dayString(start)&&a.time.value===start.toTimeString().slice(0,5))
    return [+start]
  return series(a.date.value,a.time.value,repeating()?Number(a.count.value):1,repeating()?a.repeat.value:'weekly')
 }
 function preview(){
  if(!a.repeat)return
  const repeated=repeating(),summary=f.querySelector('#planSummary')
  a.count.parentElement.hidden=!repeated
  a.count.parentElement.style.display=repeated?'':'none'
  f.querySelector('.dy-primary').textContent=repeated?'Add '+a.count.value+' events':'Add to my calendar'
  summary.hidden=!repeated
  if(!repeated)return
  try{
   const dates=occurrences()
   summary.textContent=dates.map(at=>new Date(at).toLocaleDateString([],{month:'short',day:'numeric'})).join(' · ')+(a.repeat.value==='monthly'?' · Shorter months use the last available day.':'')
  }catch(err){summary.textContent=err.message}
 }
 if(a.repeat){a.count.value='4';f.onchange=preview;preview()}
 const shortcuts=f.querySelectorAll('.dy-chips button')
 const shortcutDay=i=>{
  const dt=new Date()
  dt.setDate(dt.getDate()+[0,1,7][i])
  return dayString(dt)
 }
 const showDay=()=>shortcuts.forEach((b,i)=>b.setAttribute('aria-pressed',a.date.value===shortcutDay(i)))
 a.date.oninput=showDay
 shortcuts.forEach((b,i)=>b.onclick=()=>{a.date.value=shortcutDay(i);showDay();preview()})
 showDay()
 f.querySelector('#planZone').textContent=Intl.DateTimeFormat().resolvedOptions().timeZone+' · Only on this browser. Reminders appear while MAXI is open. Export to your calendar for alerts away from the site.'+(original?.checkin?' Share a new link if you change the time.':'')
 const snapshot=()=>JSON.stringify([type,a.subject.value,a.notes.value,a.date.value,a.time.value,
   a.rem.value,a.repeat?.value,repeating()?a.count.value:null])
 const initial=snapshot()
 const canDismiss=()=>snapshot()===initial||confirm('Discard unsaved changes to this event?')
 f.querySelector('#planClose').onclick=()=>{if(canDismiss())d.close()}
 d.oncancel=e=>{if(!canDismiss())e.preventDefault()}
 d.onclose=()=>{
  d.remove()
  // The chat button is briefly disabled while the editor opens, so the browser
  // can lose its focus target. Avoid stealing focus if the user already moved.
  if(document.activeElement===document.body&&returnFocus?.isConnected&&!returnFocus.disabled)
   returnFocus.focus({preventScroll:true})
 }
 function update(remove){
  try{
   if(session!==MF.token()||window.MFAccount?.current()===false)throw Error('Account changed. Reload this page.')
   const rows=readPlans(id,true)
   if(original&&!rows.some(x=>['uid','at','title','type','rem','description','batch','channel','checkin','done','dmOwner','dmThread','dmPeer'].every(k=>x[k]===original[k])))throw Error('This event changed. Reopen the plan.')
   const keep=rows.filter(x=>remove==='series'?x.batch!==original.batch||x.at<original.at:x.uid!==original?.uid)
   let times=[]
   if(!remove){
    if(!a.subject.value.trim())throw Error('Give the event a title.')
    times=occurrences()
    if(keep.some(x=>times.includes(x.at)))throw Error('Another plan starts at that time.')
    const batch=times.length>1?crypto.randomUUID():original?.batch
    for(const at of times)keep.push({uid:original?.uid||'plan-'+crypto.randomUUID(),at,type,title:a.subject.value.trim(),rem:+a.rem.value,description:a.notes?.value.trim()||undefined,batch,channel:type==='Stream'?channel:undefined,checkin:original?.checkin,done:original?.done,...linked})
   }
   save(id,keep,times[0]||0)
   d.close()
   if(conversation&&!original){
    const node=toast((times.length>1?times.length+' events':'Event')+' saved · View in Calendar')
    node.removeAttribute('role')
    node.setAttribute('aria-live','polite')
    node.onclick=event=>{
     onView?.(event)
     if(event.defaultPrevented||session!==MF.token()||window.MFAccount?.current()===false)return event.preventDefault()
     // Keep the selection local even if the event is in a different month.
     try{sessionStorage.setItem('mf.plan.focus',keep.find(x=>x.at===times[0]).uid);node.href='/calendar#saved'}catch{}
    }
   }else toast(remove==='series'?'Repeats removed':remove?'Event removed':times.length>1?times.length+' events saved':'Event saved · '+new Date(times[0]).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))
  }catch(e){warning.textContent=e.message}
 }
 if(original)f.querySelector('#planDelete').onclick=()=>{if(confirm('Remove this event from this browser?'))update(true)}
 if(original?.batch)f.querySelector('#planSeries').onclick=()=>{if(confirm('Remove this event and all later repeats from this browser?'))update('series')}
 f.onsubmit=e=>{e.preventDefault();update(false)}
 d.showModal()
}
export function toast(text){
 document.querySelector('.dy-toast')?.remove()
 const n=document.createElement('a')
 n.className='dy-toast';n.href='/calendar';n.textContent=text+' ';n.setAttribute('role','status')
 document.body.append(n);setTimeout(()=>n.remove(),6200)
 return n
}
export function check(id){
 if(document.hidden||!valid(id))return
 for(const p of plans(id)){
  if(p.done||!p.rem||p.at<Date.now()||p.at-Date.now()>p.rem*60000)continue
  const k='mf.reminded.'+id+'.'+p.uid
  try{
   if(localStorage.getItem(k)===String(p.at))continue
   localStorage.setItem(k,String(p.at))
   toast(p.title+' · '+p.display)
  }catch{}
 }
}
