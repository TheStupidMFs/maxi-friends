import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {desk} from '../backend/desk.js'
import {reward} from '../backend/referral.js'
function setup(){
 const {DB}=fixture(),db=DB.db
 db.exec(`ALTER TABLE employees ADD COLUMN created_at TEXT;
 UPDATE employees SET created_at=datetime('now','-1 hour');
 CREATE TABLE world_social(player,peer,state);
 CREATE TABLE maxi_market_watchlists(employee_id,symbol,is_public);
 INSERT INTO maxi_market_watchlists VALUES(1,'BTC',0),(2,'BTC',1),(3,'BTC',1),(2,'SOL',0),(1,'SOL',1)`)
 const call=(id,path='home',body)=>desk({method:body?'POST':'GET'},new URL('https://localhost/desk/'+path),{DB},{},{
   requireSession:()=>({employee_id:id,wallet_address:'wallet-'+['','one','two','three'][id]}),securityRateLimit(){},
   ownedNfts:w=>w==='wallet-one'?[{mint:'holder'}]:[],json:x=>x,readJson:()=>body})
 return {call,db,DB}
}
test('Desk restricts settings to members, checks versions and filters private and blocked matches',async()=>{
 const {call,db}=setup()
 assert.equal((await call(2)).active,false)
 await assert.rejects(call(2,'save',{version:0}),{status:403})
 const home=await call(1)
 assert.deepEqual(home.people.map(x=>[x.name,x.common]),[['Rene',1]])
 db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 assert.deepEqual((await call(1)).people,[])
 await call(1,'save',{version:0,hidden:['studio'],contacts:[{id:2,note:'test'}]})
 assert.equal((await call(1)).prefs.contacts[0].note,'test')
 assert.equal((await call(2)).prefs,undefined)
 await assert.rejects(call(1,'save',{version:0}),{status:409})
 await assert.rejects(call(1,'save',{version:1,alerts:Array(51).fill({symbol:'SOL',price:20,side:'above'})}),{status:400})
})
test('A platform owner gets Desk and premium Studio without a holder badge or subscription',async t=>{
 const {db,DB}=setup()
 t.after(()=>db.close())
 db.exec('ALTER TABLE employees ADD COLUMN app_username TEXT; ALTER TABLE employees ADD COLUMN bio TEXT')
 const session={employee_id:2,wallet_address:'wallet-two'}
 let owner=true
 const run=(path,body)=>desk({method:body?'POST':'GET'},new URL('https://localhost/desk/'+path),{DB,PLUS_CHECKOUT:'open'},{},{
  securityRateLimit(){},requireSession:()=>session,readJson:()=>body,json:x=>x,ownedNfts:async()=>[],
  isPlatformOwner:async(database,s)=>database===DB&&s===session&&owner
 })
 assert.equal((await run('access')).active,true)
 const home=await run('home')
 assert.equal(home.holder,false)
 await run('save',{version:home.version,hidden:['news']})
 const studio=await run('studio')
 assert.equal(studio.premium,true)
 assert.equal(studio.holder,false)
 assert.equal(studio.limit,30)
 owner=false
 assert.equal((await run('access')).active,false)
 await assert.rejects(run('save',{version:1,isPlatformOwner:true,holder:true}),{status:403})
 assert.equal(db.prepare('SELECT count(*) n FROM maxi_plus_accounts WHERE owner=2').get().n,0)
})
test('New accounts can opt in once, no self, late or duplicate rewards',async()=>{
 const {call,db,DB}=setup()
 const {code}=await call(1)
 await assert.rejects(call(1,'accept',{code}),{status:400})
 db.exec("UPDATE employees SET created_at=datetime('now','-2 days') WHERE id=3")
 await assert.rejects(call(3,'accept',{code}),{status:409})
 await call(2,'accept',{code})
 await assert.rejects(call(2,'accept',{code}),{status:409})
 assert.equal((await call(1)).refs.paid,0)
 const eligible=(sponsor,wallet)=>sponsor===1 && wallet==='wallet-one'
 await Promise.all([reward(DB,2,'in_1',eligible),reward(DB,2,'in_1',eligible)])
 await reward(DB,2,'in_2',eligible)
 assert.deepEqual({...((await call(1)).refs)},{joined:1,paid:1,bucks:1000})
 assert.equal(db.prepare('SELECT sum(amount) n FROM shift_ledger WHERE owner=1').get().n,1000)
})
test('Desk referral totals count only real credits, including after a sponsor upgrades',async t=>{
 const {call,db,DB}=setup()
 t.after(()=>db.close())
 const {code}=await call(1)
 await call(2,'accept',{code})
 await call(3,'accept',{code})
 await reward(DB,2,'in_1',()=>false)
 await reward(DB,2,'in_1',()=>true)
 await reward(DB,2,'in_renewal',()=>true)
 await reward(DB,3,'in_1',()=>true)
 assert.deepEqual({...((await call(1)).refs)},{joined:2,paid:1,bucks:0})
 await reward(DB,3,'in_3',()=>true)
 assert.deepEqual({...((await call(1)).refs)},{joined:2,paid:2,bucks:1000})
})
test('An earlier 50 Buck credit stays unchanged alongside a new 1,000 Buck referral',async t=>{
 const {call,db,DB}=setup()
 t.after(()=>db.close())
 const {code}=await call(1)
 await call(2,'accept',{code})
 await call(3,'accept',{code})
 db.exec("UPDATE mf_member_refs SET invoice='in_old' WHERE member=2; INSERT INTO shift_ledger(owner,entry,amount,day,created) VALUES(1,'referral/2',50,'2026-12-31',1)")
 await reward(DB,2,'in_old',()=>true)
 await reward(DB,2,'in_renewal',()=>true)
 await reward(DB,3,'in_new',()=>true)
 await reward(DB,3,'in_new',()=>true)
 assert.deepEqual(db.prepare("SELECT amount FROM shift_ledger WHERE owner=1 ORDER BY entry").all().map(row=>row.amount),[50,1000])
 assert.deepEqual({...((await call(1)).refs)},{joined:2,paid:2,bucks:1050})
})
test('An eligibility outage or failed award leaves the referral retryable',async t=>{
 const {call,db,DB}=setup()
 t.after(()=>db.close())
 const {code}=await call(1)
 await call(2,'accept',{code})
 await assert.rejects(reward(DB,2,'in_1',async()=>{throw Error('offline')}),/offline/)
 db.exec("CREATE TRIGGER fail_credit BEFORE INSERT ON shift_ledger BEGIN SELECT RAISE(ABORT,'fixture'); END")
 await assert.rejects(reward(DB,2,'in_1',()=>true),/fixture/)
 assert.equal((await call(1)).refs.paid,0)
 db.exec('DROP TRIGGER fail_credit')
 await reward(DB,2,'in_1',()=>true)
 assert.equal((await call(1)).refs.bucks,1000)
})

