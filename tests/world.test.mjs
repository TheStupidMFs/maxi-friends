import test from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {world,saveMatch} from '../backend/world.js'
import {WorldRoom} from '../backend/world-room.js'
import {advance,startRound,finishRound} from '../backend/world-game.js'

function fixture(){
 const db=memory()
 db.db.exec("CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name TEXT,app_username TEXT,is_public INTEGER,status TEXT)")
 for(let i=1;i<=5;i++)db.db.prepare("INSERT INTO employees VALUES(?,?,?,?, 'ACTIVE')").run(i,'Name '+i,'id'+i,i===4?0:1)
 const server=new WorldRoom({waitUntil(){}},{DB:db})
 const env={DB:db,WORLD:{idFromName:x=>x,get:()=>({fetch:(u,o)=>server.fetch(new Request(u,o))})}}
 const chats=[]
 async function call(path,id,body){
  const url=new URL('https://example.com/world/'+path)
  const req=new Request(url,{method:body?'POST':'GET'})
  return world(req,url,env,{},{
   requireSession(){if(!id)throw Error('login');return {employee_id:id,expires_at:'2099-01-01'}},
   securityRateLimit(){},readJson:()=>body,json:d=>d,ensureJobsTables(){},
   ensureConversation(db,...args){chats.push(args);return {id:28}}
  })
 }
 function join(id,mode='quick',code='',blocked=[],racing=false,gp=false,says=false){
  const messages=[],ws={messages,addEventListener(){},send:s=>messages.push(JSON.parse(s)),close(n,s){this.reason=s}}
  server.enter(ws,{id,mode,code,blocked,racing,gp,says,name:'Player '+id,avatar:0,expires:Date.now()+30000})
  clearInterval(server.timer);server.timer=null
  return ws
 }
 return {db,server,chats,call,join}
}

