import {balanceBadge,giftButton,giftPanel,giftReceipt,useChatGift} from './gifts.js?v=1'
import {stamp,dayString} from '../account-data.js?v=ticket2'
import {edit as planEvent,threadRef} from '../daily-plans.js?v=nav3'

const paths={
  plan:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5',
  direct:'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
  team:'M3 20a6 6 0 0 1 12 0M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 4q7 3 0 7m1 3q4 1 4 6',
  service:'M5 10v11h14V10M4 4h16l2 6q-3 5-7 0-3 5-6 0-4 5-7 0zM10 21v-5h4v5',
  job:'M3 7h18v14H3zM8 7V3h8v4M3 12q9 4 18 0M12 13v3',
  match:'M10 3l2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5zM19 2v5m-2.5-2.5h5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  send:'M3 3l18 9-18 9 3-9-3-9ZM6 12h15',
  clear:'M6 6l12 12M18 6 6 18',back:'M20 12H4m7-7-7 7 7 7',
  refresh:'M21 4v6h-6m6 0a9 9 0 1 0-2 8',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6'
}
function icon(h,key){
  return h('svg',{viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor',strokeWidth:2,
    strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[key]}))
}
const styles=h=>h('link',{rel:'stylesheet',href:'/inbox/messages.css?v=ux2',precedence:'maxi-inbox'})
const rows=data=>data?.items||data?.threads||data?.conversations||[]
const idOf=t=>t.id||t.conversationId
const nameOf=t=>t.otherName||t.displayName||t.name||'MAXI member'
const handle=t=>String(t.otherUsername||t.username||'').replace(/^@/,'')
const latest=t=>t.lastBody||t.preview||t.lastMessage
const typeOf=t=>['team','service','job','match'].includes(t.contextType)?t.contextType:t.contextType==='offer'?'job':'direct'
const labels={job:'Job',service:'Service',match:'Quick Find',team:'Team',direct:'Direct message',offer:'Offer',district:'Network',world:'World'}
function topic(t){
  const fallback=labels[t.contextType]||'Conversation'
  const title=t.contextTitle?.trim()
  if(!title||title===String(t.contextType).toUpperCase()+' THREAD'||/^(quick find match|(?:\w+ )?conversation)$/i.test(title))return fallback
  return title
}
export function findThreads(threads,category,term){
  const query=term.trim().toLowerCase()
  return threads.filter(t=>(category==='all'||t.contextType===category)&&
    (!query||[nameOf(t),'@'+handle(t),latest(t),t.contextTitle,topic(t)].join(' ').toLowerCase().includes(query)))
}
export function dateLabel(value,now=new Date(),divider=false){
  const d=stamp(value)
  if(!d)return ''
  if(dayString(d)===dayString(now))return divider?'Today':clock(d)
  const yesterday=new Date(now)
  yesterday.setDate(yesterday.getDate()-1)
  if(dayString(d)===dayString(yesterday))return 'Yesterday'
  return d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:d.getFullYear()===now.getFullYear()?undefined:'numeric'})
}
const clock=d=>d?.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})||''
function portrait(h,avatar,t,showBadge=false){
  return h('span',{className:'dm-face'},h('img',{src:avatar(t.otherAvatarUrl||t.avatarUrl,nameOf(t),handle(t)),alt:''}),
    showBadge&&h('span',{className:'dm-badge'},icon(h,typeOf(t))))
}
function empty(h,title,text,action){
  return h('section',{className:'dm-empty'},icon(h,'direct'),h('h2',{role:'status'},title),h('p',null,text),action)
}
export function InboxView({React,Link,avatar,inbox,category,pick,categories}){
  const {createElement:h,useState,useRef}=React
  const [query,search]=useState(''),field=useRef(null)
  const all=rows(inbox.data),filtered=findThreads(all,category,query)
  return h('section',{className:'desktop-page dm-inbox','aria-label':'Messages'},styles(h),
    h('div',{className:'dm-hero'},h('header',{className:'scene-head dm-sky'},
      h('h1',null,'Messages'),
      h('div',null,icon(h,'lock'),inbox.loading||inbox.error?'Private inbox':all.length+(all.length===1?' conversation':' conversations')))),
    !!all.length&&h('div',{className:'dm-tools'},
      h('div',{className:'dm-search'},icon(h,'search'),
        h('input',{ref:field,type:'text',value:query,placeholder:'Search people, projects or messages','aria-label':'Search conversations',
          onChange:event=>search(event.target.value),onKeyDown:event=>{if(event.key==='Escape')search('')}}),
        !!query&&h('button',{type:'button','aria-label':'Clear search',onClick:()=>{search('');field.current.focus()}},icon(h,'clear'))),
      h('div',{className:'dm-tabs',role:'group','aria-label':'Filter conversations'},
        categories.map(({value,label})=>h('button',{key:value,type:'button','aria-pressed':category===value,onClick:()=>pick(value)},label)))),
    inbox.loading?h('p',{className:'dm-status',role:'status'},'Loading conversations…'):
    inbox.error?empty(h,'Couldn’t open Messages',String(inbox.error),h('button',{onClick:()=>inbox.reload()},'Try again')):
    !all.length?empty(h,'Meet your first collaborator','Find a creator to connect with on MAXI Friends.',h('a',{href:'/quick-find'},'Find people')):
    !filtered.length?empty(h,'No matching conversations','Try a different name or check the other categories.',
      h('button',{onClick:()=>{search('');pick('all')}},'Clear filters')):
    h('div',{className:'refined-thread-list dm-list'},filtered.map(t=>
      h(Link,{key:idOf(t),to:'/inbox/'+idOf(t),state:{messageCategory:category},className:'dm-preview','data-context':typeOf(t)},
        portrait(h,avatar,t,true),
        h('span',{className:'dm-copy'},
          h('span',{className:'dm-line'},h('strong',null,nameOf(t)),handle(t)&&h('span',null,'@'+handle(t)),
            h('time',{dateTime:stamp(t.updatedAt)?.toISOString()},dateLabel(t.updatedAt))),
          h('span',{className:'dm-snippet'},latest(t)||t.contextDescription||'Say hello to '+nameOf(t)),
          h('span',{className:'dm-topic'},topic(t)))))))
}

