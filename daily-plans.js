// Browser-local personal plans. Only an explicit calendar export leaves this device.
import {dayString,eventFile} from './account-data.js?v=ticket2'
const kinds=['Podcast','Stream','Meetup','Focus']
const key=id=>'mf.plans.v1.'+id
const valid=id=>Number.isSafeInteger(+id)&&+id>0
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
export function series(date,time,n){
 const first=new Date(date+'T'+time)
 return Array.from({length:n},(_,i)=>{
  const dt=new Date(first)
  dt.setDate(first.getDate()+7*i)
  if(!Number.isFinite(+dt)||dt.toTimeString().slice(0,5)!==time||+dt<=Date.now())throw Error('Choose a valid future time for every occurrence.')
  return +dt
 })
}
function save(id,rows,at){
 if(!valid(id))throw Error('Please sign in again.')
 try{localStorage.setItem(key(id),JSON.stringify(rows.map(({uid,title,type,at,rem,description})=>({uid,title,type,at,rem,description}))))}
 catch{throw Error('Storage is unavailable. Allow site storage and try again.')}
 window.dispatchEvent(new CustomEvent('mf-plans',{detail:at}))
}
// Check the latest local schedule at commit time. Save the whole batch or none of it.
export function addPlans(id,session,events){
 if(!valid(id)||!session||session!==window.MF?.token())throw Error('Account changed. Reopen Calendar.')
 if(!events.length)throw Error('Choose at least one event.')
 let existing
 try{existing=readPlans(id,true)}catch{throw Error('Unable to read your saved events. No changes made.')}
 const taken=new Set(existing.map(x=>x.at))
 const created=events.map(({title,type,at,rem,description})=>{
  if(!kinds.includes(type)||!title.trim()||!Number.isFinite(at)||at<=Date.now())throw Error('Choose a future time for each event.')
  if(taken.has(at))throw Error('Another plan starts on '+new Date(at).toLocaleString()+'. Choose another time.')
  taken.add(at)
  return {uid:'plan-'+crypto.randomUUID(),at,type,title,rem,description,start:new Date(at)}
 })
 save(id,[...existing,...created],created[0].at)
 return created
}
export function edit(id,{type='Meetup',day,original,title=''}={}){
 const session=window.MF?.token()
 if(!valid(id)||!session)return window.MF?.login()
 if(document.querySelector('.day-form'))return
 const d=document.createElement('dialog')
 d.className='day-form'
 d.setAttribute('aria-labelledby','planTitle')
 d.innerHTML=`<form>
 <div class="dy-row"><strong id="planTitle">${original?'Edit event':'Add event'}</strong><button type="button" aria-label="Close" id="planClose">×</button></div>
 <div class="dy-kinds">${kinds.map(t=>'<button type="button">'+t+'</button>').join('')}</div>
 <label>Title<input required name="subject" maxlength="80" placeholder="Name your event" autocomplete="off"></label>
 ${original?.description?'<label>Prep notes<textarea name="notes" rows="3" maxlength="500"></textarea></label>':''}
 <div class="dy-two"><label>Day<input required type="date" name="date"></label><label>Start time<input required type="time" name="time"></label></div>
 <div class="dy-chips"><button type="button">Today</button><button type="button">Tomorrow</button><button type="button">Next week</button></div>
 <label>Reminder<select name="rem"><option value="0">Off</option><option value="10">10 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option></select></label>
 ${original?'':'<label>Repeat<select name="repeat"><option value="1">Once</option><option value="4">Weekly for 4 weeks</option></select></label>'}
 <p class="dy-note"></p><div role="alert"></div>
 <button class="dy-primary">${original?'Save this event':'Add to my calendar'}</button>
 ${original?'<button type="button" id="planDelete">Remove this event</button>':''}
 </form>`
 document.body.append(d)
 const f=d.querySelector('form'),a=f.elements,warning=f.querySelector('[role=alert]')
 const start=original?.start||new Date(Math.ceil((Date.now()+15*60000)/1800000)*1800000)
 a.date.min=dayString(new Date())
 a.date.value=original?dayString(start):day>=a.date.min?day:dayString(start)
 a.time.value=start.toTimeString().slice(0,5)
 a.subject.value=original?.title||title
 if(a.notes)a.notes.value=original.description
 a.rem.value=original?.rem??10
 const pick=t=>{
  type=t
  f.querySelectorAll('.dy-kinds button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===type))
  a.subject.placeholder=({Podcast:'Episode title',Stream:'Stream title',Meetup:'Meetup name',Focus:'What will you work on?'})[t]
 }
 pick(original?.type||type)
 f.querySelectorAll('.dy-kinds button').forEach(b=>b.onclick=()=>pick(b.textContent))
 f.querySelectorAll('.dy-chips button').forEach((b,i)=>b.onclick=()=>{
  const dt=new Date();dt.setDate(dt.getDate()+[0,1,7][i]);a.date.value=dayString(dt)
 })
 f.querySelector('.dy-note').textContent=Intl.DateTimeFormat().resolvedOptions().timeZone+' · Only on this browser. Reminders appear while MAXI is open. Export to your calendar for alerts away from the site.'
 f.querySelector('#planClose').onclick=()=>d.close()
 d.onclose=()=>d.remove()
 function update(remove){
  try{
   if(session!==MF.token())throw Error('Account changed. Reload this page.')
   const rows=plans(id)
   if(original&&!rows.some(x=>x.uid===original.uid&&x.at===original.at&&x.title===original.title&&x.type===original.type&&x.rem===original.rem))throw Error('This event changed. Reopen the plan.')
   const keep=rows.filter(x=>x.uid!==original?.uid)
   let times=[]
   if(!remove){
    if(!a.subject.value.trim())throw Error('Give the event a title.')
    times=series(a.date.value,a.time.value,Number(a.repeat?.value||1))
    if(keep.some(x=>times.includes(x.at)))throw Error('Another plan starts at that time.')
    for(const at of times)keep.push({uid:original?.uid||'plan-'+crypto.randomUUID(),at,type,title:a.subject.value.trim(),rem:+a.rem.value,description:a.notes?.value.trim()||undefined})
   }
   save(id,keep,times[0]||0)
   d.close()
   toast(remove?'Event removed':times.length>1?'4 weekly events saved':'Event saved · '+new Date(times[0]).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))
  }catch(e){warning.textContent=e.message}
 }
 if(original)f.querySelector('#planDelete').onclick=()=>{if(confirm('Remove this event from this browser?'))update(true)}
 f.onsubmit=e=>{e.preventDefault();update(false)}
 d.showModal()
}
export function toast(text){
 document.querySelector('.dy-toast')?.remove()
 const n=document.createElement('a')
 n.className='dy-toast';n.href='/calendar';n.textContent=text+' ';n.setAttribute('role','status')
 document.body.append(n);setTimeout(()=>n.remove(),6200)
}
export function check(id){
 if(document.hidden||!valid(id))return
 for(const p of plans(id)){
  if(!p.rem||p.at<Date.now()||p.at-Date.now()>p.rem*60000)continue
  const k='mf.reminded.'+id+'.'+p.uid
  try{
   if(localStorage.getItem(k)===String(p.at))continue
   localStorage.setItem(k,String(p.at))
   toast(p.title+' · '+p.display)
  }catch{}
 }
}
