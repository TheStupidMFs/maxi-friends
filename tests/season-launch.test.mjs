import test from 'node:test'
import assert from 'node:assert/strict'
import {seasonFixture} from './season-fixture.js'
import {calendar,midnight} from '../seasons/rules.js'

// Exercise the actual markup with both guest and member API responses.
globalThis.window={MF:{esc:String}}
const {season,career}=await import('../seasons/views.js')

test('Invites are separate from public enrollment and personal passes',async()=>{
 const {run}=await seasonFixture()
 const guest=await run(0,'season')
 const page=season(guest)
 assert.match(page,/Invite friends/)
 assert.match(page,/Sign in to join/)
 assert.doesNotMatch(page,/data-run="join"|Share my pass/)
 assert.match(season(await run(1,'season')),/data-run="join"/)
 await run(1,'season',{action:'join',season:guest.s.n})
 const joined=season(await run(1,'season'))
 assert.match(joined,/Share my pass/)
 assert.match(joined,/3 points to Contributor/)
 await run(1,'season',{action:'leave'})
 assert.doesNotMatch(season(await run(1,'season')),/Share my pass/)
})

test('Badge targets advance at each threshold and capped reviews disappear from suggestions',async()=>{
 const {run}=await seasonFixture()
 const d=await run(0,'season')
 for(const [points,label] of [[4,'1 point to Contributor'],[5,'45 points to Builder'],[50,'100 points to Pioneer'],[150,'Pioneer reached']]){
  const page=season({...d,mine:{points,place:1,reviews:20}})
  assert.ok(page.includes(label))
  assert.ok(!page.includes('Review a new pitch'))
 }
})

test('Season 01 finishers retain The Founding Class in later career records',async()=>{
 const {run}=await seasonFixture()
 const d=await run(1,'career')
 const s=calendar(midnight('2027-03-16'))
 assert.match(career({...d,s,history:[{season:1,points:50,place:2,badge:'Builder'}]}),/The Founding Class · Builder/)
 assert.doesNotMatch(career({...d,s,history:[]}),/The Founding Class/)
})
