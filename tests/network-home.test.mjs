import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activity,matchReason,statusList,projectFeed} from '../district/feed.js'

test('Activity distinguishes incoming, sent and active projects',()=>{
 const result=activity({id:4,projects:[{stage:'pending',recipient:4},{stage:'pending',sender:4},{stage:'closed',sender:4},{stage:'active',sender:4}]})
 assert.deepEqual(Object.values(result).map(x=>x.length),[1,1,1])
 assert.equal(activity(null).incoming.length,0)
})
test('Only current statuses for other people appear in Available now',()=>{
 assert.deepEqual(statusList([{id:3,until_at:2},{id:2,until_at:2},{id:4,until_at:1}],2,1),[{id:3,until_at:2}])
})
test('Match descriptions distinguish skills offered from help sought and never assume a match',()=>{
 assert.match(matchReason({provides:['video']}),/Offers.*video/)
 assert.match(matchReason({needsHelp:['art']}),/Looking.*art/)
 assert.equal(matchReason({match:[]}), '')
})
test('Boardroom and Boiler Room share one entry per project and show real vote totals',()=>{
 const recent=[{id:1,build:0,work:0,scrap:0,replies:1},{id:2,build:4,work:1,scrap:2,replies:2}]
 const items=projectFeed(recent,[{id:2},{id:3,detail:'Need sound'}])
 assert.deepEqual(items.map(i=>i.id),[2,1,3])
 assert.equal(items[0].votes,7)
 assert.equal(items[0].listed,true)
 assert.equal(items[2].ask,'Need sound')
})
