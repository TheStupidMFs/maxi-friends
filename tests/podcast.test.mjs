import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PodcastRoom,podcast} from '../backend/podcast.js'
import {fixture} from './shift-fixture.js'

function setup(t){
 const {DB}=fixture()
 t.after(()=>DB.db.close())
 const sql={exec:(s,...a)=>DB.db.prepare(s).all(...a)}
 return {DB,room:new PodcastRoom(sql),sql}
}
test('single active room, monthly cap, restart and UTC month boundary',t=>{
 const {room,sql}=setup(t)
 const now=Date.UTC(2026,11,15)
 assert.ok(room.start(now))
 assert.equal(room.start(now+10),false)
 assert.equal(new PodcastRoom(sql).used(now),30000)
 room.finish(now+1800000)
 assert.equal(room.used(now),1800000)
 assert.ok(room.start(now+2000000))
 assert.equal(room.end,now+3800000)
 room.finish(now+4000000)
 assert.equal(room.used(now),3600000)
 assert.equal(room.start(now+5000000),false)
 const feb=Date.UTC(2027,1,1)
 assert.ok(room.start(feb-12000))
 assert.equal(room.end,feb)
 room.finish(feb)
 assert.equal(room.used(feb),0)
})
test('private invite, affirmative consent, admission and three guest limit',t=>{
 const {room}=setup(t),now=Date.now(),messages=[]
 room.start(now)
 room.attach({name:'A',title:'Room',host:true},{send:x=>messages.push(JSON.parse(x)),addEventListener(){},close(){}})
 t.after(()=>room.finish(Date.now()))
 const guest={action:'join',invite:room.invite,name:'B',consent:true}
 assert.ok(room.issue({...guest,invite:'bad'},now).error)
 assert.ok(room.issue({...guest,consent:false},now).error)
 for(let i=0;i<3;i++)assert.ok(room.issue(guest,now).ticket)
 assert.ok(room.issue(guest,now).error)
 const p={ws:{send(){},close(){}},admitted:false}
 room.people.set('B',p)
 room.signal('B',p,{type:'rtc',to:'host'})
 room.signal('B',p,{type:'admit',to:'B'})
 assert.equal(messages.length,1)
 assert.equal(p.admitted,false)
 room.signal('host',room.people.get('host'),{type:'admit',to:'B'})
 assert.equal(p.admitted,true)
 room.finish(now+5000)
 assert.ok(room.issue(guest,now+5001).error)
})
test('free account cannot open, publish, or bypass membership with client flags',async t=>{
 const {DB}=setup(t)
 for(const action of ['open','publish','home']){
  await assert.rejects(podcast({method:'POST'},new URL('https://example.org/desk/podcast'),{DB},{},{securityRateLimit(){},readJson:()=>({action,premium:true,consent:true,title:'hello'}),requireSession:()=>({employee_id:1})}),{status:403})
 }
})
test('A platform owner can host under the same podcast meter without a subscription or NFT',async t=>{
 const {DB,room}=setup(t)
 const env={DB,PLUS_CHECKOUT:'open',WORLD:{idFromName:x=>x,get:key=>{
  assert.equal(key,'podcast-v1:2')
  return {fetch:(url,options)=>room.fetch(new Request(url,options))}
 }}}
 const session={employee_id:2,wallet_address:'wallet-two'}
 let owner=true
 const run=action=>podcast({method:'POST'},new URL('https://maxifriends.com/desk/podcast'),env,{},{
  securityRateLimit(){},requireSession:()=>session,json:x=>x,ownedNfts:async()=>[],
  isPlatformOwner:async(database,s)=>database===DB&&s===session&&owner,
  readJson:()=>({action,title:'Sunday',consent:true,isPlatformOwner:true,holder:true,premium:true})
 })
 assert.equal((await run('home')).left,3600000)
 assert.ok((await run('open')).ticket)
 owner=false
 await assert.rejects(run('open'),{status:403})
 assert.equal(DB.db.prepare('SELECT count(*) n FROM maxi_plus_accounts WHERE owner=2').get().n,0)
})
test('private room socket refuses foreign origins',async()=>{
 await assert.rejects(podcast(new Request('https://example.com',{headers:{Origin:'https://example.com',Upgrade:'websocket'}}),new URL('https://example.com/desk/podcast/socket?host=1'),{},{},{}),{status:403})
})

