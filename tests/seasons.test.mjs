import {seasonFixture} from './season-fixture.js'
import {calendar,accuracy,midnight} from '../seasons/rules.js'
import {day} from '../community/rules.js'
import {maintenance} from '../backend/seasons.js'
import {addressOK} from '../backend/season-markets.js'
import {VoiceRelay} from '../backend/season-voice.js'
import test from 'node:test'
import assert from 'node:assert/strict'

test('Pacific season rollover, DST and prior winners',async()=>{
 const first=calendar(midnight('2026-12-16'))
 assert.equal(first.day,1)
 assert.equal(first.n,1)
 assert.equal(calendar(first.end-1).day,90)
 assert.equal(calendar(first.end).n,2)
 assert.equal(first.end-first.begin,90*day-3600000)
 const {db,env,run}=await seasonFixture()
 db.exec("INSERT OR IGNORE INTO attendance VALUES(1,'2026-12-17',10);INSERT INTO sx_join VALUES(1,1,1)")
 await maintenance(env,{},first.end)
 const result=db.prepare('select * from sx_finish').get()
 assert.ok(result.points>=2)
 assert.equal(result.place,1)
 db.exec("DELETE FROM attendance")
 await maintenance(env,{},first.end+day)
 assert.equal(db.prepare('select points from sx_finish').get().points,result.points)
 assert.equal((await run(1,'career')).history[0].season,1)
})
test('Private pages require auth, standings are opt-in and block aware',async()=>{
 const {db,run}=await seasonFixture()
 const {s}=await run(0,'season')
 for(const path of ['brief','store','audio','wallets','career?id=3'])await assert.rejects(run(0,path))
 for(const path of ['season','markets','social','tasks','sponsors','career?id=2'])assert.ok((await run(0,path)).success)
 await assert.rejects(run(3,'season',{action:'join',season:s.n}))
 await run(1,'season',{action:'join',season:s.n})
 assert.equal((await run(0,'season')).board[0].points,2)
 db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 assert.equal((await run(2,'season')).count,0)
 await run(1,'season',{action:'leave'})
 assert.equal((await run(1,'season')).count,0)
})
test('A bounty reserves funds and cannot be awarded or refunded twice',async()=>{
 const {run,env}=await seasonFixture(),post=(id,action,more)=>run(id,'tasks',{action,...more})
 const b={reward:55,days:1,title:'New cover',brief:'For a new track'}
 const {task}=await post(1,'create',b)
 assert.equal((await run(1,'store')).balance,65)
 await assert.rejects(post(1,'create',{...b,reward:100}))
 await assert.rejects(post(1,'submit',{task,body:'me'}))
 await post(2,'submit',{task,body:'mine'})
 assert.equal((await run(0,'tasks')).entries.length,0)
 await assert.rejects(post(1,'cancel',{task}))
 await assert.rejects(post(2,'award',{task,peer:2}))
 await post(1,'award',{task,peer:2})
 await assert.rejects(post(1,'award',{task,peer:2}))
 assert.equal((await run(2,'store')).balance,55)
 const next=await post(1,'create',b)
 await post(1,'cancel',next)
 await post(1,'create',b)
 await maintenance(env,{},Date.now()+5*day)
 await maintenance(env,{},Date.now()+6*day)
 assert.equal((await run(1,'store')).balance,65)
 assert.equal((await run(1,'career')).stats.earned,120)
 assert.equal((await run(2,'career')).stats.bounties,1)
})
test('A moderator approves sponsors, verified show channels and competition results',async()=>{
 const {run}=await seasonFixture()
 const prop={brand:'Demo',title:'Weekly contest',body:'Write a review',kind:'Competition',action:'propose'}
 await run(2,'sponsors',prop)
 assert.equal((await run(0,'sponsors')).promos.length,0)
 await assert.rejects(run(2,'sponsors',{action:'approved',promo:1}))
 await run(1,'sponsors',{action:'approved',promo:1})
 await run(1,'sponsors',{action:'enter',promo:1,body:'Hello'})
 assert.equal((await run(0,'sponsors')).entries.length,0)
 await run(2,'sponsors',{action:'choose',promo:1,peer:1})
 assert.equal((await run(0,'sponsors')).promos[0].winner,1)
 const {s}=await run(1,'season')
 const show={action:'show',uid:'0123456789abcdef0123456789abcdef',starts:s.end+500}
 await assert.rejects(run(2,'season',show))
 await run(1,'season',show)
 assert.equal((await run(0,'season')).shows.length,1)
})
test('Profile cosmetics use receipts, guard MAXI+ and keep lifetime earnings private by default',async()=>{
 const {run}=await seasonFixture()
 const buy=item=>run(1,'store',{action:'buy',item})
 await buy('signal');await buy('signal')
 assert.equal((await run(1,'store')).balance,85)
 await assert.rejects(buy('ticket'))
 await assert.rejects(buy('prism'))
 assert.equal((await run(0,'career?id=1')).worn.Badge,'signal')
 assert.equal((await run(0,'career?id=1')).stats.earned,undefined)
 await run(1,'social',{action:'prefs',earnings:true})
 assert.equal((await run(0,'career?id=1')).stats.earned,120)
})
test('Visits need both opt-ins, revocation purges, and presence expires',async()=>{
 const {db,run}=await seasonFixture()
 const set=(id,on)=>run(id,'social',{action:'prefs',online:on,visits:on})
 const visit=()=>run(2,'social',{action:'visit',peer:1})
 await set(1,true);await visit();assert.equal((await run(1,'social')).visitors.length,0)
 await set(2,true);await visit();assert.equal((await run(1,'social')).visitors[0].id,2)
 assert.equal((await run(1,'social')).friends.length,1)
 db.exec('UPDATE sx_prefs SET seen=0')
 assert.equal((await run(1,'social')).friends.length,0)
 await set(2,false);await set(2,true)
 assert.equal((await run(1,'social')).visitors.length,0)
})
test('Weekly debate, one vote per member, no self-voting or vote inflation',async()=>{
 const {run}=await seasonFixture()
 const week=(await run(1,'social')).s.week+1
 const msg={action:'speak',stance:'Agree',body:'Definitely',week}
 await run(2,'social',msg)
 await assert.rejects(run(2,'social',msg))
 await assert.rejects(run(2,'social',{action:'vote',peer:2}))
 for(let n=0;n<2;n++)await run(1,'social',{action:'vote',peer:2})
 assert.equal((await run(0,'social')).debate[0].votes,1)
 await run(1,'social',{action:'hide',peer:2})
 assert.equal((await run(0,'social')).debate.length,0)
})
test('Daily votes, prior close, fresh daily briefing and narrative counts',async()=>{
 const {run,db}=await seasonFixture()
 assert.equal((await run(2,'brief')).locked,true)
 const {s}=await run(0,'markets')
 const yesterday=new Date(Date.parse(s.today)-day).toISOString().slice(0,10)
 db.prepare('INSERT INTO cm_closes VALUES(?,?,?)').run(yesterday,Date.now()-day,'[{"coin":"SOL","price":80}]')
 db.exec("INSERT INTO maxi_floor_posts(employee_id,body) VALUES(2,'$SOL'),(3,'$SOL')")
 for(const choice of ['Bullish','Bearish'])await run(1,'markets',{choice,coin:'SOL'})
 const data=await run(1,'markets')
 assert.equal(data.votes.length,1)
 assert.equal(data.votes[0].choice,'Bearish')
 assert.equal(data.personal.items[0].overnight,25)
 assert.equal(data.trends[0].recent,1)
 assert.equal((await run(0,'markets')).personal,null)
 assert.ok(accuracy(Array(30).fill({result:'hit'})).score>accuracy([{result:'hit'}]).score)
})
test('Public-address follows are private, validate size and make no write calls',async t=>{
 const {run}=await seasonFixture()
 const address='11111111111111111111111111111111'
 assert.ok(addressOK(address))
 assert.ok(!addressOK(address.repeat(2)))
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
  assert.equal(JSON.parse(opts.body).method,'getSignaturesForAddress')
  return Response.json({result:[{signature:'a'.repeat(88),blockTime:100}]})
 })
 await run(1,'wallets',{address,label:'Sample',action:'follow'})
 assert.equal((await run(1,'wallets')).events.length,1)
 assert.equal((await run(2,'wallets')).wallets.length,0)
 await run(1,'wallets',{action:'forget',address})
 assert.equal((await run(1,'wallets')).wallets.length,0)
})
test('Audio relay rejects nonmembers before host joins, forwards only speaker frames and enforces removal',()=>{
 const r=new VoiceRelay()
 const connect=(id,host=false)=>{
  const ws={msgs:[],send(x){this.msgs.push(x)},close(n,why){this.reason=why},addEventListener(){}}
  r.join(ws,{id,name:'Member',host,expires:Date.now()+3000,blocked:[]})
  return ws
 }
 assert.match(connect(2).reason,/host/)
 const host=connect(1,true)
 const guest=connect(2),frame=new ArrayBuffer(1600)
 r.receive(r.peers.get(2),frame)
 assert.ok(!host.msgs.includes(frame))
 r.receive(r.peers.get(2),'talk');r.receive(r.peers.get(2),frame)
 assert.ok(host.msgs.includes(frame))
 r.receive(r.peers.get(1),'kick:2')
 assert.equal(guest.reason,'Removed by host')
 assert.ok(connect(2).reason)
 r.drop(r.peers.get(1))
})