test('World requires a session for seats and ignores client identity and score',async()=>{
 const {call,server}=fixture()
 await assert.rejects(call('enter',null,{mode:'quick'}),/login/)
 const {key}=await call('enter',1,{mode:'quick',id:5,name:'Fake',avatar:45,xp:999})
 const t=server.tickets.get(key)
 assert.equal(t.name,'Name 1');assert.equal(t.id,1);assert.equal(t.avatar,0);assert.equal(t.xp,undefined)
 await assert.rejects(call('link',1,{peer:2}),/Play a match/)
})
test('Private rooms stay out of discovery. Blocks, duplicate joins and spectators cannot take seats',async()=>{
 const {call,server,join}=fixture()
 const a=join(1,'private'),code=a.messages[0].code
 assert.deepEqual((await call('list')).rooms,[])
 assert.ok(join(0,'watch',code).reason)
 assert.ok(join(2,'join',code,[1]).reason)
 assert.ok(join(1).reason)
 join(2,'join',code)
 const r=server.rooms.get(code)
 assert.equal(r.players[1].id,2)
 server.drop(r,r.players[1],false)
 assert.equal(join(2,'resume',code).messages[0].slot,1)
 await call('report',1,{peer:2,code,reason:'Inappropriate messages'})
 await call('block',1,{peer:2})
 assert.equal(r.players[0],null)
})
test('Only teammates who opted in can signal. Spectators never receive names, chat or signals',()=>{
 const {join,server}=fixture()
 const [a,b,c,d]=[1,2,3,4].map(id=>join(id)),code=a.messages[0].code,r=server.rooms.get(code)
 const act=(i,type,rest={})=>server.action(r,r.players[i],{type,...rest},Date.now())
 for(let i=0;i<4;i++)act(i,'ready')
 const viewer=join(0,'watch',code)
 act(0,'voice',{on:true});act(0,'signal',{data:'secret'})
 assert.ok(!b.messages.some(m=>m.type==='signal'))
 act(1,'voice',{on:true});act(0,'signal',{data:'secret'})
 act(0,'chat',{text:'hello'})
 assert.equal(b.messages.at(-2).data,'secret')
 for(const ws of [c,d,viewer])assert.ok(!ws.messages.some(m=>m.type==='signal'))
 assert.doesNotMatch(JSON.stringify(viewer.messages),/hello|Player|secret/)
 assert.equal(new Set(r.roster).size,4)
})
test('All seven games finish with bounded movement, no client-provided results and no idle XP',()=>{
 const {server,join}=fixture()
 const r=server.rooms.get(join(1).messages[0].code);join(2)
 for(let round=0;round<7;round++){
  r.round=round;startRound(r);r.phase='play'
  server.action(r,r.players[0],{type:'move',x:99,z:0,score:1000},Date.now())
  assert.equal(r.players[0].input,null)
  for(let i=0;i<250;i++){
   r.players[0].input={x:Math.cos(i/10),z:Math.sin(i/10),at:Date.now()}
   advance(r,.08,Date.now())
  }
  assert.ok(r.game.bodies.every(p=>Math.abs(p.x)<=6.25&&Math.abs(p.z)<=4.15))
  finishRound(r)
 }
 assert.equal(r.phase,'end');assert.equal(r.players[1].xp,0)
 assert.ok(r.players[0].xp>=70&&r.players[0].xp<=105)
})
test('Results are idempotent. Private and incomplete games never rank. Contact requires reciprocal consent',async()=>{
 const {db,call,chats}=fixture()
 await call('me',1)
 const r={id:'first',private:true,wins:[3,2],players:[1,2,3,4].map((id,slot)=>({id,slot,rounds:5,xp:65,ws:{}}))}
 await saveMatch(db,r);await saveMatch(db,r)
 assert.equal((await call('me',1)).xp,65)
 assert.deepEqual((await call('board')).board,[])
 r.private=false;r.id='second';r.players[3].rounds=2
 await saveMatch(db,r)
 assert.deepEqual((await call('board')).board,[])
 r.id='third';r.players[3].rounds=5
 await saveMatch(db,r)
 assert.equal((await call('board')).board.length,3)
 assert.equal((await call('me',1)).peers.find(x=>x.id===4).name,'Player')
 assert.equal((await call('link',1,{peer:2})).pending,true)
 assert.equal(chats.length,0)
 assert.equal((await call('link',2,{peer:1})).chat,28)
 assert.deepEqual(chats,[[2,1,'world',1]])
 await call('block',1,{peer:2})
 await assert.rejects(call('link',2,{peer:1}),/unavailable/)
 assert.ok(!(await call('me',2)).peers.some(p=>p.id===1))
})
test('HQ only lists opted-in mutual links who are currently visible in the public Plaza',async()=>{
 const {call,server,db}=fixture()
 await call('friends',1)
 db.db.exec("INSERT INTO world_social VALUES(1,2,'link'),(2,1,'link'),(1,3,'link')")
 const people=server.plaza.people
 for(const id of [2,3])people.set(id,{id,public:true,blocked:new Set(),expires:Date.now()+10000})
 assert.deepEqual((await call('friends',1)).online,[])
 db.db.exec("INSERT INTO hq_preferences VALUES(2,1),(3,1)")
 assert.equal((await call('friends',1)).online.length,1)
 people.get(2).space='h2'
 assert.deepEqual((await call('friends',1)).online,[])
 people.get(2).space=''
 db.db.exec("UPDATE hq_preferences SET presence=0 WHERE owner=2")
 assert.deepEqual((await call('friends',1)).online,[])
})
test('Race Cup has a separate queue, three server-scored legs and unranked XP',async()=>{
 const {server,join,db,call}=fixture()
 await call('me',1)
 const party=join(5).messages[0].code
 const code=join(1,'quick','',[],true).messages[0].code
 assert.notEqual(party,code)
 for(let i=2;i<=4;i++)assert.equal(join(i,'quick','',[],true).messages[0].code,code)
 const r=server.rooms.get(code)
 for(const p of r.players)server.action(r,p,{type:'ready'},Date.now())
 assert.equal(r.round,7)
 for(let k=7;k<=9;k++){
  r.round=k;startRound(r);r.phase='play'
  for(let i=0;i<251;i++){
   const now=Date.now()
   for(const p of r.players)server.action(r,p,{type:'move',x:Math.sin(i*.2),z:0,m:99999},now)
   advance(r,.08,now)
  }
  assert.ok(r.game.bodies.every(p=>p.m>0&&p.m<500))
  assert.equal(r.game.scores[0],Math.floor(r.game.bodies[0].m)+Math.floor(r.game.bodies[1].m))
  finishRound(r)
  assert.equal(r.phase,k===9?'end':'break')
 }
 assert.equal((await saveMatch(db,r)).length,4)
 assert.ok((await call('me',1)).xp>=30)
 assert.deepEqual((await call('board')).board,[])
})
test('Grand Prix keeps sprint rooms separate, resists forged finishes and plays all three circuits',async()=>{
 const {server,join,db,call}=fixture()
 await call('me',1)
 const sprint=join(5,'quick','',[],true).messages[0].code
 const code=join(1,'quick','',[],true,true).messages[0].code
 assert.notEqual(code,sprint)
 for(let i=2;i<=4;i++)assert.equal(join(i,'quick','',[],true,true).messages[0].code,code)
 const r=server.rooms.get(code)
 for(const p of r.players)server.action(r,p,{type:'ready'},Date.now())
 assert.equal(r.round,10)
 for(let k=10;k<=12;k++){
  r.round=k;startRound(r);r.phase='play'
  for(let i=0;i<950;i++){
   const now=1000+i*80
   for(const p of r.players)server.action(r,p,{type:'move',x:Math.sin(i*.15),z:0,done:1,m:99999},now)
   advance(r,.08,now)
   if(i===250)assert.ok(r.game.bodies.every(b=>!b.done))
  }
  finishRound(r)
  assert.equal(r.phase,k===12?'end':'break')
 }
 assert.equal((await saveMatch(db,r)).length,4)
 assert.deepEqual((await call('board')).board,[])
})
test('Studio character IDs survive tickets and the first unassigned ID is rejected',async()=>{
 const {call,server}=fixture()
 for(const avatar of [0,14,15,25,26]){
  const {key}=await call('enter',1,{mode:'quick',avatar})
  assert.equal(server.tickets.get(key).avatar,avatar<26?avatar:0)
 }
})

