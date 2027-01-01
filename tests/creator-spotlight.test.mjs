import test from 'node:test'
import assert from 'node:assert/strict'
import {spotlightPosts,visibleCrew} from '../rooftop-people.js'

const now=Date.parse('2026-12-31T12:00:00Z')
const post=(id,fields={})=>({id,employeeId:id,author:'Member '+id,body:'My latest design',createdAt:now-id*60000,commentCount:0,...fields})

test('Only public authors appear, including after directory enrichment',()=>{
 const blocked=[{mine:true},{private:true},{isPrivate:1},{isPublic:false},{team:true},{teamId:1},
  {visibility:'team'},{audience:'followers'},{blocked:true},{hidden:true},{deleted:true},{deletedAt:now},{moderationRemoved:true}]
 const posts=[post(1),post(2),...blocked.map((x,i)=>post(3+i,x))]
 const people=posts.map(p=>({id:p.employeeId,name:p.author}))
 assert.deepEqual(spotlightPosts(posts,1,now).map(p=>p.id),[2])
 assert.deepEqual(visibleCrew(posts,people,'1').map(p=>p.id),[2])
})

test('Rejects incomplete, unsafe, future and stale posts',()=>{
 const invalid=[{employeeId:0},{id:'1&extra=true'},{id:0},{id:-1},{id:1e30},{body:'   '},{author:''},
  {body:null},{createdAt:'never'},{createdAt:now+1},{createdAt:now-48*3600000}]
 const posts=[null,...invalid.map((x,i)=>post(i+1,x)),post(90,{createdAt:'2026-12-31 11:00:00'})]
 assert.deepEqual(spotlightPosts(posts,null,now).map(p=>p.id),[90])
})

test('One entry per creator, unanswered questions first, no mutation of the feed',()=>{
 const posts=Object.freeze([post(1),post(2,{body:'How?',commentCount:2}),post(3,{employeeId:1,body:'Thoughts?'}),post(4,{body:'Who wants to join?'})])
 assert.deepEqual(spotlightPosts(posts,null,now).map(p=>p.id),[3,4,2])
 assert.deepEqual(posts.map(p=>p.id),[1,2,3,4])
})
