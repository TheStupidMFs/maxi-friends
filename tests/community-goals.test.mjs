import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clockGoal,crossing} from '../moments/community-goals.js'

const snapshot = (count,day='2026-12-31')=>Object.freeze({...clockGoal(count),day})

test('Clock-in totals advance at the exact boundary and use larger community tiers',()=>{
  const tiers = [0,3,5,10,15,25,50,75,100,150,200,250,500,750,1000,2000,5000,10000,20000,50000,100000]
  for (let i=1;i<tiers.length;i++) {
    const reached=tiers[i-1], next=tiers[i]
    for (const count of [reached,next-1])
      assert.deepEqual(clockGoal(count),{count,reached,next})
    assert.equal(crossing(snapshot(next-1),snapshot(next)),next)
  }
})

test('Skip counts without an exact nonnegative total and a safe next goal',()=>{
  for (const value of [null,undefined,NaN,Infinity,-1,0.5,'3',true,{},[],Number.MAX_SAFE_INTEGER,1e16])
    assert.equal(clockGoal(value),null)
})

test('Only increasing milestones observed on the same Pacific day are crossings',()=>{
  assert.equal(crossing(snapshot(4),snapshot(27)),25)
  assert.equal(crossing(snapshot(5),snapshot(5)),0)
  assert.equal(crossing(snapshot(5),snapshot(9)),0)
  assert.equal(crossing(snapshot(25),snapshot(3)),0)
  assert.equal(crossing(snapshot(2),snapshot(4,'2027-01-01')),0)
  assert.equal(crossing(snapshot(2,'2028-02-29'),snapshot(4,'2028-02-29')),3)
})

test('No celebration for the initial load, a missing response, invalid days or inconsistent data',()=>{
  for (const value of [null,undefined,{},clockGoal(2),{...snapshot(2),count:'2'},
    {...snapshot(2),reached:1},{...snapshot(2),next:5}]) {
    assert.equal(crossing(value,snapshot(5)),0)
    assert.equal(crossing(snapshot(0),value),0)
  }
  for (const day of [null,0,'','2026-2-01','2026-02-29','2026-04-31','2026-13-01','2026-12-31T00:00Z'])
    assert.equal(crossing(snapshot(2,day),snapshot(3,day)),0)
})
