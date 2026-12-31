import {test} from 'node:test'
import assert from 'node:assert/strict'
import {threadRef,threadPath,plans,addPlans,file} from '../daily-plans.js'
const link={dmThread:11,dmOwner:100,dmPeer:101}
const plan={uid:'plan-11111111-1111-1111-1111-111111111111',title:'Podcast',type:'Podcast',at:Date.UTC(2030,0,2,2),...link}
const result={canSend:true,otherId:101,items:[]}
function fixture(t){
 const store=new Map([['mf.plans.v1.100',JSON.stringify([plan])]])
 const session={value:'fixture'}
 const storage={getItem:key=>store.get(key)||null,setItem:(k,v)=>store.set(k,v)}
 const prior={window:globalThis.window,storage:globalThis.localStorage}
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
 globalThis.window={MF:{token:()=>session.value},MFAccount:{current:()=>session.value==='fixture'},dispatchEvent:()=>{}}
 t.after(()=>{
   if(prior.window)globalThis.window=prior.window
   else delete globalThis.window
   Object.defineProperty(globalThis,'localStorage',{configurable:true,value:prior.storage})
 })
 return {session,store}
}
test('private reminders store only validated numeric conversation references',()=>{
 assert.deepEqual(threadRef(100,{...link,body:'This stays in Messages',url:'/inbox/4'}),link)
 for(const value of [0,-1,4.1,'11',null,undefined,'/inbox/12',2**53]){
   assert.equal(threadRef(100,{...link,dmThread:value}),null)
   assert.equal(threadRef(100,{...link,dmPeer:value}),null)
 }
 assert.equal(threadRef(101,link),null)
 assert.equal(threadRef(100,{...link,dmPeer:100}),null)
 assert.equal(threadRef(100,{}),null)
})
test('chat navigation verifies the exact signed-in local association and recipient',async t=>{
 fixture(t)
 const get=async path=>{assert.equal(path,'/messages/thread?conversationId=11');return result}
 assert.equal(await threadPath(100,'fixture',plan,get),'/inbox/11')
 const noRead=async()=>assert.fail('invalid links must not request a conversation')
 assert.equal(await threadPath(101,'fixture',plan,noRead),null)
 assert.equal(await threadPath(100,'old',plan,noRead),null)
 assert.equal(await threadPath(100,'fixture',{...plan,dmThread:12},noRead),null)
 for(const override of [{canSend:false},{otherId:500},{items:null}]){
   assert.equal(await threadPath(100,'fixture',plan,async()=>({...result,...override})),null)
 }
})
test('switching accounts or deleting a plan during verification cancels the return',async t=>{
 const {session,store}=fixture(t)
 assert.equal(await threadPath(100,'fixture',plan,async()=>{session.value='other';return result}),null)
 session.value='fixture'
 assert.equal(await threadPath(100,'fixture',plan,async()=>{store.clear();return result}),null)
})
test('unrelated changes retain links, batch plans cannot inject them, and iCalendar is separate',t=>{
 fixture(t)
 addPlans(100,'fixture',[{...plan,at:Date.now()+3600000,type:'Focus'}])
 const rows=plans(100)
 assert.equal(rows.length,2)
 const old=rows.find(x=>x.uid===plan.uid)
 assert.deepEqual(threadRef(100,old),link)
 assert.equal(threadRef(100,rows.find(x=>x.uid!==plan.uid)),null)
 assert.doesNotMatch(file(old),/dmThread|dmPeer|dmOwner|inbox|conversation|fixture/)
 assert.deepEqual(plans(101),[])
})
