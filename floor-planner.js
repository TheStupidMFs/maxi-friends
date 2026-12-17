// Date and time inputs represent wall time in the creator's current time zone.
// Keep the absolute instant for publishing, including when the browser is closed.
const pad = n => String(n).padStart(2,'0')
export function localFields(ms) {
  const d = new Date(ms)
  return {date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,time:`${pad(d.getHours())}:${pad(d.getMinutes())}`}
}
export function instant({date,time}) {
  if (!date || !time) return NaN
  const ms = Date.parse(date+'T'+time+':00')
  const roundTrip = localFields(ms)
  return roundTrip.date===date && roundTrip.time===time ? ms : NaN
}
function when(ms) {
  return new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric',
    hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(ms)
}
const hour = 3600000
function tomorrow() {
  const d=new Date()
  d.setDate(d.getDate()+1)
  d.setHours(9,0,0,0)
  return d.getTime()
}
function blank(body='',image='') {
  return {body,image,key:crypto.randomUUID(),...localFields(Date.now()+hour)}
}

export function FloorPlanner({React,body,image,prepareImage,onScheduled,close}) {
  const {createElement:h,useRef,useState,useEffect,useLayoutEffect}=React
  const {api,token}=window.MF
  const ref=useRef(null), file=useRef(null), sequence=useRef(0), working=useRef(false)
  const [member]=useState(token)
  const [view,setView]=useState('compose')
  const [draft,setDraft]=useState(()=>blank(body,image))
  const [editing,setEditing]=useState(null)
  const [items,setItems]=useState(null)
  const [confirm,setConfirm]=useState(null)
  const [pending,setPending]=useState('')
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [listError,setListError]=useState(false)
  const post=editing||draft
  const due=instant(post)
  const busy=!!pending
  const current=()=>member && member===token() && ref.current?.open
  // Return unscheduled work to the Floor without copying an edited queue item.
  const dismiss=()=>close(current()?draft:null)
  const change=patch=>{
    if (editing) setEditing({...editing,...patch})
    else setDraft({...draft,...patch})
    setError('')
  }
  useLayoutEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    return ()=>{sequence.current++;dialog.close()}
  },[])
  useEffect(()=>{refresh()},[])
  useLayoutEffect(()=>{ref.current.scrollTop=0},[view,editing?.id])
  async function refresh() {
    const request=++sequence.current
    setListError(false)
    try {
      const result=await api('/floor/scheduled')
      if (current() && sequence.current===request) setItems(result.items)
    } catch {
      if (current() && sequence.current===request) setListError(true)
    }
  }
  async function run(label,action) {
    if (working.current || !current()) return
    working.current=true
    setPending(label)
    setMessage('')
    setError('')
    try {await action()}
    catch (err) {
      if (current()) setError(err.name==='TimeoutError'?'Couldn’t confirm. Check Scheduled before trying again.':err.message)
    } finally {working.current=false;setPending('')}
  }
  function switchTo(next) {
    setEditing(null)
    setError('')
    setMessage('')
    setConfirm(null)
    setView(next)
    if (next==='queue') refresh()
  }
  function edit(row) {
    run('Opening…',async()=>{
      const {item}=await api('/floor/scheduled?id='+row.id)
      if (!current()) return
      setEditing({...item,...localFields(item.due)})
      setView('compose')
      setConfirm(null)
    })
  }
  function cancel(row) {
    run('Cancelling…',async()=>{
      await api('/floor/scheduled',{action:'cancel',id:row.id,revision:row.revision})
      if (!current()) return
      setItems(prev=>prev.filter(x=>x.id!==row.id))
      setConfirm(null)
      setMessage('Post cancelled. It won’t publish.')
      refresh()
    })
  }
  function save(event) {
    event.preventDefault()
    if (!Number.isFinite(due)) return setError('Choose a valid time in your time zone.')
    if (due<=Date.now()) return setError('Choose a time in the future.')
    if (!post.body.trim() && !post.image) return setError('Write a post or add a photo.')
    run('Saving…', async()=>{
      const {id}=await api('/floor/scheduled',{
        action:editing?'update':'create',id:post.id,revision:post.revision,key:post.key,
        body:post.body,mediaDataUrl:post.image,due
      })
      if (!current()) return
      if (!editing) {onScheduled();setDraft(blank())}
      const updated={id,body:post.body.trim(),due,revision:(post.revision||0)+1,hasImage:!!post.image,state:'queued'}
      setItems(prev=>[...(prev||[]).filter(x=>x.id!==id),updated].sort((a,b)=>a.due-b.due))
      switchTo('queue')
      setMessage((editing?'Updated for ':'Scheduled for ')+when(due))
    })
  }
  const button=(text,onClick,props={})=>h('button',{type:'button',onClick,disabled:busy,...props},text)
  const picker=h('form',{onSubmit:save},
    h('label',null,editing?'Edit post':'Your post',
      h('textarea',{rows:3,maxLength:800,placeholder:'What’s happening?',value:post.body,disabled:busy,
        onChange:e=>change({body:e.target.value})})),
    h('div',{className:'plan-media'},
      h('input',{hidden:true,type:'file',accept:'image/jpeg,image/png,image/webp',ref:file,
        onChange:ev=>{
          const photo=ev.target.files[0]
          ev.target.value=''
          if (photo) run('Preparing photo…',async()=>change({image:await prepareImage(photo)}))
        }}),
      post.image && h('img',{src:post.image,alt:'Attached photo'}),
      button(post.image?'Remove photo':'+ Add photo',()=>post.image?change({image:''}):file.current.click()),
      h('span',null,post.body.length+'/800')),
    h('div',{className:'plan-time'},
      h('label',null,'Date',h('input',{type:'date',value:post.date,min:localFields(Date.now()).date,required:true,disabled:busy,onChange:e=>change({date:e.target.value})})),
      h('label',null,'Time',h('input',{type:'time',value:post.time,required:true,disabled:busy,onChange:e=>change({time:e.target.value})}))),
    h('div',{className:'plan-presets'},
      button('In 1 hour',()=>change(localFields(Date.now()+hour))),
      button('Tomorrow at 9 AM',()=>change(localFields(tomorrow())))),
    h('div',{className:'plan-when'},h('strong',null,Number.isFinite(due)?when(due):'Choose a date and time'),
      h('small',null,'Posts automatically on the Floor, even when you’re offline.')),
    error&&h('p',{role:'alert'},error),
    h('button',{className:'plan-save',type:'submit',disabled:busy},pending||(editing?'Save changes':'Schedule post')),
    editing&&button('Back to scheduled posts',()=>switchTo('queue'),{className:'plan-back'}))
  const queue=h('div',{className:'plan-queue'},
    message&&h('p',{role:'status'},message),
    error&&h('p',{role:'alert'},error),
    listError&&h('p',{role:'alert'},'Couldn’t refresh scheduled posts. ',button('Retry',refresh)),
    !items&&!listError&&h('p',{role:'status'},'Loading scheduled posts…'),
    !items?.length&&items&&!listError&&h('div',{className:'plan-empty'},h('strong',null,'No posts scheduled'),
      h('p',null,'Your upcoming posts will appear here.'),button('Schedule a post',()=>switchTo('compose'))),
    items?.map(row=>h('div',{key:row.id,className:'plan-row'},
      h('time',{dateTime:new Date(row.due).toISOString()},when(row.due)),
      row.state==='blocked'&&h('p',{role:'alert'},'Posting access changed. Check your membership and reschedule.'),
      h('p',null,row.body),!!row.hasImage&&h('small',null,'Photo attached'),
      confirm===row.id?h('div',{className:'plan-ask'},
        h('strong',null,'Cancel this scheduled post?'),
        button('Keep post',()=>setConfirm(null)),button('Yes, cancel',()=>cancel(row),{className:'plan-danger'})):
        h('div',null,button('Edit',()=>edit(row)),button('Cancel post',()=>setConfirm(row.id),{className:'plan-danger'})))),
    pending&&h('p',{role:'status'},pending))
  return h('dialog',{ref,className:'floor-plan','aria-label':'Schedule Floor posts',onCancel:e=>{e.preventDefault();if(!busy)dismiss()}},
    h('div',{className:'plan-header'},
      h('div',null,h('img',{src:'/assets/maxi-wordmark.svg',alt:'MAXI',width:62,height:23}),
        h('h2',null,'Post planner'),button('×',dismiss,{'aria-label':'Close planner'})),
      h('div',{className:'plan-tabs'},
        button(editing?'Edit post':'New post',()=>{if(view!=='compose')switchTo('compose')},{'aria-pressed':view==='compose'}),
        button('Scheduled'+(items?.length?' ('+items.length+')':''),()=>switchTo('queue'),{'aria-pressed':view==='queue'}))),
    view==='compose'?picker:queue)
}