test('Stream forwarding keeps keys at the provider, restricts targets and fails closed',async t=>{
 const {outputs}=await import('../backend/simulcast.js')
 const input='a'.repeat(32),uid='b'.repeat(32)
 const entries=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert(url.includes('/'+input+'/outputs'))
  if(options.method==='POST')entries.push({...JSON.parse(options.body),uid})
  if(options.method==='DELETE'){entries.pop();return new Response(null,{status:204})}
  return Response.json({success:true,result:entries})
 })
 const body={action:'add',service:'youtube',key:'fixture_key_1234'}
 await assert.rejects(outputs({},input,body,false),{status:403})
 await assert.rejects(outputs({},input,{...body,service:'arbitrary'},true),{status:403})
 assert.deepEqual(await outputs({},input,body,true),[{service:'youtube',uid}])
 await assert.rejects(outputs({},input,body,true),{status:409})
 assert.deepEqual(await outputs({},input,{action:'remove',uid},false),[])
})

test('Desk preserves omitted fields and only clears a list explicitly',async()=>{
 const {call}=setup()
 await call(1)
 const holdings=[{symbol:'BTC',amount:0.01}]
 await call(1,'save',{version:0,holdings})
 await call(1,'save',{version:1,badge:true})
 await assert.rejects(call(1,'save',{version:2,holdings:null}),{status:400})
 await assert.rejects(call(1,'save',{version:2,badge:null}),{status:400})
 assert.deepEqual((await call(1)).prefs.holdings,holdings)
 await call(1,'save',{version:2,holdings:[]})
 const {prefs}=await call(1)
 assert.deepEqual(prefs.holdings,[])
 assert.equal(prefs.badge,true)
})
test('Desk invitation matches acceptance rules for returning subscribers',async()=>{
 const {call,db}=setup()
 const {code}=await call(1)
 db.exec('CREATE TABLE maxi_plus_accounts(owner,used); INSERT INTO maxi_plus_accounts VALUES(2,1)')
 assert.equal((await call(2)).eligible,false)
 assert.equal((await call(3)).eligible,true)
 await assert.rejects(call(2,'accept',{code}),{status:409})
})

test('Conflicting Desk saves cannot overwrite a newer version or drop unrelated fields',async()=>{
 const {call,db}=setup()
 try{
  await call(1)
  const base={alerts:[{symbol:'ETH',side:'above',price:2500}],holdings:[{symbol:'SOL',amount:2}],hidden:['news'],badge:true}
  await call(1,'save',{...base,version:0})
  const changes=[{hidden:['brief']},{holdings:[]}]
  const results=await Promise.allSettled(changes.map(patch=>call(1,'save',{...patch,version:1})))
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(results.find(x=>x.status==='rejected').reason.status,409)
  const latest=await call(1)
  assert.equal(latest.version,2)
  const expected={...base,...changes[results.findIndex(x=>x.status==='fulfilled')]}
  for(const k of Object.keys(expected))assert.deepEqual(latest.prefs[k],expected[k])
 }finally{db.close()}
})
