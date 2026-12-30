// Loaded on demand after the same member check as Desk. Topics and times stay in this browser.
import {dayString} from '../account-data.js?v=ticket2'
import {addPlans, file, series} from '../daily-plans.js?v=plan2'

const templates = {
  Stream: [
    ['Focus', 'Plan the show', 'Write an opening question. Pick three talking points and test the mic.'],
    ['Stream', 'Go live', 'Open with the question. Take one audience request and mark a moment worth clipping.'],
    ['Focus', 'Post a highlight', 'Cut a 30-second answer. Add captions and invite viewers to the next show.'],
  ],
  Podcast: [
    ['Focus', 'Prep the episode', 'Choose a listener question. Send your guest three prompts and confirm the recording time.'],
    ['Podcast', 'Record the episode', 'Ask for a specific story, a setback and one lesson. Mark a standout quote.'],
    ['Focus', 'Share a soundbite', 'Clip the quote, credit your guest and link to the episode.'],
  ],
  Posts: [
    ['Focus', 'Draft a post', 'Choose one problem your audience has. Explain how you solved it with a concrete example.'],
    ['Focus', 'Publish the post', 'Lead with the result, share the steps and ask readers what they would try.'],
    ['Focus', 'Follow up', 'Answer replies. Turn the most interesting question into your next post.'],
  ],
}
const startSlots = () => [0,2,4].map((day,i)=>({day,time:['10:00','18:00','12:00'][i],include:true}))
const dayLabel = at => new Date(at).toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'})
const timeLabel = at => new Date(at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})
const daysFrom = (day,n) => {
  const d=new Date(day+'T12:00')
  d.setDate(d.getDate()+n)
  return dayString(d)
}
export function buildWeek({kind,topic,first,slots,weeks,rem}){
  const steps=templates[kind]
  if(!steps||![1,2,3,4].includes(weeks)||![0,10,30,60].includes(rem)||slots.length!==steps.length)throw Error('Check your plan settings.')
  if(!topic.trim()||topic.length>48)throw Error('Add a short topic for this week.')
  if(!/^\d{4}-\d\d-\d\d$/.test(first)||daysFrom(first,0)!==first)throw Error('Choose a valid start date.')
  const events=[]
  let last=0
  slots.forEach(({include,day,time},index)=>{
    if(!include)return
    if(!Number.isInteger(day)||day<0||day>6||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose a day and time for each step.')
    const times=series(daysFrom(first,day),time,weeks)
    if(times[0]<=last)throw Error('Schedule each step after the one before it.')
    last=times[0]
    const [type,label,description]=steps[index]
    for(const at of times)events.push({at,type,title:label+' · '+topic.trim(),description,rem})
  })
  if(!events.length)throw Error('Choose at least one step.')
  return events.sort((a,b)=>a.at-b.at)
}

export function weekURL(items){
  const body=items.map(x=>{
    const data=file(x)
    return data.slice(data.indexOf('BEGIN:VEVENT'),data.lastIndexOf('END:VCALENDAR'))
  }).join('')
  return 'data:text/calendar;charset=utf-8,'+encodeURIComponent('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Maxi Friends//Calendar//EN\r\n'+body+'END:VCALENDAR\r\n')
}

export function CreatorWeek({React,owner,session,selected,close}){
  const {createElement:h,useState:state}=React
  const today=dayString(new Date())
  const [kind,setKind]=state('Stream'),[topic,setTopic]=state('')
  const [first,setFirst]=state(()=>selected>=today?selected:daysFrom(today,1))
  const [slots,setSlots]=state(startSlots),[weeks,setWeeks]=state(1),[rem,setRem]=state(10)
  const [review,preview]=state(null),[saved,finish]=state(null),[error,fail]=state('')
  const heading=React.useRef(null)
  React.useLayoutEffect(()=>{
    if(heading.current){
      heading.current.focus({preventScroll:true})
      heading.current.closest('dialog').scrollTop=0
    }
  },[review,saved])
  const label=(name,control)=>h('label',null,name,control)
  const options=(name,value,change,choices)=>h('select',{value,'aria-label':name,onChange:e=>change(e.target.value)},choices.map(([v,text])=>h('option',{key:v,value:v},text)))
  const title=text=>h('h3',{ref:heading,tabIndex:-1},text)
  const update=(i,change)=>setSlots(slots.map((slot,j)=>i===j?{...slot,...change}:slot))
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_',' ')
  const warning=error&&h('p',{className:'mx-error',role:'alert'},error)
  if(saved)return h('div',{className:'mx-week mx-week-done'},
    title(saved.length===1?'Your event is saved':saved.length+' events saved'),
    h('p',null,'Find them under Mine in this browser. Export the schedule for reminders when MAXI is closed.'),
    h('a',{className:'mx-btn mx-yellow',href:weekURL(saved),download:'MAXI-creator-week.ics'},'Export schedule (.ics)'),
    h('button',{type:'button',className:'mx-btn mx-soft',onClick:close},'Done'))
  if(review)return h('div',{className:'mx-week'},
    title('Review your schedule'),
    h('small',null,zone+' · '+(rem?rem+' min reminder':'No reminders')),
    h('ol',null,review.map(item=>h('li',{key:item.at},
      h('small',null,dayLabel(item.at)+' · '+timeLabel(item.at)),h('b',null,item.title),h('p',null,item.description)))),
    h('p',null,'Saved only in this browser. Nothing is posted and no invitations are sent.'),
    warning,
    h('div',{className:'mx-week-actions'},
      h('button',{type:'button',className:'mx-btn mx-soft',onClick:()=>{fail('');preview(null)}},'Edit'),
      h('button',{type:'button',className:'mx-btn mx-yellow',onClick:()=>{
        try{finish(addPlans(owner,session,review))}catch(e){fail(e.message)}
      }},review.length===1?'Add 1 event':'Add '+review.length+' events')))
  return h('form',{className:'mx-week',onSubmit:e=>{
    e.preventDefault()
    try{fail('');preview(buildWeek({kind,first,topic,slots,weeks,rem}))}catch(err){fail(err.message)}
  }},
    h('p',null,'Start with a topic. Choose the work you want on your calendar, then review the schedule.'),
    h('div',{className:'mx-week-kinds',role:'group','aria-label':'Content format'},Object.keys(templates).map(name=>
      h('button',{key:name,type:'button','aria-pressed':kind===name,onClick:()=>setKind(name)},name))),
    label('Topic or series',h('input',{required:true,value:topic,maxLength:48,placeholder:'Solana community spotlight',onChange:e=>setTopic(e.target.value)})),
    h('div',{className:'mx-week-pair'},
      label('Start date',h('input',{type:'date',required:true,value:first,min:today,max:'9999-11-30',onChange:e=>setFirst(e.target.value)})),
      label('Schedule',options('Schedule',weeks,v=>setWeeks(+v),[[1,'One week'],[2,'Two weeks'],[3,'Three weeks'],[4,'Four weeks']]))),
    h('small',null,'Local time · '+zone),
    templates[kind].map(([,name],i)=>{
      const slot=slots[i]
      return h('div',{className:'mx-week-step',key:i},
        label(h('span',null,h('input',{type:'checkbox',checked:slot.include,onChange:e=>update(i,{include:e.target.checked})}),name)),
        slot.include&&h('div',{className:'mx-week-pair'},
          options(name+' day',slot.day,v=>update(i,{day:+v}),slotsDays(first)),
          h('input',{type:'time','aria-label':name+' time',value:slot.time,required:true,onChange:e=>update(i,{time:e.target.value})})))
    }),
    label('Reminder for each event',options('Reminder for each event',rem,v=>setRem(+v),[[0,'Off'],[10,'10 minutes before'],[30,'30 minutes before'],[60,'1 hour before']])),
    h('small',null,'Private to this browser. MAXI must be open for reminders unless you export your plan.'),
    warning,
    h('button',{className:'mx-btn mx-yellow',type:'submit'},'Review schedule'))
}

function slotsDays(first){
  return Array.from({length:7},(_,i)=>[i,first?dayLabel(daysFrom(first,i)+'T12:00'):'Day '+(i+1)])
}
