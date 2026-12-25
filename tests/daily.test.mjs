import test from 'node:test'
import assert from 'node:assert/strict'
import {series,file} from '../daily-plans.js'
import {contributors,week} from '../pass-mic.js'
test('Weekly plans cross a year in local time without accepting past slots',()=>{
 const times=series('2099-12-24','11:55',4)
 assert.deepEqual(times.map(t=>new Date(t).getHours()),[11,11,11,11])
 assert.equal(new Date(times[3]).getFullYear(),2100)
 assert.throws(()=>series('2020-01-01','10:00',1))
})
test('Calendar file escapes event text and includes only the chosen reminder',()=>{
 const item={start:new Date(),uid:'plan-123',title:'Host, live\nEND:VEVENT'}
 assert.doesNotMatch(file(item),/VALARM/)
 assert.match(file({...item,rem:30}),/TRIGGER:-PT30M/)
 assert.match(file(item),/Host\\, live\\nEND:VEVENT/)
})
test('Weekly crew poster uses Pacific time, distinct public authors and episode ownership',async()=>{
 const created=Date.parse('2026-12-28T08:00:00Z')
 assert.equal(week(created-1),'2026-12-21')
 assert.equal(week(created),'2026-12-28')
 const chat=[1,1,0,2,3,4,5].map(author=>({author,created:author===3?created-1:created,body:'Pass the Mic · https://maxifriends.com/studio/record/?episode='+String(author).repeat(36)}))
 const mock=async(_,b)=>b?{owner:b.id[0]==='2'?9:+b.id[0],by:b.id[0]}:{chat}
 assert.deepEqual([...(await contributors(4,mock,week(created))).keys()],[1,4,5])
})
