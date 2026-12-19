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
test('New accounts can opt in once, no self, late or duplicate rewards',async()=>{
 const {call,db,DB}=setup()
 const {code}=await call(1)
 await assert.rejects(call(1,'accept',{code}),{status:400})
 db.exec("UPDATE employees SET created_at=datetime('now','-2 days') WHERE id=3")
 await assert.rejects(call(3,'accept',{code}),{status:409})
 await call(2,'accept',{code})
 await assert.rejects(call(2,'accept',{code}),{status:409})
 assert.equal((await call(1)).refs.paid,0)
 await reward(DB,2,'in_1');await reward(DB,2,'in_2')
 assert.equal((await call(1)).refs.paid,1)
 assert.equal(db.prepare('SELECT sum(amount) n FROM shift_ledger WHERE owner=1').get().n,50)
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