test('The Maxi requires an earned summit even with a saved avatar or client claim',async()=>{
 const {call,db,server}=fixture()
 const select=async()=>{
  const {key}=await call('enter',1,{mode:'quick',avatar:2,maxi:true})
  return server.tickets.get(key).avatar
 }
 assert.equal((await call('wardrobe',1)).maxi,false)
 assert.equal(await select(),0)
 db.db.exec('INSERT INTO summit_records(player,origin,started,earned) VALUES(1,0,1,2)')
 assert.equal((await call('wardrobe',1)).maxi,true)
 assert.equal(await select(),2)
 assert.equal((await call('wardrobe',2)).maxi,false)
})

test('MAXI Says public matchmaking is separate, capacity is 16, viewers cannot see identity or hear the room',async()=>{
 const {server,call,join}=fixture()
 await call('me',1)
 join(1)
 const enter=(id,mode='quick',code='')=>join(id,mode,code,[],false,false,true)
 for(let i=2;i<=17;i++)enter(i)
 const [,r]=server.rooms.values()
 assert.equal(r.players.filter(Boolean).length,16)
 enter(18)
 assert.equal(server.rooms.size,3)
 for(const p of r.players)server.action(r,p,{type:'ready'},Date.now())
 const viewer=enter(0,'watch',r.code)
 assert.equal(viewer.messages.at(-1).players[1].name,undefined)
 r.show.until=0;server.tick()
 const [a,b]=r.players
 const data='A'.repeat(1366)+'=='
 for(const p of [a,b])server.action(r,p,{type:'listen',on:true},Date.now())
 const heard=ws=>ws.messages.filter(m=>m.type==='audio').length
 for(const p of [a,b])server.action(r,p,{type:'audio',data},Date.now())
 assert.equal(heard(a.ws),0);assert.equal(heard(b.ws),1)
 assert.equal(heard(r.players[2].ws),0);assert.equal(heard(viewer),0)
 assert.equal(enter(19,'join',r.code).reason,'Room full, unavailable or in progress.')
})
test('MAXI Says persists completed online games once, counts online activity and never alters ranked records',async()=>{
 const {server,call,join,db}=fixture()
 await call('me',1)
 let saved
 server.ctx.waitUntil=p=>saved=p
 for(let i=1;i<=2;i++)join(i,'quick','',[],false,false,true)
 const [r]=server.rooms.values()
 const tick=()=>{r.show.until=0;server.tick()}
 const act=(slot,m)=>server.action(r,r.players[slot],m,Date.now())
 for(const p of r.players.filter(Boolean))act(p.slot,{type:'ready'})
 for(let n=1;n<=5;n++){
  tick()
  const a=(n-1)%2
  act(a,{type:'call',number:n,real:true,move:0,sequence:Array(r.show.size).fill(0)})
  tick()
  if(r.show.phase==='study')tick()
  for(let step=0;step<r.show.size;step++)act(1-a,{type:'answer',number:n,move:1-a,step})
  tick()
 }
 tick();await saved
 assert.equal(r.phase,'end')
 assert.deepEqual(r.show.winners,[0])
 assert.ok(r.players[0].saved)
 await saveMatch(db,r)
 const rows=db.db.prepare('SELECT xp,ranked,won FROM world_results ORDER BY player').all()
 assert.deepEqual(rows.map(p=>[p.xp,p.ranked,p.won]),[[22,0,1],[15,0,0]])
})
test('MAXI Says private shows reject spectators and do not reward an early exit',async()=>{
 const {server,call,join,db}=fixture()
 await call('me',1)
 join(1,'private','',[],false,false,true)
 const [r]=server.rooms.values()
 join(2,'join',r.code,[],false,false,true)
 for(const p of r.players.filter(Boolean))server.action(r,p,{type:'ready'},Date.now())
 assert.equal(join(0,'watch',r.code,[],false,false,true).reason,'Spectating unavailable')
 server.drop(r,r.players[1],true)
 r.show.until=0;server.tick()
 assert.equal(r.phase,'end')
 assert.deepEqual(await saveMatch(db,r),[])
})