test('Worker verifies signed requests, public APIs, membership upgrades and expired perks',async t=>{
 const {default:worker}=await import('../backend/worker.js')
 const {createHash}=await import('node:crypto')
 const {env,db}=await seasonFixture()
 let items=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(new URL(url).hostname!=='mainnet.helius-rpc.com'||JSON.parse(init.body).method!=='getAssetsByOwner')throw Error('Unexpected request')
  return Response.json({result:{items}})
 })
 db.exec(`ALTER TABLE employees ADD COLUMN primary_nft_name TEXT;
 CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id,token_hash,expires_at,last_seen_at,wallet_address);
 CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,PRIMARY KEY(bucket,key_hash));`)
 db.prepare("INSERT INTO employee_sessions(employee_id,token_hash,expires_at,wallet_address) VALUES (1,?,?,'example')").run(createHash('sha256').update('test').digest('hex'),new Date(Date.now()+day).toISOString())
 const request=(path,auth=false,body)=>worker.fetch(new Request('https://worker.test/'+path,{
  method:body?'POST':'GET',headers:{Origin:'https://maxifriends.com',...(auth?{Authorization:'Bearer test'}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)
 }),env)
 for(const k of ['season','career?id=1','tasks','markets','sponsors','social'])assert.equal((await request('seasons/'+k)).status,200,k)
 for(const k of ['audio','wallets','store','brief','season','social','markets','career','sponsors','settings']){
  const r=await request('seasons/'+k,true)
  assert.equal(r.status,200,k)
  assert.match(r.headers.get('Cache-Control'),/no-store/)
 }
 assert.equal((await request('seasons/social',false,{action:'prefs'})).status,401)
 assert.equal((await request('seasons/sponsors',true,{action:'approved',promo:1})).status,403)
 assert.equal((await request('seasons/socket?room=1')).status,403)
 for(let i=1;i<=12;i++)assert.equal((await request('community/circles',true,{action:'create',name:'Test '+i})).status,200)
 assert.equal((await request('community/circles',true,{action:'create',name:'Thirteen'})).status,409)
 env.PLUS_WEBHOOK_SECRET='fixture'
 const now=Math.floor(Date.now()/1000)
 await request('seasons/store',true)
 db.prepare('INSERT INTO maxi_plus_accounts(owner,customer,snapshot,refreshed) VALUES(1,?,?,?)').run('test',JSON.stringify({active:true,until:now+200}),now)
 assert.equal((await request('community/circles',true,{action:'create',name:'Thirteen'})).status,200)
 assert.equal((await request('seasons/store',true,{action:'equip',item:'prism'})).status,200)
 assert.equal((await (await request('seasons/career?id=1')).json()).worn.Plate,'prism')
 db.exec('DELETE FROM maxi_plus_accounts')
 assert.equal((await (await request('seasons/career?id=1')).json()).worn.Plate,undefined)
 assert.equal((await request('seasons/store',true,{action:'equip',item:'prism'})).status,403)
 const chat='gather/rooms'
 const canCreate=async()=> (await (await request(chat+'?access=create',true)).json()).canCreate
 const create=()=>request(chat,true,{action:'create',name:'Fixture team'})
 assert.equal((await request(chat+'?access=create')).status,401)
 assert.equal(await canCreate(),false)
 db.exec("UPDATE employees SET primary_nft_name='Stupid MF #0' WHERE id=1")
 assert.equal(await canCreate(),true)
 assert.equal((await create()).status,200)
 assert.equal((await (await request('seasons/markets',true)).json()).plus,true)
 db.exec("UPDATE employees SET primary_nft_name='Stupid MF #1' WHERE id=1")
 const asset={id:'fixture',ownership:{owner:'example'},grouping:[{group_key:'collection',group_value:'FD2k6uSYStUdw9g3PmBHWVcs7btAfxCMFRutUpyeB7nV',verified:true}]}
 items=[{...asset,burnt:true},{...asset,ownership:{owner:'elsewhere'}},{...asset,grouping:[]}]
 assert.equal(await canCreate(),false)
 items=[asset]
 assert.equal(await canCreate(),true)
 assert.equal((await create()).status,200)
 items=[]
 assert.equal((await create()).status,403)
})
test('Members cannot list, ticket or moderate a blocked audio room',async()=>{
 const {env,run,db}=await seasonFixture()
 const relay=new VoiceRelay()
 env.WORLD={idFromName:x=>x,get:()=>({fetch:(u,init)=>relay.handle(new Request(u,init))})}
 const {room}=await run(1,'audio',{action:'create',title:'Markets'})
 assert.ok((await run(2,'audio',{action:'ticket',room})).key)
 await assert.rejects(run(2,'audio',{action:'end',room}))
 db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 assert.equal((await run(2,'audio')).rooms.length,0)
 await assert.rejects(run(2,'audio',{action:'ticket',room}))
 await run(1,'audio',{action:'end',room})
 assert.equal(relay.tickets.size,0)
 assert.equal((await run(1,'audio')).rooms.length,0)
})

test('Lifetime Bucks earned counts platform credits only, even after repeated peer transfers',async t=>{
 const {db,run}=await seasonFixture()
 t.after(()=>db.close())
 const put=db.prepare("INSERT INTO shift_ledger VALUES(1,?,?,'2026-12-30',1)")
 for(const entry of ['gift/in/1','job-payout/2','sale/3','refund/job/4','award/5'])put.run(entry,1000)
 put.run('activity/2026-12-30/post',25)
 put.run('referral/3',50)
 assert.equal((await run(1,'career')).stats.earned,120+25+50)
})
