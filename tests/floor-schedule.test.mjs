import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {publishDue} from '../backend/floor-schedule.js'
import {instant,localFields} from '../floor-planner.js'
import {memory} from './memory-db.js'

async function fixture(t) {
  // The Worker caches its schema per isolate. Each fixture has a fresh database.
  const {default:worker}=await import('../backend/worker.js?fixture='+crypto.randomUUID())
  const DB=memory(),db=DB.db
  t.after(()=>db.close())
  db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,status TEXT,is_public INTEGER,primary_nft_image TEXT,account_type TEXT,app_username TEXT);
    INSERT INTO employees VALUES(7,'A','ACTIVE',1,'','nft_holder','creator'),(8,'B','ACTIVE',1,'','nft_holder','other'),(9,'C','ACTIVE',1,'','builder','guest');
    CREATE TABLE api_rate_limits(bucket TEXT,key_hash TEXT,window_start INTEGER,hits INTEGER,updated_at TEXT,PRIMARY KEY(bucket,key_hash));
    CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id INTEGER,wallet_address TEXT,expires_at TEXT,last_seen_at TEXT,token_hash TEXT)`)
  for(const id of [7,8,9]) db.prepare("INSERT INTO employee_sessions VALUES(?,?,?,datetime('now','+1 day'),NULL,?)")
    .run(id,id,'local'+id,createHash('sha256').update('user'+id).digest('hex'))
  const call=async(body,member=7,status=200,path='scheduled')=>{
    const headers={'Content-Type':'application/json',Origin:'https://maxifriends.com'}
    if(member)headers.Authorization='Bearer user'+member
    const response=await worker.fetch(new Request('https://worker.test/floor/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),{DB,HELIUS_API_KEY:'fixture'})
    const data=await response.json()
    assert.equal(response.status,status,path+' '+(data.error||''))
    assert.equal(response.headers.get('Cache-Control'),'no-store')
    return data
  }
  const due=Math.ceil(Date.now()/60000)*60000+3600000
  const draft={action:'create',body:'Future update',key:crypto.randomUUID(),due}
  const notices=[]
  const tick=time=>publishDue({DB},async(_,owner,body,id)=>notices.push({owner,body,id}),time)
  const posts=async()=> (await call(null,null,200,'posts')).items
  return {worker,call,DB,db,draft,due,notices,tick,posts}
}

test('Draft stays private, runs offline at its minute exactly once and releases its photo',async t=>{
  const {call,db,draft,due,notices,tick,posts}=await fixture(t)
  draft.mediaDataUrl='data:image/jpeg;base64,'+btoa('\xff\xd8\xffEXAMPLE\xff\xd9')
  const {id}=await call(draft,7,201)
  assert.equal((await call(draft)).id,id)
  await call({...draft,body:'Different draft'},7,409)
  const list=(await call()).items
  assert.equal(list.length,1)
  assert.equal(list[0].hasImage,1)
  assert.equal(list[0].image,undefined)
  assert.equal((await call(null,7,200,'scheduled?id='+id)).item.image,draft.mediaDataUrl)
  assert.deepEqual((await call(null,8)).items,[])
  await call(null,8,404,'scheduled?id='+id)
  await call(null,null,401)
  await tick(due-1)
  assert.deepEqual(await posts(),[])
  assert.equal(notices.length,0)
  db.exec('DELETE FROM employee_sessions')
  await Promise.all([tick(due),tick(due)])
  await tick(due+60000)
  const published=await posts()
  assert.equal(published.length,1)
  assert.equal(published[0].body,draft.body)
  assert.ok(published[0].mediaUrl)
  assert.deepEqual(notices,[{owner:7,body:draft.body,id:published[0].id}])
  assert.equal(db.prepare('SELECT image FROM mf_floor_schedule').get().image,'')
})

test('Only the owner can edit or cancel, stale edits cannot replace a newer one',async t=>{
  const {call,draft,due,tick,posts}=await fixture(t)
  const {id}=await call(draft,7,201)
  const edit={action:'update',body:'Edited',due:due+60000,id,revision:1}
  await call(edit,8,409)
  await call({...edit,action:'cancel'},8,409)
  await call(edit)
  await call(edit,7,409)
  await tick(due)
  assert.deepEqual(await posts(),[])
  await tick(edit.due)
  assert.equal((await posts())[0].body,'Edited')
  await call({...edit,action:'cancel',revision:2},7,409)
  const b=await call({...draft,key:crypto.randomUUID()},7,201)
  await call({action:'cancel',id:b.id,revision:1})
  await tick(due+90000)
  assert.equal((await posts()).length,1)
  assert.deepEqual((await call()).items,[])
})

test('Validate permissions, times, length and media and recheck eligibility at publication',async t=>{
  const {call,db,draft,due,tick,posts}=await fixture(t)
  await call(draft,9,403)
  await call(draft,null,401)
  for(const patch of [{due:100},{due:60000},{due:null},{due:'later'},{body:''},{body:'a'.repeat(801)},
    {body:'Market check · $SOL'},{mediaDataUrl:'broken'},{teamId:2}]) await call({...draft,...patch},7,400)
  await call(draft,7,201)
  db.exec("UPDATE employees SET account_type='builder' WHERE id=7")
  await tick(due)
  assert.deepEqual(await posts(),[])
  assert.equal((await call()).items[0].state,'blocked')
  db.exec("UPDATE employees SET account_type='nft_holder' WHERE id=7")
  await tick(due+60000)
  assert.deepEqual(await posts(),[])
})

test('A cancellation between selection and insert wins. A rolled-back batch can retry.',async t=>{
  const {call,DB,db,draft,due,tick,posts}=await fixture(t)
  const {id}=await call(draft,7,201)
  const batch=DB.batch
  DB.batch=ops=>{
    db.prepare("UPDATE mf_floor_schedule SET state='cancelled' WHERE id=?").run(id)
    return batch(ops)
  }
  await tick(due)
  assert.deepEqual(await posts(),[])
  DB.batch=batch
  await call({...draft,key:crypto.randomUUID()},7,201)
  db.exec("CREATE TRIGGER stop_publish BEFORE UPDATE ON mf_floor_schedule BEGIN SELECT RAISE(ABORT,'forced failure'); END")
  await assert.rejects(tick(due),/forced failure/)
  assert.deepEqual(await posts(),[])
  db.exec('DROP TRIGGER stop_publish')
  await tick(due+60000)
  assert.equal((await posts()).length,1)
})

test('Planner rejects skipped local times and converts local minutes to UTC',()=>{
  const old=process.env.TZ
  try {
    process.env.TZ='America/Los_Angeles'
    const stamp=Date.parse('2027-01-02T17:00:00Z')
    assert.deepEqual(localFields(stamp),{date:'2027-01-02',time:'09:00'})
    assert.equal(instant(localFields(stamp)),stamp)
    assert.ok(Number.isNaN(instant({date:'2027-03-14',time:'02:30'})))
    process.env.TZ='Asia/Kolkata'
    assert.equal(instant(localFields(stamp)),stamp)
  } finally {if(old)process.env.TZ=old;else delete process.env.TZ}
})

test('The minute trigger publishes even if stream maintenance fails', async t=>{
  const {DB,worker,call,draft,db,posts}=await fixture(t)
  await call(draft,7,201)
  db.exec('UPDATE mf_floor_schedule SET due=1')
  await assert.rejects(worker.scheduled({cron:'* * * * *',scheduledTime:Date.now()},{DB}),/Missing Stream configuration/)
  assert.equal((await posts()).length,1)
})
