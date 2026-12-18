import test from 'node:test'
import assert from 'node:assert/strict'
import {WorldRoom} from '../backend/world-room.js'
import {memory} from './memory-db.js'
import {ensureTables,handleCreatorStreamRoute} from '../backend/stream-backend.js'

function setup(t){
 const server=new WorldRoom({waitUntil(){}},{})
 t.after(()=>{clearInterval(server.timer);clearInterval(server.plaza.timer)})
 const join=(id,blocked=[],mode='plaza',code='',space='')=>{
  const events={},messages=[]
  const ws={messages,send:s=>messages.push(JSON.parse(s)),close(n,s){this.reason=s},
   addEventListener(k,f){events[k]=f},emit(m){events.message({data:JSON.stringify(m)})}}
  server.enter(ws,{id,mode,code,space,name:'MF '+id,blocked,expires:Date.now()+200000,avatar:2})
  return ws
 }
 return {server,join}
}

test('Visitors keep their own identity and cannot broadcast through a block',async t=>{
 const {server,join}=setup(t)
 const a=join(1),b=join(2),c=join(3,[1])
 assert.equal(a.messages.length,2)
 assert.equal(c.messages[0].people.length,2)
 assert.ok(join(1).reason)
 a.emit({type:'walk',id:2,x:100,z:-100})
 assert.deepEqual([b.messages.at(-1).id,b.messages.at(-1).tx,b.messages.at(-1).tz],[1,11.5,-3])
 a.emit({type:'say',text:'Hi',id:3})
 a.emit({type:'say',text:'spam'})
 assert.deepEqual(b.messages.at(-1),{type:'say',id:1,text:'Hi'})
 assert.equal(c.messages.length,1)
 a.emit({type:'invite',peer:2})
 server.plaza.block(1,2)
 assert.equal(b.messages.at(-1).type,'gone')
 b.emit({type:'accept',peer:1})
 assert.equal(server.rooms.size,0)
 server.plaza.sweep(Date.now()+46000)
 assert.equal(server.plaza.people.size,0)
})

test('An invite requires the other player and reserves the same team until both arrive',t=>{
 const {server,join}=setup(t)
 const a=join(1),b=join(2),c=join(3)
 a.emit({type:'invite',peer:2})
 assert.equal(b.messages.at(-1).type,'offer')
 a.emit({type:'accept',peer:2})
 c.emit({type:'accept',peer:1})
 assert.equal(server.rooms.size,0)
 b.emit({type:'accept',peer:1})
 const code=a.messages.find(m=>m.type==='party').code
 assert.equal(b.messages.find(m=>m.type==='party').code,code)
 assert.equal(c.messages.some(m=>m.code===code),false)
 assert.ok(join(4,[],'join',code).reason)
 assert.equal(join(2,[],'join',code).messages[0].slot,1)
 assert.equal(join(1,[],'join',code).messages[0].slot,0)
 assert.equal(server.rooms.get(code).private,true)
})

test('Declining and expiring invitations leave players in the Plaza',t=>{
 const {server,join}=setup(t)
 const a=join(1),b=join(2)
 a.emit({type:'invite',peer:2});b.emit({type:'decline',peer:1})
 assert.equal(a.messages.at(-1).type,'cancelled')
 b.emit({type:'invite',peer:1});server.plaza.sweep(Date.now()+26000)
 a.emit({type:'accept',peer:2})
 assert.equal(server.rooms.size,0)
 assert.equal(server.plaza.people.size,2)
})

