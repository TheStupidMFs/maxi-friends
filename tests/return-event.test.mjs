import {test} from 'node:test'
import assert from 'node:assert/strict'
import {upcomingEvent} from '../moments/return-event.js'

const now = +new Date(2026,11,31,9,0)
const hour = 3600000

test('Choose the earliest unfinished plan without copying private data or sorting the caller’s list', () => {
  const at = now + 2*hour
  const rows = Object.freeze([
    {at:at+hour}, {at:now+hour,done:true}, {at:now-hour},
    {at,done:false,title:'Secret',dmPeer:12,description:'Private',display:'Wrong time'}
  ])
  assert.deepEqual(upcomingEvent(rows,now), {at,when:'Today at 11:00 AM'})
})

test('Strictly after now through 24 hours, inclusive of the end and across New Year', () => {
  const at = now + 24*hour
  assert.equal(upcomingEvent([{at:now},{at:at+1}],now), null)
  assert.deepEqual(upcomingEvent([{at}],now), {at,when:'Tomorrow at 9:00 AM'})
})

test('Unavailable storage, malformed records and invalid dates produce no reminder', () => {
  for (const rows of [null, {}, [], [undefined,null,{}, {at:Infinity}, {at:NaN}, {at:String(now+1)}]])
    assert.equal(upcomingEvent(rows,now), null)
  for (const invalid of [null,NaN,Infinity,undefined,String(now)])
    assert.equal(upcomingEvent([{at:now+1}],invalid), null)
  assert.equal(upcomingEvent([{at:8640000000000001}],8640000000000000), null)
})

test('Local dates survive short and long days at the Pacific daylight saving boundary', t => {
  const zone = process.env.TZ
  t.after(() => {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  })
  process.env.TZ = 'America/Los_Angeles'
  const spring = Date.parse('2026-03-07T23:45:00-08:00')
  const morning = Date.parse('2026-03-08T03:15:00-07:00')
  assert.equal(upcomingEvent([{at:morning}], spring).when, 'Tomorrow at 3:15 AM')
  assert.equal(upcomingEvent([{at:spring+24*hour}], spring).when, 'Monday at 12:45 AM')
  const fall = Date.parse('2026-11-01T00:05:00-07:00')
  assert.equal(upcomingEvent([{at:fall+24*hour}], fall).when, 'Today at 11:05 PM')
})
