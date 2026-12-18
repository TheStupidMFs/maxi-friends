import {mockMail} from './mock-mail.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {memory} from './memory-db.js'
import worker from '../backend/worker.js'

function fixture(t,env={}){
  const DB=memory()
  const db=DB.db
  t.after(()=>db.close())
  db.exec(`CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,PRIMARY KEY(bucket,key_hash));
    CREATE TABLE employees(id INTEGER PRIMARY KEY,status,primary_nft_name,account_type);
    CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id,wallet_address,expires_at,last_seen_at,token_hash);
    INSERT INTO employees VALUES(1,'ACTIVE','Stupid MF #0','nft_holder'),(2,'ACTIVE','Stupid MF #123','nft_holder')`)
  for(const id of [1,2]){
    db.prepare("INSERT INTO employee_sessions VALUES(?,?,?,datetime('now','+1 day'),NULL,?)")
      .run(id,id,'wallet-'+id,createHash('sha256').update('sample-'+id).digest('hex'))
  }
  const call=async(path,body,id,status=200)=>{
    const headers={'Content-Type':'application/json',Origin:'https://maxifriends.com'}
    if(id)headers.Authorization='Bearer sample-'+id
    const request=new Request('https://test/coffee/'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
    const res=await worker.fetch(request,{DB,...env})
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify(data))
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),headers.Origin)
    return data
  }
  return {call,db}
}
test('coffee interest accepts guests once without disclosing membership, restricts the roster to the owner',async t=>{
  const {call}=fixture(t)
  assert.deepEqual(await call('notify',{email:'  Bean+shop@Example.com '}),{success:true})
  assert.deepEqual(await call('notify',{email:'bean+shop@example.com'}),{success:true})
  await call('interest',undefined,null,401)
  await call('interest',undefined,2,403)
  await call('notify',{email:'bot@example.org',website:'bait'})
  const stats=await call('interest',undefined,1)
  assert.equal(stats.total,1)
  assert.equal(stats.week,1)
  assert.equal(stats.items[0].email,'bean+shop@example.com')
  assert.equal(stats.next,null)
})
test('coffee invalid input and abuse limits',async t=>{
  const {call}=fixture(t)
  for(const email of ['bad','a@x','a @example.org','a..b@foo.net','a@.org','=formula@x.io','a'.repeat(65)+'@test.net',[]]){
    await call('notify',{email},null,400)
  }
  await call('notify',{email:'a'.repeat(1030)},null,413)
  await call('notify',{email:'good@example.org'})
  await call('notify',{email:'slow@example.org'},null,429)
})
test('coffee roster paginates and counts recent signups separately',async t=>{
  const {call,db}=fixture(t)
  assert.equal((await call('interest',undefined,1)).total,0)
  for(let i=0;i<101;i++)db.prepare("INSERT INTO coffee_interest(email,created_at) VALUES(?,datetime('now','-10 days'))").run(i+'@example.org')
  const a=await call('interest',undefined,1)
  assert.equal(a.total,101)
  assert.equal(a.items.length,100)
  assert.equal(a.week,0)
  const b=await call('interest?before='+a.next,undefined,1)
  assert.deepEqual(b.items.map(x=>x.email),['0@example.org'])
  assert.equal(b.next,null)
})

test('coffee only alerts the manager once per new signup',async t=>{
 const {sent,env}=mockMail(t)
 const {call}=fixture(t,env)
 for(const email of ['bean@example.com','Bean@example.com'])await call('notify',{email})
 assert.equal(sent.length,1)
 assert.deepEqual(sent[0].to,[env.MANAGER_EMAIL])
 assert.ok(!sent[0].html.includes('bean@example.com'))
})