test('published pages whitelist metadata and only their owner can unpublish',async t=>{
 const {DB,room}=setup(t)
 const env={DB,PLUS_CHECKOUT:'open',WORLD:{idFromName:x=>x,get:()=>({fetch:(url,options)=>room.fetch(new Request(url,options))})}}
 const run=(employee_id,b)=>podcast({method:'POST'},new URL('https://maxifriends.com/desk/podcast'),env,{},{
  securityRateLimit(){},requireSession:()=>({employee_id}),readJson:()=>b,json:x=>x
 })
 await assert.rejects(run(1,{action:'home'}))
 DB.db.prepare('INSERT INTO maxi_plus_accounts(owner,customer,snapshot,refreshed) VALUES(1,?,?,unixepoch())').run('demo',JSON.stringify({active:true,until:Date.now()/1000+200}))
 assert.equal((await run(1,{action:'home'})).left,3600000)
 const end=Math.floor(Date.now()/1000)+600
 env.PLUS_LIVE_KEY='rk_live_fixture'
 const price={id:'price_1UnAKwDqO8aTQfC5BXIVvViq',product:'prod_VokDahnaWMv51m',livemode:true,currency:'usd',unit_amount:499,recurring:{interval:'month',interval_count:1}}
 t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{customer:'demo',metadata:{project:'maxi_plus'},livemode:true,status:'trialing',trial_end:end,items:{data:[{quantity:1,price,current_period_end:end}]}}]}))
 assert.ok((await run(1,{action:'open',title:'Sunday',consent:true})).ticket)
 const publish={action:'publish',public:true,title:'Sunday',video:'abcdefghijk',private:'secret',markers:[{time:1,label:'Intro',token:'private'}]}
 await assert.rejects(run(1,{...publish,video:'javascript:bad'}))
 const {id}=await run(1,publish)
 assert.equal((await run(1,{action:'home'})).episodes[0].id,id)
 await run(2,{action:'remove',id})
 const page=await run(null,{action:'view',id})
 assert.equal(page.title,'Sunday')
 assert.deepEqual(page.markers,[{time:1,label:'Intro'}])
 assert.equal(page.private,undefined)
 await run(1,{action:'remove',id})
 await assert.rejects(run(null,{action:'view',id}),{status:404})
})

test('Drive resumes after interruption and never sends media to MAXI',async t=>{
 const {drive}=await import('../studio/record/files.js')
 globalThis.window=globalThis
 globalThis.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient:opts=>({requestAccessToken:()=>opts.callback({access_token:'test',expires_in:3600})})}}}
 t.after(()=>{delete globalThis.window;delete globalThis.google})
 const ranges=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(new URL(url).host,'www.googleapis.com')
  if(opts.method==='POST')return new Response(null,{headers:{Location:'https://www.googleapis.com/resume'}})
  ranges.push(opts.headers['Content-Range'])
  if(ranges.length===1)throw Error('Offline')
  if(ranges.length===2)return new Response(null,{status:308,headers:{Range:'bytes=0-262143'}})
  return Response.json({id:'done'})
 })
 await drive(new Blob([new Uint8Array(524288)]),'Sunday.webm','demo',()=>{})
 assert.deepEqual(ranges,['bytes 0-524287/524288','bytes */524288','bytes 262144-524287/524288'])
})

test('verified collection holders share one 60-minute meter with MAXI+ regardless of count',async t=>{
 const {DB,room}=setup(t)
 let count=1
 const env={DB,HELIUS_API_KEY:'fixture',WORLD:{idFromName:x=>x,get:key=>{
  assert.equal(key,'podcast-v1:1')
  return {fetch:(url,options)=>room.fetch(new Request(url,options))}
 }}}
 const run=(action,wallet='wallet-one')=>podcast({method:'POST'},new URL('https://maxifriends.com/desk/podcast'),env,{},{
  securityRateLimit(){},requireSession:()=>({employee_id:1,wallet_address:wallet}),
  readJson:()=>({action,title:'Fooly test',consent:true,premium:true,holder:true,wallet_address:'fake',count:100}),
  json:x=>x,ownedNfts:(address,key)=>{
   assert.equal(address,'wallet-one');assert.equal(key,'fixture')
   if(count<0)throw Error('Unavailable')
   return Array.from({length:count},()=>({}))
  }
 })
 for(count of [1,2,3,5,10,16]){
  assert.equal((await run('home')).left,3600000)
  assert.ok((await run('open')).ticket)
 }
 const now=Date.now()
 room.start(now);room.finish(now+60000)
 assert.equal((await run('home')).left,3540000)
 count=0
 await assert.rejects(run('open'),{status:403})
 await assert.rejects(run('open','member:1'),{status:403})
 count=-1
 await assert.rejects(run('open'),{status:409})
 env.PLUS_CHECKOUT='open'
 await assert.rejects(run('home'),{status:409})
 DB.db.prepare('INSERT INTO maxi_plus_accounts(owner,customer,snapshot,refreshed) VALUES(1,?,?,unixepoch())').run('demo',JSON.stringify({active:true,until:Date.now()/1000+200}))
 assert.equal((await run('home')).left,3540000)
 count=16
 assert.equal((await run('home')).left,3540000)
 room.start(now);room.finish(now+3540000)
 await assert.rejects(run('open'),{status:409})
})
