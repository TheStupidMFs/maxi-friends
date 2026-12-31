// Keep a review bound to one account, person, thread and exact note. The
// server checks all of them again and commits both ledger entries with the DM.
const path='/shift/bucks'
const presets=[10,25,50,100]
export const units=n=>n.toLocaleString('en-US')+' MAXI Buck'+(n===1?'':'s')
const valid=n=>Number.isSafeInteger(n)&&n>0

export function suggestedAmount(text){
  // Require one unambiguous whole amount. A price, decimal or range is plain text.
  const matches=[...text.matchAll(/(?:^|\s)([1-9]\d{0,15})\s+(?:maxi\s+)?bucks?\b/gi)]
  if(matches.length!==1||/(?:\d\s*(?:-|–|to|or)\s*\d)/i.test(text))return 0
  const n=Number(matches[0][1])
  return valid(n)?n:0
}
export function giftReceipt(h,message,peer,clock){
  if(!valid(message.giftAmount))return null
  const amount=message.giftAmount
  return h('div',{className:'dm-receipt'},
    h('div',{className:'dm-stamp'},h('img',{src:'/bucks/coins.svg',alt:''}),
      h('div',null,h('small',null,amount===1?'MAXI BUCK':'MAXI BUCKS'),h('b',null,amount.toLocaleString('en-US')))),
    message.body&&h('p',null,message.body),
    h('footer',null,h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.5,'aria-hidden':true},
      h('path',{d:'M4 12l5 5L20 6'})),
      h('span',null,(message.sentByMe?'Sent to ':'Received from ')+peer),clock))
}
const closed={amount:null,review:null,warning:'',retry:false,working:false}
export function useChatGift({React,id,otherId,handle,allowed,draft,onSent,client}){
  const {useEffect,useRef,useReducer}=React
  const [state,set]=useReducer((s,patch)=>({...s,...patch}),{...closed,balance:null,canShare:null})
  const lock=useRef(false),active=useRef(0),session=useRef(client?.token())
  const enabled=!!(allowed&&client&&session.current&&valid(otherId)&&valid(Number(id))&&/^[a-z0-9_]{3,20}$/i.test(handle))
  const current=()=>!!session.current&&session.current===client?.token()
  const identity=id+'/'+otherId+'/'+handle
  const {balance,canShare,amount,review,working,retry,warning}=state
  const open=enabled&&amount!==null
  const value=/^[0-9]+$/.test(amount)?Number(amount):0
  const ok=canShare===true&&valid(value)&&value<=balance
  const hint=!enabled||open||canShare===false?0:suggestedAmount(draft)
  async function request(body){
    if(!current())throw Error('Your account changed. Reload this page.')
    const data=await (body?client.post(path,body):client.read(path+'?view=balance'))
    if(!current())throw Error('Your account changed. Reload this page.')
    return data
  }
  async function refresh(){
    const ticket=++active.current
    try{
      const wallet=await request()
      if(ticket===active.current&&Number.isSafeInteger(wallet.balance))
        set({balance:wallet.balance,canShare:wallet.canShare===true})
    }catch{if(ticket===active.current)set({balance:null,canShare:null})}
  }
  useEffect(()=>{
    lock.current=false
    set({...closed,balance:null,canShare:null})
    if(enabled)refresh()
    return ()=>{active.current++}
  },[enabled,identity])
  function close(){
    if(!lock.current)set(closed)
  }
  function choose(raw,custom=false){
    if(!enabled||lock.current)return
    if(!open&&balance===null)refresh()
    set({...closed,amount:String(raw),custom})
  }
  async function prepare(){
    if(!enabled||!open||!ok||review||lock.current)return
    lock.current=true
    const ticket=++active.current
    set({working:true,warning:''})
    try{
      const [wallet,lookup]=await Promise.all([request(),request({action:'lookup',handle})])
      if(ticket!==active.current)return
      if(!Number.isSafeInteger(wallet.balance))throw Error('Check your balance and try again.')
      set({balance:wallet.balance,canShare:wallet.canShare===true})
      if(!wallet.canShare||wallet.balance<value)return
      const {person,requestId}=lookup
      if(!requestId||person?.id!==otherId||person.handle?.toLowerCase()!==handle.toLowerCase())
        throw Error('The recipient changed. Refresh the conversation.')
      set({review:Object.freeze({action:'chatGift',recipient:otherId,conversationId:Number(id),handle:person.handle,
        requestId,amount:value,note:draft.trim(),confirm:true})})
    }catch(e){
      if(ticket===active.current)set({warning:e.message||'Couldn’t review this gift.'})
    }finally{
      lock.current=false
      if(ticket===active.current)set({working:false})
    }
  }
  async function confirm(){
    if(!enabled||!open||!review||lock.current||!current()||review.recipient!==otherId||
       review.conversationId!==Number(id)||review.handle.toLowerCase()!==handle.toLowerCase()||
       review.note!==draft.trim()||review.amount!==value)return
    lock.current=true
    const ticket=++active.current
    set({working:true,warning:''})
    try{
      const result=await request(review)
      if(ticket!==active.current)return
      if(result.sent!==review.amount)throw Error('The server did not confirm this gift.')
    }catch(e){
      // Retain the exact reviewed request after a lost response. A retry can
      // acknowledge a completed gift, never issue a second one with this key.
      if(ticket===active.current)set({working:false,retry:true,warning:(e.message||'Couldn’t confirm this gift.')+' Check gift history before sending another gift.'})
      lock.current=false
      return
    }
    if(ticket!==active.current||!current())return
    set({...closed,balance:null,working:true})
    try{
      await Promise.allSettled([refresh(),onSent()])
    }finally{
      lock.current=false
      set({working:false})
    }
  }
  return {enabled,balance,canShare,open,working,review,warning,hint:balance!==null&&hint>balance?0:hint,
    amount,custom:state.custom,value,ok,retry,prepare,confirm,choose,close,refresh}
}

