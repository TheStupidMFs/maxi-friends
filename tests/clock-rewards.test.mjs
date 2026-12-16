import assert from 'node:assert/strict'
import test from 'node:test'
import {fixture} from './shift-fixture.js'
import {dailyBucks,recordPunch,install} from '../backend/shift.js'

const nfts=count=>Array.from({length:count},(_,i)=>({mint:'verified-'+i}))
test('Only distinct verified collection items increase daily rewards',()=>{
 for(const [n,rate] of [[0,25],[1,50],[2,50],[3,65],[4,65],[5,80],[9,80],[10,100],[30,100]]){
  const list=nfts(n)
  assert.equal(dailyBucks([...list,...list,{}]),rate)
 }
})
test('Atomic clock-in awards once, locks the first rate and resets on the next Pacific date',async()=>{
 const {DB,call,state}=fixture()
 await install(DB)
 await Promise.all([recordPunch(DB,1,state.day,1,nfts(5)),recordPunch(DB,1,state.day,1,nfts(12))])
 const again=await call(1,'claim',{amount:900,nfts:nfts(20),plus:true})
 assert.equal(again.award,80)
 assert.equal(again.balance,80)
 assert.equal(again.total,1)
 assert.equal(again.claimed,false)
 assert.equal((await call(1,'member')).dailyBucks,50)
 state.day='2026-12-15'
 await recordPunch(DB,1,state.day,1,nfts(3))
 assert.equal((await call(1,'state')).balance,145)
 await recordPunch(DB,2,state.day,0,[])
 assert.equal((await call(2,'claim',{plus:true})).award,25)
})
test('Attendance and reward roll back together when a ledger write fails',async()=>{
 const {DB,state}=fixture()
 await install(DB)
 DB.db.exec("CREATE TRIGGER simulate_failure BEFORE INSERT ON shift_ledger BEGIN SELECT RAISE(ABORT,'failed'); END")
 await assert.rejects(recordPunch(DB,1,state.day,1,nfts(10)))
 assert.equal(DB.db.prepare('SELECT COUNT(*) n FROM attendance').get().n,0)
})
test('Existing payouts stay unchanged and remain visible after 30 transactions',async()=>{
 const {DB,state,punch,call}=fixture()
 punch()
 await call(1,'claim',{})
 await recordPunch(DB,1,state.day,1,nfts(10))
 for(let i=0;i<35;i++)DB.db.prepare('INSERT INTO shift_ledger VALUES(1,?,0,?,?)').run('item'+i,state.day,Date.now()+100+i)
 assert.equal((await call(1,'state')).award,50)
 assert.equal((await call(1,'state')).balance,50)
})
