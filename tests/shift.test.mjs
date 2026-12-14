import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {attendance} from '../backend/shift.js'
test('Pacific daily gate protects reports, goals and other employee IDs',async()=>{
 const {call,punch,state}=fixture()
 await assert.rejects(call(0,'state'))
 await assert.rejects(call(1,'brief'),{status:403})
 await assert.rejects(call(1,'claim',{xp_earned:1}),{status:403})
 punch()
 const b=await call(1,'brief')
 assert.deepEqual(b.jobs.map(x=>x.id),[5]);assert.deepEqual(b.people.map(x=>x.id),[2])
 assert.deepEqual(b.jobs[0].match,['design'])
 await assert.rejects(call(2,'brief?id=1'),{status:403})
 await call(1,'focus',{done:true,day:state.day,task:'work'})
 assert.deepEqual((await call(1,'brief')).tasks,['work'])
 state.day='2026-12-15'
 await assert.rejects(call(1,'brief'),{status:403})
 punch();assert.deepEqual((await call(1,'brief')).tasks,[])
})
test('Atomic issuance and spending, capped per member regardless of NFT count',async()=>{
 const {call,punch}=fixture()
 punch();punch(2,0)
 await Promise.all([call(1,'claim',{}),call(1,'claim',{amount:999})])
 assert.equal((await call(1,'state')).balance,50)
 assert.equal((await call(2,'claim',{holder:true})).balance,25)
 await assert.rejects(call(1,'style',{theme:'rose'}),{status:409})
 await Promise.all([call(1,'style',{theme:'cobalt'}),call(1,'style',{theme:'cobalt'})])
 assert.equal((await call(1,'state')).balance,25)
 await assert.rejects(call(1,'style',{theme:'__proto__'}),{status:400})
})
test('Streak crosses calendar boundaries without resetting cumulative days',()=>{
 const a=attendance(['2025-12-29','2025-12-31','2026-01-01'],'2026-01-02')
 assert.equal(a.streak,2);assert.equal(a.total,3);assert.equal(a.active,false)
})
test('Only current owners get business slots. Transfers never give access to prior owner content',async()=>{
 const {call,state}=fixture()
 assert.equal((await call(1,'member')).licenses.length,2)
 const store={name:'Studio',description:'Album design',key:'keyabc',published:true}
 await assert.rejects(call(2,'business',store),{status:403})
 await assert.rejects(call(1,'business',{...store,logo:'https://example.org/tracker'}),{status:400})
 await call(1,'business',store)
 assert.equal((await call(1,'profile?id=1')).businesses.length,1)
 state.owner='wallet-two'
 assert.equal((await call(1,'profile?id=1')).businesses.length,0)
 assert.equal((await call(2,'member')).licenses[0].store,null)
 await assert.rejects(call(1,'business',store),{status:403})
})
test('Résumé privacy, recipient consent, and unsafe portfolio links',async()=>{
 const {call}=fixture()
 const c={project:'Video',note:'Great work',skill:'Motion',peer:2}
 await call(1,'resume',{goal:'Private'})
 assert.equal((await call(1,'profile?id=1')).profile,null)
 await assert.rejects(call(1,'resume',{url:'javascript:alert(1)'}),{status:400})
 await assert.rejects(call(1,'credit',{...c,peer:1}),{status:400})
 await call(1,'credit',c)
 assert.equal((await call(2,'profile?id=2')).credits.length,0)
 await call(2,'credit',{action:'accept',peer:1})
 assert.equal((await call(2,'profile?id=2')).credits.length,1)
 await call(2,'credit',{action:'remove',peer:1})
 assert.equal((await call(1,'profile?id=2')).credits.length,0)
})