const openers={
  job:['What timeline are you working with?','What should we tackle first?'],
  team:['What’s the team working on this week?','Where could I help out?'],
  service:['Could I see a sample of your work?','What’s included in this service?'],
  direct:['What are you creating this week?','Want to plan a collab?'],
  match:['What got you into creating?','What’s one project you’d love to work on together?']
}
function Conversations({React,Link,avatar,inbox,id,category,leave}){
  const {createElement:h,useState}=React
  const [query,setQuery]=useState('')
  const all=rows(inbox.data),matches=findThreads(all,'all',query)
  return h('nav',{className:'dm-switch','aria-label':'Conversations'},
    h('div',{className:'dm-cover'},h(Link,{to:'/inbox',onClick:leave},'Messages'),
      h('small',null,all.length+(all.length===1?' conversation':' conversations'))),
    h('div',{className:'dm-search'},icon(h,'search'),
      h('input',{type:'search',value:query,placeholder:'Search conversations','aria-label':'Search conversations',
        onChange:e=>setQuery(e.target.value)})),
    h('div',{className:'dm-contacts'},
      matches.map(t=>{
        const current=String(idOf(t))===String(id)
        return h(Link,{key:idOf(t),to:'/inbox/'+idOf(t),state:{messageCategory:category},title:topic(t),
          'aria-current':current?'page':undefined,onClick:current?e=>e.preventDefault():leave},
          portrait(h,avatar,t),h('strong',null,nameOf(t)),h('time',null,dateLabel(t.updatedAt)),
          h('small',null,latest(t)||topic(t)))
      }),
      !matches.length&&h('p',{role:'status'},inbox.loading?'Loading…':inbox.error?'Couldn’t load conversations.':'No conversations found.')))
}
export function ThreadView({React,Link,avatar,post,id,inbox,history,category,client}){
  const {createElement:h,useState,useRef}=React
  const [draft,edit]=useState(''),[busy,setBusy]=useState(false),[warning,warn]=useState('')
  const input=useRef(null),lock=useRef(false)
  const session=useRef(client?.token()),guard=useRef(null)
  const [planning,setPlanning]=useState(false)
  const summary=rows(inbox.data).find(t=>String(idOf(t))===String(id))
  const t=summary||{},name=nameOf(t),kind=typeOf(t)
  const {loading,error,data,container,pager}=history
  const messages=data.items||[],writable=data.canSend!==false
  const peer=handle(t)
  const gift=useChatGift({React,id,client,handle:peer,otherId:data.otherId,draft,
    allowed:writable&&!loading&&!error&&data.chatGifts===true,
    onSent:()=>{
      edit('')
      warn('')
      return Promise.all([history.reload(),inbox.reload()])
    }})
  // Keep a reader at the latest message when the panel changes the log height.
  const follow=useRef(true)
  React.useEffect(()=>{
    const log=container?.current
    if(!log||typeof ResizeObserver==='undefined')return
    const resized=new ResizeObserver(()=>{if(follow.current)log.scrollTop=log.scrollHeight})
    resized.observe(log)
    return ()=>resized.disconnect()
  },[container])
  const ready=writable&&!loading&&!error&&!busy&&!gift.working
  async function submit(event){
    event.preventDefault()
    if(!ready||lock.current)return
    if(gift.open){
      if(!gift.review){warn('');await gift.prepare()}
      return
    }
    if(!draft.trim())return
    lock.current=true
    setBusy(true)
    warn('')
    try{
      await post('/messages',{conversationId:id,body:draft.trim()})
      edit('')
      await Promise.all([history.reload(),inbox.reload()])
    }catch(e){
      warn(e.message||'Message could not be sent. Try again.')
    }finally{
      setBusy(false)
      lock.current=false
    }
  }
  const note=t.contextType==='job'?'Check your Work Desk for job terms and payment status.':
    t.contextType==='service'?'For paid work, start a MAXI Bucks job in Network.':''
  const context=h('span',{className:'dm-context'},icon(h,kind),topic(t))
  function leave(e){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    if(busy||gift.working||((draft.trim()||gift.open)&&!window.confirm('Leave this conversation and discard your draft?')))e.preventDefault()
  }
  guard.current=leave
  async function plan(event){
    const button=event.currentTarget
    const current=()=>button.isConnected&&session.current&&session.current===client?.token()&&
      session.current===window.MF?.token()&&window.MFAccount?.current()!==false
    if(!ready||gift.open||planning||!current())return
    setPlanning(true)
    warn('')
    try{
      const {person}=await client.read('/shift/state')
      if(!current())return
      const owner=person?.id
      const conversation=threadRef(owner,{dmOwner:owner,dmPeer:data.otherId,dmThread:Number(id)})
      if(!conversation)throw Error()
      planEvent(owner,{conversation,onView:e=>guard.current(e),returnFocus:button})
    }catch{
      if(current())warn('Couldn’t open the calendar. Refresh this chat and try again.')
    }finally{
      if(button.isConnected)setPlanning(false)
    }
  }
  return h('div',{className:'dm-studio'},styles(h),
    h(Conversations,{React,Link,avatar,inbox,id,category,leave}),
    h('main',{className:'thread-page dm-thread','data-context':kind},
    h('header',{className:'dm-head'},
      h(Link,{to:'/inbox',state:{messageCategory:category},replace:true,onClick:leave,'aria-label':'Back to messages'},icon(h,'back')),
      summary&&portrait(h,avatar,t),
      h('div',null,h('h1',null,summary?name:'Conversation'),handle(t)&&h('span',null,'@'+handle(t))),
      balanceBadge(h,gift),
      h('button',{type:'button',disabled:busy||loading||gift.working||gift.open,title:'Refresh conversation','aria-label':'Refresh conversation',
        onClick:()=>{history.reload();inbox.reload();if(gift.enabled)gift.refresh()}},icon(h,'refresh'))),
    summary&&h('div',{className:'dm-brief'},
      t.contextDescription||note?h('details',null,
        h('summary',null,context),t.contextDescription&&h('p',null,t.contextDescription),note&&h('p',null,note)):
        context,
      !loading&&!error&&data.canSend===true&&Number.isSafeInteger(data.otherId)&&data.otherId>0&&
        h('button',{className:'dm-plan',type:'button','aria-haspopup':'dialog',disabled:!ready||planning||gift.open,
          onClick:plan},icon(h,'plan'),planning?'Opening…':'Plan a time')),
    h('div',{className:'dm-log',ref:container,onScroll:event=>{
      const log=event.currentTarget
      follow.current=log.scrollHeight-log.scrollTop-log.clientHeight<36
    },role:'log','aria-label':'Conversation history'},
      loading?h('p',{className:'dm-status'},'Loading messages…'):
      error?empty(h,'Couldn’t open this chat',String(error),h('button',{onClick:()=>history.reload()},'Try again')):
      messages.length?[pager,...messages.map((m,i)=>{
        const day=dateLabel(m.createdAt,undefined,true),date=stamp(m.createdAt)
        const time=h('time',{dateTime:date?.toISOString()},clock(date))
        return h(React.Fragment,{key:m.id},
          day&&(!i||dateLabel(messages[i-1].createdAt,undefined,true)!==day)&&h('div',{className:'dm-day'},day),
          h('article',{'data-message':m.id,className:'dm-message'+(m.sentByMe?' dm-mine':'')},
            !m.sentByMe&&portrait(h,avatar,t),
            giftReceipt(h,m,peer?'@'+peer:name,time)||h('div',null,h('span',{className:'dm-author'},m.sentByMe?'You':m.senderName||name),
              h('p',null,m.body||m.message),time)))
      })]:writable?empty(h,'Say hello to '+name,'Choose an opener to edit or write your own.',
        h('div',{className:'dm-starters'},openers[kind].map(text=>h('button',{key:text,type:'button',disabled:!!draft.trim()||!ready||gift.open,
          onClick:()=>{edit(text);input.current?.focus()}},text)))):h('p',{className:'dm-status'},'No messages yet.')),
    warning&&h('p',{role:'alert',className:'dm-status'},warning),
    !writable?h('p',{role:'status',className:'dm-status'},'Messaging is unavailable. You can still read this conversation.'):
      h('div',{className:'dm-editor',onKeyDown:e=>{if(e.key==='Escape'&&gift.open)gift.close()}},
        giftPanel(h,gift,peer,portrait(h,avatar,t),name,icon,!ready),
        h('form',{className:'message-box dm-compose',onSubmit:submit,hidden:!!gift.review},
        giftButton(h,gift,!ready),
        h('div',{className:'dm-emoji',inert:!ready}),
        h('div',{className:'dm-field'},h('textarea',{value:draft,ref:input,placeholder:'Write a message…','aria-label':'Write a message',
          rows:1,maxLength:600,disabled:!ready,onChange:event=>edit(event.target.value)}),
          draft.length>=520&&h('span',{'aria-live':'polite'},600-draft.length+' left')),
        h('button',{className:'dm-send',type:'submit',disabled:!ready||(gift.open?!gift.ok:!draft.trim()),
          'aria-label':gift.open?'Review gift':'Send message'},
          !gift.open&&icon(h,'send'),h('span',null,gift.open?(gift.working?'Checking…':'Review'):busy?'Sending…':'Send'))))))
}
