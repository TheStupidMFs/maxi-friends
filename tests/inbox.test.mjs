import test from 'node:test'
import assert from 'node:assert/strict'
import {dateLabel,findThreads} from '../inbox/messages.js'
const chats=[
  {id:1,otherName:'Ari',otherUsername:'maker',contextTitle:'Episode design',lastBody:'Next Friday',contextType:'job'},
  {id:2,displayName:'David',username:'film',contextTitle:'QUICK FIND MATCH',contextType:'match'},
  {id:3,name:'Zed',contextTitle:'Podcast',preview:'The trailer is ready',contextType:'team'}
]
test('Message filters combine with case-insensitive name, @handle, topic and latest text',()=>{
  const ids=(category,query)=>findThreads(chats,category,query).map(c=>c.id)
  assert.deepEqual(ids('all',''),[1,2,3])
  assert.deepEqual(ids('all',' FriDAY '),[1])
  assert.deepEqual(ids('all','@maker'),[1])
  assert.deepEqual(ids('job','David'),[])
  assert.deepEqual(ids('match','@fil'),[2])
  assert.deepEqual(ids('team','trailer'),[3])
  assert.deepEqual(ids('all','podc'),[3])
  assert.deepEqual(ids('all','zed'),[3])
})
test('Thread date dividers account for local midnight, year boundaries and invalid times',()=>{
  const now=new Date(2026,0,1,0,1)
  assert.equal(dateLabel(now,now,true),'Today')
  assert.equal(dateLabel(new Date(2025,11,31,23,58),now,true),'Yesterday')
  assert.equal(dateLabel(new Date(2025,11,30,10,22),now,true),'Dec 30, 2025')
  assert.equal(dateLabel(null,now),'')
  assert.equal(dateLabel('invalid',now),'')
})

import {ThreadView} from '../inbox/messages.js'
function thread({canSend=true,loading=false,error='',draft=' Hey ',post=async()=>{}}={}){
  const nodes=[],values=[draft,false,''],reloaded=[]
  let n=0
  const React={
    createElement(type,props,...children){const node={type,...props,children};nodes.push(node);return node},
    useState(){const k=n++;return [values[k],v=>values[k]=v]},
    useEffect(){},useReducer(reducer,initial){return [initial,()=>{}]},
    useRef(current){return {current}}
  }
  ThreadView({React,id:'34',avatar:()=>'',Link:'link',inbox:{data:{items:[]},reload:()=>reloaded.push('inbox')},
    post,history:{data:{items:[],canSend},loading,error,reload:()=>reloaded.push('history')}})
  return {values,reloaded,send:nodes.find(node=>node.type==='submit'),
    submit:()=>nodes.find(node=>node.type==='form').onSubmit({preventDefault(){}})}
}
test('Only writable loaded threads with actual text can send',async()=>{
  assert.equal(thread({canSend:false}).send,undefined)
  for(const state of [{loading:true},{error:'Unable to load'},{draft:'   '}]){
    const view=thread({...state,post:()=>assert.fail('Should not send')})
    assert.equal(view.send.disabled,true)
    await view.submit()
    assert.deepEqual(view.reloaded,[])
    assert.equal(view.values[2],'')
  }
})
test('A double tap submits one trimmed message and refreshes both views',async()=>{
  const calls=[]
  const view=thread({post:async(...args)=>calls.push(args)})
  await Promise.all([view.submit(),view.submit()])
  assert.deepEqual(calls,[['/messages',{conversationId:'34',body:'Hey'}]])
  assert.deepEqual(view.values,['',false,''])
  assert.deepEqual(view.reloaded,['history','inbox'])
})
test('Failed requests preserve the unsent message and release the send lock',async()=>{
  let attempts=0
  const view=thread({post:async()=>{if(!attempts++)throw new Error('Try again')}})
  await view.submit()
  assert.deepEqual(view.values,[' Hey ',false,'Try again'])
  assert.deepEqual(view.reloaded,[])
  await view.submit()
  assert.deepEqual(view.values,['',false,''])
})

