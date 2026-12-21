import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {ensureTables,handleCreatorStreamRoute} from '../backend/stream-backend.js'

async function room(t){
  const DB=memory()
  t.after(()=>DB.db.close())
  await ensureTables(DB)
  DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status,is_public,primary_nft_mint,primary_nft_image);
    CREATE TABLE maxi_profile_avatars(employee_id);
    INSERT INTO employees(id,display_name,status,is_public) VALUES(1,'Host','ACTIVE',1),(2,'Viewer','ACTIVE',1);
    INSERT INTO creator_stream_access(employee_id,status) VALUES(1,'approved'),(2,'approved');
    INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(1,'A'),(2,'B')`)
  const call=(id,query='',body)=>{
    const url=new URL('https://example.test/stream/chat'+query)
    const session=id?{employee_id:id}:null
    const helpers={optionalSession:async()=>session,requireSession:async()=>session,
      json:d=>d,readJson:r=>r.json(),httpError:(status,msg)=>Object.assign(Error(msg),{status})}
    return handleCreatorStreamRoute(new Request(url,{method:body?'POST':'GET',body:JSON.stringify(body)}),url,{DB},{},helpers)
  }
  await call(0,'?channel=A')
  return {call,db:DB.db}
}

test('Live chat reconciles deleted messages without leaking text or changing legacy polls',async t=>{
  const {call}=await room(t)
  await call(2,'',{channel:'A',message:'one'})
  await call(2,'',{channel:'B',message:'other'})
  await call(2,'',{channel:'A',message:'three'})
  const del={channel:'A',action:'delete',messageId:1}
  await assert.rejects(call(2,'/moderate',del),{status:403})
  await call(1,'/moderate',del)
  const sync=await call(0,'?channel=A&afterId=2&firstId=1')
  assert.deepEqual(sync.removedIds,[1])
  assert.deepEqual(sync.messages.map(m=>m.id),[3])
  assert.equal((await call(0,'?channel=A&afterId=2')).removedIds,undefined)
  assert.deepEqual((await call(0,'?channel=B&afterId=2&firstId=1')).removedIds,[])
})

test('Live chat bans stay channel specific and expired restrictions restore sending',async t=>{
  const {db,call}=await room(t)
  await call(1,'/moderate',{channel:'A',action:'ban',employeeId:2})
  assert.equal((await call(2,'?channel=A')).viewer.canSend,false)
  assert.equal((await call(2,'?channel=B')).viewer.canSend,true)
  await assert.rejects(call(2,'',{channel:'A',message:'test'}),{status:403})
  db.exec("UPDATE creator_stream_chat_restrictions SET expires_at=datetime('now','-1 minute')")
  assert.equal((await call(2,'?channel=A')).viewer.canSend,true)
  assert.equal((await call(2,'',{channel:'A',message:'test'})).message.body,'test')
})

test('Large moderation batches return a bounded list of remaining active IDs',async t=>{
  const {db,call}=await room(t)
  const put=db.prepare("INSERT INTO creator_stream_chat_messages(channel_uid,employee_id,body,status) VALUES('A',2,'test',?)")
  put.run('active')
  for(let i=0;i<300;i++)put.run('deleted')
  const poll=await call(0,'?channel=A&firstId=1&afterId=301')
  assert.deepEqual(poll.activeIds,[1])
  assert.deepEqual(poll.messages,[])
})
