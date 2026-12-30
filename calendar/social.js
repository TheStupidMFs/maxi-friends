import {dayString} from '../account-data.js?v=ticket2'
import {addPlans,plans,series,when,exportURL} from '../daily-plans.js?v=plan2'

export function communityAgenda(rows=[]){
 return rows.flatMap(({id,starts,symbol,url,title,stage})=>{
  if(!Number.isSafeInteger(id)||id<=0||!Number.isSafeInteger(starts)||!title||!/^\/c\/(?:token\/\?asset=[\w.%-]+|stuck\/)#Events$/.test(url))return []
  const start=new Date(starts)
  if(!Number.isFinite(+start))return []
  return [{uid:'community-'+id,start,key:dayString(start),teamName:symbol||'Community',title,type:stage,
   source:'Community',communityURL:url,display:start.toLocaleTimeString([],{hour:'numeric',minute:'2-digit',timeZoneName:'short'})}]
 })
}

// An invite is an absolute minute only. An untrusted link may never write a plan
// or supply its title, partner, account, notes, reminder, or destination URL.
export function inviteTime(hash,now=Date.now()){
 const at=Number(/^#checkin=(\d{13})$/.exec(hash)?.[1])
 if(!Number.isSafeInteger(at)||at%60000||at<=now)return null
 return at
}
export function inviteURL(at){
 if(!inviteTime('#checkin='+at))throw Error('Choose a future check-in.')
 return 'https://maxifriends.com/calendar#checkin='+at
}
export function PartnerPlan({React,owner,session,selected,invite,existing,close}){
 const {createElement:h,useState:state}=React
 const [saved,finish]=state(existing),[notice,tell]=state(''),[error,fail]=state('')
 const [proposed]=state(()=>new Date(inviteTime(invite)||Date.now()+86400000))
 const current=()=>session&&window.MF?.token()===session
 const label=(name,control)=>h('label',null,name,control)
 const button=(text,onClick,cls='mx-soft')=>h('button',{type:'button',className:'mx-btn '+cls,onClick},text)
 const warning=error&&h('p',{className:'mx-error',role:'alert'},error)
 if(saved){
  const link=inviteTime('#checkin='+saved.at)&&inviteURL(saved.at)
  const copy=async()=>{
   if(!current()||!plans(owner).some(p=>p.uid===saved.uid&&p.at===saved.at&&!p.done)){
    fail('Plan or account changed. Reopen Calendar.');return
   }
   try{await navigator.clipboard.writeText(link);tell('Link copied. Send it to your partner when you’re ready.')}
   catch{fail('Select the link above and copy it manually.')}
  }
  return h('div',{className:'mx-partner'},
   h('strong',{role:'status'},(existing?'Check-in':'Check-in saved')+' · '+when(saved)),
   link&&h('p',null,'Share this link with your accountability partner. It includes only the time. They can add a reminder in their own calendar.'),
   link&&label('Check-in link',h('input',{readOnly:true,value:link,onFocus:e=>e.target.select()})),
   link&&button('Copy invite link',copy,'mx-yellow'),
   notice&&h('p',{role:'status'},notice),warning,
   h('a',{href:exportURL(saved),download:'MAXI-check-in.ics',className:'mx-btn mx-soft'},'Export my reminder (.ics)'),
   button('Done',close))
 }
 if(invite&&!inviteTime(invite))return h('div',{className:'mx-partner'},h('p',null,'This check-in time has passed or the link is invalid.'),button('Close',close))
 function submit(e){
  e.preventDefault()
  try{
   const data=new FormData(e.currentTarget),partner=data.get('partner').trim()
   const at=invite?inviteTime(invite):series(data.get('day'),data.get('time'),1)[0]
   if(!at)throw Error('This check-in has passed.')
   const [item]=addPlans(owner,session,[{type:'Meetup',at,title:partner?'Check in with '+partner:'Partner check-in',checkin:true,rem:10}])
   finish({...item,display:item.start.toLocaleTimeString([],{hour:'numeric',minute:'2-digit',timeZoneName:'short'})})
  }catch(err){fail(err.message)}
 }
 const today=dayString(new Date())
 return h('form',{className:'mx-partner',onSubmit:submit},
  invite?h('strong',null,'Invited time · '+proposed.toLocaleString([],{dateStyle:'full',timeStyle:'short'})):
   h('p',null,'Pick a time to check progress with a friend. After saving, copy a link to invite them.'),
  !invite&&h('div',{className:'mx-week-pair'},
   label('Day',h('input',{type:'date',required:true,name:'day',min:today,defaultValue:selected>=today?selected:dayString(proposed)})),
   label('Start time',h('input',{type:'time',required:true,name:'time',defaultValue:'18:00'}))),
  h('small',null,'Local time · '+Intl.DateTimeFormat().resolvedOptions().timeZone),
  label('Partner nickname (optional)',h('input',{name:'partner',autoComplete:'off',maxLength:48,placeholder:'Only you see this'})),
  h('p',null,'Your calendar stays in this browser. Get a reminder 10 minutes before while MAXI is open or export it for other devices. No messages are sent.'),
  warning,h('button',{type:'submit',className:'mx-btn mx-yellow'},invite?'Add to my calendar':'Save check-in'))
}