test('Casting requires an approved creator and explicit opt-in. The directory follows opt-out.',async t=>{
 const DB=memory()
 await ensureTables(DB)
 DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,status TEXT,is_public INTEGER,primary_nft_image TEXT,app_username TEXT);
 CREATE TABLE maxi_profile_avatars(employee_id INTEGER);
 INSERT INTO employees VALUES(1,'Creator','ACTIVE',1,'','creator');
 INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(1,'abc');
 INSERT INTO creator_stream_access(employee_id,status) VALUES(1,'pending');`)
 const env={DB,CLOUDFLARE_ACCOUNT_ID:'test',CLOUDFLARE_STREAM_API_TOKEN:'test'}
 t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,result:[{status:{state:'live-inprogress'}}]}))
 async function query(body){
  const url=new URL('https://example.test/stream/'+(body?'creator/channel':'channels'))
  return handleCreatorStreamRoute(new Request(url,{method:body?'PATCH':'GET'}),url,env,{},{json:d=>d,readJson:()=>body,
   requireSession:()=>({employee_id:1}),securityRateLimit:()=>{},portalRole:()=>'',httpError:(s,m)=>Error(m)})
 }
 await assert.rejects(query({plazaCast:true}),/approved/)
 DB.db.exec("UPDATE creator_stream_access SET status='approved'; INSERT INTO mf_broadcast_requests(employee,status) VALUES(1,'approved')")
 assert.equal((await query()).channels[0].plazaCast,false)
 assert.equal((await query({plazaCast:true})).channel.plazaCast,true)
 await query({title:'Title only'})
 const live=(await query()).channels[0]
 assert.equal(live.plazaCast,true);assert.equal(live.isLive,true)
 await query({plazaCast:false,studioCast:true})
 assert.equal((await query()).channels[0].studioCast,true)
 assert.equal((await query()).channels[0].plazaCast,false)
})

test('Nearby audio requires opt-in, same room, distance and no blocks',t=>{
 const {server,join}=setup(t)
 const a=join(1),b=join(2),c=join(3,[],'plaza','','h1'),d=join(4,[1])
 const packet={type:'audio',data:btoa('a'.repeat(1024))}
 for(const x of [a,c,d])x.emit({type:'listen',on:true})
 const count=x=>x.messages.filter(m=>m.type==='audio').length
 a.emit(packet);assert.equal(count(b),0)
 b.emit({type:'listen',on:true})
 const p=server.plaza.people.get(1),q=server.plaza.people.get(2)
 p.audio=0;a.emit(packet)
 assert.deepEqual([b,c,d].map(count),[1,0,0])
 q.x=q.tx=10;p.audio=0;a.emit(packet);assert.equal(count(b),1)
 a.emit({type:'say',text:'Hello'})
 assert.equal(c.messages.length,1)
})

test('Downtown visitors change venues without carrying chat or presence across rooms',t=>{
 const {join}=setup(t)
 const enter=(id,venue)=>join(id,[],'plaza','','city-'+venue)
 const a=enter(1,'club'),b=enter(2,'club'),c=enter(3,'heights')
 a.emit({type:'say',text:'Good set!'})
 assert.equal(b.messages.at(-1).text,'Good set!')
 assert.equal(c.messages.length,1)
 a.emit({type:'leave'})
 assert.equal(b.messages.at(-1).type,'gone')
 const visitor=enter(1,'heights')
 assert.deepEqual(visitor.messages[0].people.map(p=>p.id),[1,3])
 visitor.emit({type:'say',text:'Anyone home?'})
 assert.equal(c.messages.at(-1).text,'Anyone home?')
 assert.equal(b.messages.at(-1).type,'gone')
})
test('Plaza peers see studio outfits within the supported roster only',t=>{
 const {join}=setup(t)
 const a=join(1),b=join(2)
 const before=b.messages.length
 a.emit({type:'skin',avatar:26})
 assert.equal(b.messages.length,before)
 a.emit({type:'skin',avatar:25})
 assert.equal(b.messages.at(-1).person.avatar,25)
})

function hq(t){
 const {server,join}=setup(t)
 const enter=(id,blocked=[],space='maxi-club')=>join(id,blocked,'plaza','',space)
 const a=enter(1)
 const invite=(id,socket)=>{
  server.plaza.people.get(1).asked=0
  a.emit({type:'invite',peer:id})
  socket.emit({type:'accept',peer:1})
 }
 a.emit({type:'createCrew',game:'gp'})
 return {server,join,a,invite,enter}
}

test('HQ requires all four confirmations, preserves slots and waits for assets',t=>{
 const {server,join,a,invite,enter}=hq(t)
 const crew=[a,enter(2),enter(3),enter(4)]
 for(let i=1;i<4;i++)invite(i+1,crew[i])
 const outside=enter(5)
 invite(5,outside)
 assert.ok(!outside.messages.some(m=>m.type==='crew'||m.type==='offer'))
 crew[1].emit({type:'choose',game:'race'})
 for(const p of crew.slice(0,3))p.emit({type:'confirm',on:true,game:'gp'})
 a.emit({type:'launch',game:'gp'})
 assert.equal(server.rooms.size,0)
 crew[3].emit({type:'confirm',on:true,game:'gp'})
 crew[1].emit({type:'launch',game:'gp'})
 assert.equal(server.rooms.size,0)
 a.emit({type:'launch',game:'gp'})
 const [r]=server.rooms.values()
 assert.equal(r.gp,true);assert.equal(r.private,true)
 assert.deepEqual(r.reserved,[1,2,3,4])
 for(const p of crew)assert.equal(p.messages.find(m=>m.type==='party').code,r.code)
 assert.ok(!outside.messages.some(m=>m.code===r.code))
 for(const id of [4,2,1,3]){
  assert.equal(r.phase,'lobby')
  assert.ok(join(6,[],'join',r.code).reason)
  const ws=join(id,[],'join',r.code)
  assert.equal(ws.messages[0].slot,id-1)
  ws.emit({type:'ready'})
 }
 assert.equal(r.phase,'count')
 assert.equal(r.reserved,undefined)
})

test('HQ changes clear ready checks, and host migration requires fresh consent',t=>{
 const {server,a,enter,invite}=hq(t),b=enter(2),c=enter(3)
 invite(2,b);invite(3,c)
 for(const p of [a,b,c])p.emit({type:'confirm',on:true,game:'gp'})
 a.emit({type:'choose',game:'race'})
 b.emit({type:'confirm',on:true,game:'gp'})
 assert.deepEqual(c.messages.at(-1).ready,[])
 a.emit({type:'launch',game:'race'})
 assert.equal(server.rooms.size,0)
 c.emit({type:'confirm',on:true,game:'race'})
 a.emit({type:'leave'})
 const latest=b.messages.filter(m=>m.type==='crew').at(-1)
 assert.deepEqual(latest.ids,[2,3])
 assert.deepEqual(latest.ready,[])
 b.emit({type:'choose',game:'circuit'})
 assert.equal(c.messages.at(-1).game,'circuit')
 c.emit({type:'leaveCrew'})
 assert.deepEqual(b.messages.at(-1).ids,[2])
})

test('HQ cannot invite across floors or around a block and evicts separated players',t=>{
 const {a,server,enter,invite}=hq(t)
 const b=enter(2),c=enter(3,[2]),d=enter(4,[],'maxi-terrace')
 invite(2,b);invite(3,c);invite(4,d)
 for(const p of [c,d])assert.ok(!p.messages.some(m=>m.type==='offer'||m.type==='crew'))
 a.emit({type:'say',text:'Hi lobby'})
 assert.ok(!d.messages.some(m=>m.type==='say'))
 server.plaza.block(2,1)
 assert.equal(server.plaza.people.get(2).team,null)
 assert.equal(server.plaza.people.get(1).team.members.length,1)
 assert.equal(b.messages.at(-1).type,'gone')
})

test('HQ invites cannot be self-accepted, replayed or accepted after expiry',t=>{
 const {a,server,enter}=hq(t),b=enter(2)
 a.emit({type:'invite',peer:2});a.emit({type:'accept',peer:2})
 assert.equal(server.plaza.people.get(2).team,undefined)
 server.plaza.sweep(Date.now()+27000)
 b.emit({type:'accept',peer:1})
 assert.equal(server.plaza.people.get(2).team,undefined)
 assert.equal(server.rooms.size,0)
})
