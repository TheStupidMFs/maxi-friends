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