const coin=h=>h('i',{className:'dm-coin','aria-hidden':true},'M')
export function balanceBadge(h,gift){
  if(!gift.enabled||gift.balance===null)return null
  return h('a',{className:'dm-balance',href:'/bucks/',title:'View MAXI Bucks and gift history'},
    coin(h),h('b',null,gift.balance.toLocaleString('en-US'),h('small',null,'MAXI Bucks')))
}
export function giftButton(h,gift,disabled){
  if(!gift.enabled)return null
  return h('button',{className:'dm-attach',type:'button','aria-expanded':gift.open,'aria-controls':'dm-gift',
    title:'Attach MAXI Bucks','aria-label':'Attach MAXI Bucks',disabled,
    onClick:()=>gift.open?gift.close():gift.choose(gift.hint||Math.min(25,gift.balance??25)||'')},coin(h))
}
export function giftPanel(h,gift,handle,face,name,icon,disabled){
  const {balance,canShare,amount,value,ok,review,working,retry,choose,warning}=gift
  if(!gift.open)return gift.hint?h('button',{type:'button',className:'dm-suggest',disabled,
    onClick:()=>choose(gift.hint)},'Attach '+units(gift.hint)+' to this message'):null
  const number=n=>n.toLocaleString('en-US')
  return h('section',{className:'dm-gift',id:'dm-gift','aria-label':'Send MAXI Bucks','aria-busy':working},
    h('div',{className:'dm-gift-top'},h('img',{src:'/bucks/coins.svg',alt:''}),
      h('div',null,h('h2',null,review?'Review gift':'Send MAXI Bucks'),h('small',null,review?units(value):'To @'+handle)),
      h('button',{type:'button',disabled:working,onClick:gift.close,'aria-label':'Close Bucks panel'},icon(h,'clear'))),
    review?h('div',{className:'dm-review'},
      h('div',{className:'dm-target'},face,h('div',null,h('strong',null,name),h('small',null,'@'+review.handle))),
      !!review.note&&h('p',{className:'dm-note'},review.note),
      h('p',null,'Remaining balance after gift · '+units(balance-value)),
      h('small',null,'Gifts are final and have no cash value.'),
      !!warning&&h('p',{role:'alert'},warning,' ',h('a',{href:'/bucks/'},'Gift history')),
      h('div',{className:'dm-actions'},
        h('button',{type:'button',disabled:working,onClick:()=>retry?gift.close():choose(amount,gift.custom)},retry?'Close':'Edit'),
        h('button',{type:'button',className:'dm-confirm',disabled:disabled||working,onClick:gift.confirm},
          working?'Sending…':retry?'Retry same gift':'Send '+units(value)))):
    h('div',{className:'dm-pick'},
      h('div',{className:'dm-amounts'},
        presets.map(n=>h('button',{key:n,type:'button','aria-pressed':!gift.custom&&amount===String(n),
          disabled:working||canShare===false||(balance!==null&&n>balance),onClick:()=>choose(n)},n)),
        h('input',{type:'text',inputMode:'numeric',placeholder:'Custom',autoComplete:'off','aria-label':'Custom amount in MAXI Bucks',
          value:gift.custom||!presets.includes(value)?amount:'',disabled:working||canShare===false,
          onChange:e=>choose(e.target.value,true)})),
      h('div',{className:'dm-cost',role:'status'},balance===null?
        h('button',{type:'button',onClick:gift.refresh},'Refresh balance'):
        !canShare?'An active public profile with a username is required.':
        !balance?'You need at least 1 MAXI Buck to send a gift.':
        ok?[h('strong',{key:'amount'},units(value)),h('span',{key:'after'},number(balance-value)+' left after sending')]:
        value>balance?'You have '+units(balance)+' available.':'Enter a positive whole number.'),
      !!warning&&h('p',{role:'alert'},warning)))
}