import {suggestedAmount,useChatGift,giftReceipt,giftPanel} from '../inbox/gifts.js'
test('chat only suggests a single unambiguous whole amount in Bucks',()=>{
  assert.equal(suggestedAmount('Here’s 50 MAXI Bucks for the edit'),50)
  assert.equal(suggestedAmount('1 buck!'),1)
  assert.equal(suggestedAmount('Thanks! 1000 bucks'),1000)
  for(const value of ['3.5 Bucks','-5 bucks','0 bucks','30 to 40 Bucks','25 or 50 bucks','$50','50','1,000 bucks','5 Bucks and 8 Bucks']){
    assert.equal(suggestedAmount(value),0)
  }
  assert.equal(giftReceipt(null,{body:'Sent you 50 MAXI Bucks'},'@member'),null)
})

// Render just the transfer hook and its controls against a test API.
function chatModel(){
  const refs=[],posts=[],model={token:'first',balance:1000,peer:2,sent:0,posts}
  let state,i=0
  const React={
    useReducer(reduce,initial){state??=initial;return [state,patch=>{state=reduce(state,patch)}]},
    useEffect(){},useRef(current){return refs[i++]??={current}}
  }
  const client={
    token:()=>model.token,
    async read(){return {balance:model.balance,canShare:true}},
    async post(path,body){
      assert.equal(path,'/shift/bucks')
      posts.push(body)
      if(body.action==='lookup')return {person:{id:model.peer,handle:'friend'},requestId:'review-key'}
      if(model.drop)throw Error('No response')
      return {sent:body.amount}
    }
  }
  model.view=(props={})=>{
    i=0
    return useChatGift({React,id:'15',handle:'friend',otherId:2,draft:'  50 Bucks for the edit!  ',
      allowed:true,client,onSent:()=>{model.sent++},...props})
  }
  return model
}
test('review is separate from sending, concurrent taps send once, and uncertain retries keep their exact key',async()=>{
  const c=chatModel()
  await c.view().refresh()
  const first=c.view()
  assert.equal(first.hint,50)
  first.choose(first.hint)
  await c.view().prepare()
  const review=c.view()
  assert.deepEqual(c.posts.map(p=>p.action),['lookup'])
  assert.equal(review.review.note,'50 Bucks for the edit!')
  assert.equal(review.review.recipient,2)
  c.drop=true
  await Promise.all([review.confirm(),review.confirm()])
  assert.equal(c.posts.length,2)
  assert.equal(c.sent,0)
  assert.ok(c.view().retry)
  c.drop=false
  await c.view().confirm()
  assert.deepEqual(c.posts[1],c.posts[2])
  assert.equal(c.sent,1)
  assert.equal(c.view().open,false)
})
test('custom entry keeps preset prefixes, rejects overspending and rechecks balance before review',async()=>{
  const c=chatModel()
  await c.view().refresh()
  for(const typed of ['1','10','100','1000']){
    c.view().choose(typed,true)
    const input=[]
    giftPanel((type,p)=>{if(type==='input')input.push(p.value)},c.view(),'friend',null,'Friend',()=>{},false)
    assert.deepEqual(input,[typed])
  }
  c.view().choose('1001',true)
  await c.view().prepare()
  assert.equal(c.posts.length,0)
  c.view().choose(50)
  c.balance=10
  await c.view().prepare()
  assert.equal(c.view().review,null)
  assert.equal(c.view().ok,false)
})
test('a changed recipient, account, note or read-only conversation cannot submit a reviewed gift',async()=>{
  const c=chatModel()
  await c.view().refresh()
  c.view().choose(50)
  c.peer=3
  await c.view().prepare()
  assert.equal(c.view().review,null)
  c.peer=2
  await c.view().prepare()
  assert.ok(c.view().review)
  await c.view({draft:'different'}).confirm()
  await c.view({id:'16'}).confirm()
  await c.view({allowed:false}).confirm()
  c.token='second'
  await c.view().confirm()
  assert.deepEqual(c.posts.map(p=>p.action),['lookup','lookup'])
})
