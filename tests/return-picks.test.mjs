import test from 'node:test'
import assert from 'node:assert/strict'
import {isPublicPost, returnPicks} from '../moments/return-picks.js'

const now = Date.parse('2026-12-31T20:00:00Z'), owner = 100, previous = now - 1_800_000
const post = (id, extra) => Object.freeze({
  id, employeeId:id, author:'Creator '+id, body:'A new idea', createdAt:now-id*1000, ...extra
})
const picks = (posts, options) => returnPicks(posts, owner, previous, now, options)
const summary = result => result.items.map(({post, reason}) => [post.id,reason])

test('A first visit establishes a timestamp only. The cursor is exclusive, even after ranking.', () => {
  const posts = [post(1),post(2,{createdAt:previous}),post(3,{createdAt:previous-1})]
  for (const stamp of [undefined,null,0,-1,NaN,Infinity,now,now+1]) {
    assert.deepEqual(returnPicks(posts,owner,stamp,now),{cursor:posts[0].createdAt,items:[]})
  }
  assert.deepEqual(summary(picks(posts)),[[1,'On the Floor']])
  assert.deepEqual(returnPicks(posts,owner,picks(posts).cursor,now).items,[])
  for (const id of [0,'100',null,-1,NaN]) assert.deepEqual(returnPicks(posts,id,previous,now).items,[])
  assert.deepEqual(picks(null),{cursor:0,items:[]})
})

test('Ineligible or unavailable rows cannot be previewed or advance the cursor', () => {
  const denied = [
    {mine:true},{employeeId:owner},{private:1},{isPrivate:true},{isPublic:0},{isPublic:'false'},
    {hidden:1},{blocked:true},{restricted:true},{teamId:2},{team:true},{audience:'friends'},
    {visibility:'followers'},{deleted:true},{deletedAt:now},{removed:true},{removedAt:now},
    {isBlocked:1},{isHidden:true},{isDeleted:true},{isRestricted:true},{teamName:'Team'},
    {edited:true},{editedAt:now},{moderationRemoved:true},{status:'removed'},{status:'draft'},{body:' '},{body:null},{author:''},
    {createdAt:'invalid'},{createdAt:now+1},{createdAt:now-48*3600_000},
    {employeeId:0},{id:'2&post=1'},{id:2**54}
  ]
  const rows = [null,...denied.map((fields,i)=>post(i+1,fields))]
  assert.deepEqual(picks(rows),{cursor:0,items:[]})
  const valid = post(81,{createdAt:'2026-12-31 19:58:00',isPublic:1,visibility:'public',status:'active'})
  assert.equal(picks([...rows,valid]).cursor,now-120000)
  assert.ok(isPublicPost(valid,owner,now))
  assert.equal(isPublicPost({...valid,visibility:'team'},owner,now),false)
})

test('Rank before deduplication, cap at three creators, and do not mutate feed order', () => {
  const rows = Object.freeze([
    post(1),post(2,{commentCount:2}),post(3,{body:'Recording the new podcast today'}),
    post(4,{employeeId:2,commentCount:5}),post(5,{employeeId:1,following:1})
  ])
  const result = picks(rows,{focus:{topic:'Media'}})
  assert.deepEqual(summary(result),[[5,'Following'],[3,'For you'],[2,'With replies']])
  assert.equal(result.cursor,rows[0].createdAt)
  assert.deepEqual(summary(picks(rows)),[[5,'Following'],[2,'With replies'],[3,'On the Floor']])
  assert.deepEqual(rows.map(p=>p.id),[1,2,3,4,5])
})

test('Exact cashtags work without disclosing watchlist fields', () => {
  const options = {watched:[{symbol:'SoL', mint:'sensitive', chainId:'solana'},null,{symbol:'.*'}]}
  const result = picks([post(1),post(2,{body:'Checking ($sol), $BTC.'})],options)
  assert.deepEqual(summary(result),[[2,'For you'],[1,'On the Floor']])
  assert.doesNotMatch(JSON.stringify(result),/sensitive|solana|watchlist/i)
  for (const body of ['SOL','SOLANA','$SOLANA','$SOL_1','$SOL2','X$SOL','$$SOL','$SOLé','1$SOL','$OTHER']) {
    assert.deepEqual(summary(picks([post(3,{body})],options)),[[3,'On the Floor']],body)
  }
})

test('Saved interests use whole words and supported topics only', () => {
  for (const [topic,body] of Object.entries({
    Art:'Illustration and design',Crypto:'Building on Solana',Tech:'Tech for developers',
    Business:'Taking on new clients',Media:'Video editing'
  })) {
    assert.deepEqual(summary(picks([post(9,{body})],{focus:{topic}})),[[9,'For you']])
  }
  for (const topic of ['Art','Other','All','constructor','.*',null]) {
    const row=post(9,{body:'We started yesterday',following:'0',commentCount:-1})
    assert.deepEqual(summary(picks([row],{focus:{topic},watched:{}})),[[9,'On the Floor']])
  }
})
