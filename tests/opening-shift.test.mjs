import test from 'node:test'
import assert from 'node:assert/strict'
import {eligible} from '../opening-shift.js'
import {attendance} from '../backend/shift.js'

const today = '2026-12-17'
const now = Date.parse('2026-12-17T08:05:00Z')
const hours = n => now - n * 3600000
const member = {person:{id:3},ledger:[],...attendance([],today)}

test('First visit needs a known member and current, inactive attendance', () => {
  assert.equal(eligible(member,today,null,now),true)
  for (const state of [null,{}, {...member,person:null}, {...member,active:undefined},
    {...member,...attendance([today],today)}, {...member,today:'2026-12-16'}]) {
    assert.equal(eligible(state,today,null,now),false)
  }
})
test('Showing the timecard starts a rolling 24 hours, including across Pacific midnight', () => {
  for (const elapsed of [0,1,23.999]) assert.equal(eligible(member,today,String(hours(elapsed)),now),false)
  for (const elapsed of [24,25,72]) assert.equal(eligible(member,today,String(hours(elapsed)),now),true)
  assert.equal(eligible(member,today,'malformed',now),true)
})
test('Recent punches suppress the invitation on other devices. Spending does not.', () => {
  const ledger = [{entry:'style/cobalt',created:hours(0.05)}]
  assert.equal(eligible({...member,ledger},today,null,now),true)
  ledger.push({entry:'punch/2026-12-16',created:hours(2)})
  assert.equal(eligible({...member,ledger},today,null,now),false)
  ledger[1].created = hours(24)
  assert.equal(eligible({...member,ledger},today,null,now),true)
})
