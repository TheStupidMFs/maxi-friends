import test from 'node:test'
import assert from 'node:assert/strict'
import {dailyChoices} from '../moments/my-day.js'

const day='2026-12-31'
const tasks=['post','reply','connect'].map((key,i)=>({key,label:'Mission '+(i+1),xp:[10,15,20][i],done:false}))
const activity={day,tasks}
const choices=(role,overrides={})=>dailyChoices({day,focus:{role,topic:'Art'},activity,...overrides})

test('Personalization ranks unfinished missions and preserves the award for each task',()=>{
 const post=choices('Creator').items[0]
 assert.equal(post.key,'post')
 assert.equal(post.xp,10)
 const offer=choices('Builder').items[0]
 assert.equal(offer.key,'connect')
 assert.equal(offer.href,'/district/#people')
 assert.match(offer.idea,/art/)
 assert.equal(offer.xp,20)
 const reply=choices('Market watcher',{tracked:true}).items[0]
 assert.equal(reply.key,'reply')
 assert.match(reply.idea,/watchlist/)
 assert.equal(reply.xp,15)
 const tomorrow='2027-01-01'
 assert.notEqual(post.idea,choices('Creator',{day:tomorrow,activity:{day:tomorrow,tasks}}).items[0].idea)
 assert.deepEqual(tasks.map(t=>t.key),['post','reply','connect'])
})

test('Progress removes completed items and never awards XP on the client',()=>{
 const tasksDone=tasks.map(t=>({...t,done:true}))
 const pending=choices('Creator',{activity:{day,tasks:[...tasksDone.slice(1),{...tasks[0],key:'conversation'}]}})
 assert.equal(pending.count,2)
 assert.deepEqual(pending.items.map(i=>i.key),['conversation'])
 const complete=choices('Builder',{activity:{day,tasks:tasksDone}})
 assert.equal(complete.count,3)
 assert.equal(complete.items.length,1)
 assert.equal(complete.items[0].href,'/shift/#missions')
 assert.equal(complete.items[0].xp,undefined)
})

test('No mission progress or guessed XP for absent, old, incomplete or invalid data',()=>{
 for(const response of [null,{...activity,day:'2026-12-30'},{day,tasks:tasks.slice(1)},
    ...[tasks[1],null,{...tasks[0],done:1},{...tasks[0],xp:-1},{...tasks[0],key:'other'}].map(first=>({day,tasks:[first,...tasks.slice(1)]}))]){
  const suggestion=choices('Creator',{activity:response})
  assert.equal(suggestion.count,null)
  assert.equal(suggestion.items[0].href,'/calendar#add')
  assert.equal(suggestion.items[0].xp,undefined)
 }
})

test('Unrecognized interests and action URLs cannot override the destination',()=>{
 const invalid={role:'constructor',topic:'toString'}
 const result=choices('',{focus:invalid,activity:{day,tasks:tasks.map(t=>({...t,url:'https://example.org'}))}})
 assert.equal(result.items[0].key,'reply')
 assert.deepEqual(result.items.map(i=>i.href).filter(Boolean),['/district/#people'])
 assert.doesNotMatch(JSON.stringify(result),/toString|constructor|example.org/)
})
