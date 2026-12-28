import {test} from 'node:test'
import assert from 'node:assert/strict'
import {filterEvents,signal,checkTime,readStars,tradeStatus} from '../markets/community-watch.js'

test('Community Watch isolates ticker collisions by exact mint, filters swaps and rejects unknown kinds',()=>{
 const mint='A'.repeat(42), other='B'.repeat(38)
 const events=[{mint,kind:'buy'},{mint:other,kind:'sell'},{mint,kind:'volume',change:3.9},{mint,kind:'liquidity',change:-25},{mint,kind:'manual'},{mint:'invalid',kind:'buy'}]
 assert.deepEqual(filterEvents(events,mint,'swaps'),[events[0]])
 assert.deepEqual(filterEvents(events,'','swaps'),events.slice(0,2))
 assert.deepEqual(filterEvents(events,mint,''),[events[0],events[2],events[3]])
 assert.equal(signal(events[2]),'5m volume · 3.9×')
 assert.equal(signal(events[3]),'Liquidity -25.0%')
})
test('Community Watch does not mislabel unchecked or delayed snapshots and validates local stars',()=>{
 assert.equal(checkTime(0,910000),'Pending')
 assert.match(checkTime(1,900001),/Delayed/)
 assert.doesNotMatch(checkTime(2,900001),/Delayed/)
 assert.equal(readStars('broken json').size,0)
 const mint='A'.repeat(43)
 assert.deepEqual([...readStars(JSON.stringify([mint,mint,false,null,{},'bad']))],[mint])
})

test('a missing swap response never looks like zero activity',()=>{
 assert.match(tradeStatus({delay:'limited'}),/rate limit/)
 assert.match(tradeStatus({delay:'timeout'}),/timed out/)
 assert.match(tradeStatus({swapsAt:42}),/checked/)
 assert.doesNotMatch(tradeStatus({delay:'unknown'}),/unknown|no trades/i)
})
