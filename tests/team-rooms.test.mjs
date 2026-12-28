import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {roomApi} from '../backend/team-rooms.js'
import {gather} from '../backend/gather.js'
function roomDb(){
 const d=new DatabaseSync(':memory:')
 d.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status,is_public);
 INSERT INTO employees VALUES(1,'A','a','ACTIVE',1),(2,'B','b','ACTIVE',1),(3,'C','c','ACTIVE',0);
 CREATE TABLE world_social(player,peer,state);
 CREATE TABLE maxi_teams(id INTEGER PRIMARY KEY,name,owner_employee_id INTEGER,status);
 INSERT INTO maxi_teams VALUES(2,'Group',1,'active');`)
 const db={prepare(s){
  const execute=(method,args)=>{
   const values=[]
   const sql=s.replace(/\?(\d+)/g,(_,n)=>{values.push(args[n-1]);return '?'})
   return d.prepare(sql)[method](...(values.length?values:args))
  }
  const stmt=(args=[])=>({bind:(...values)=>stmt(values),first:()=>execute('get',args),all:()=>({results:execute('all',args)}),run:()=>({meta:execute('run',args)})})
  return stmt()
 },batch:xs=>xs.map(x=>x.run())}
 return db
}
export function setup(){
 const db=roomDb()
 return (id,b={},now=Date.now())=>roomApi({db,q:(s,...args)=>db.prepare(s).bind(...args),id,b,write:!!b.action,now,send:x=>({viewer:id,...x}),error:(status,msg)=>{throw Object.assign(Error(msg),{status})},pass:()=>({active:id===1}),limit:()=>{}})
}
test('team creation checks the signed-in owner or current NFT, without granting access to other rooms or projects',async()=>{
 const DB=roomDb(),env={DB,HELIUS_API_KEY:'fixture'}
 let owner=true,holds=true,offline=false,checks=0
 const call=(id,b={})=>{
  const auth=()=>id?{employee_id:id,wallet_address:'wallet-'+id,account_type:'nft_holder'}:null
  const url=new URL('https://example.org/gather/rooms')
  if(!b.action)url.search=new URLSearchParams(b)
  return gather({method:b.action?'POST':'GET'},url,env,{},{
   optionalSession:auth,requireSession:auth,readJson:()=>b,json:x=>x,securityRateLimit(){},
   isPlatformOwner:(db,s)=>db===DB&&owner&&s.employee_id===1,
   ownedNfts:(wallet,key)=>{
    checks++
    if(offline)throw Error('unavailable')
    return holds&&wallet==='wallet-2'&&key==='fixture'?[{mint:'verified'}]:[]
   }
  })
 }
 const access={access:'create'},create={action:'create',name:'Team chat'}
 await assert.rejects(call(0,access),{status:401})
 await call(2);await call(2,{summary:1})
 assert.equal(checks,0)
 offline=true
 assert.equal((await call(1,access)).canCreate,true)
 const {room}=await call(1,{...create,source:'team:2'})
 assert.equal(checks,0)
 await assert.rejects(call(2,access),{status:409})
 await assert.rejects(call(2,create),{status:409})
 offline=false
 assert.deepEqual(await call(2,access),{success:true,viewer:2,canCreate:true})
 await assert.rejects(call(2,{...create,source:'team:2'}),{status:403})
 await assert.rejects(call(2,{room}),{status:403})
 const other=await call(2,create)
 await assert.rejects(call(1,{room:other.room}),{status:403})
 holds=false
 assert.equal((await call(2,access)).canCreate,false)
 await assert.rejects(call(2,{...create,owner:true,holder:true,plus:true,wallet_address:'wallet-1',canCreate:true}),{status:403})
 owner=false
 await assert.rejects(call(1,create),{status:403})
 assert.equal((await call(2)).mine.length,1)
})
test('creation needs membership, private invite requires approval and revocation blocks reads and writes',async()=>{
 const api=setup(),create={action:'create',name:'Friends',source:'team:2'}
 await assert.rejects(api(0),{status:401})
 await assert.rejects(api(2,{...create,source:''}),{status:403})
 await assert.rejects(api(1,{...create,source:'hub:8'}),{status:403})
 const {room}=await api(1,create)
 const {details:{invite}}=await api(1,{room})
 assert.equal((await api(2)).explore.length,0)
 await assert.rejects(api(2,{action:'join',room}),{status:403})
 await assert.rejects(api(2,{action:'join',invite},Date.now()+700000000),{status:403})
 await api(2,{action:'join',invite})
 await assert.rejects(api(2,{room}),{status:403})
 await api(1,{room,action:'approve',peer:2})
 assert.equal((await api(2,{room})).details.invite,undefined)
 const post={room,action:'post',body:'hello',nonce:'1234567890123'}
 await api(2,post);await api(2,post)
 assert.equal((await api(1)).mine[0].unread,1)
 const message=(await api(1,{room})).chat[0].id
 await api(1,{room,action:'seen',message})
 assert.equal((await api(1)).mine[0].unread,0)
 await api(1,{room,action:'heart',message,value:true})
 await api(1,{room,action:'pin',message})
 assert.equal((await api(2,{room})).chat[0].hearts,1)
 await assert.rejects(api(2,{room,action:'promote',peer:2}),{status:403})
 await api(1,{room,action:'remove',peer:2})
 await api(2,{action:'join',invite})
 await assert.rejects(api(2,{room}),{status:403})
 await assert.rejects(api(2,post),{status:403})
 await api(1,{room,action:'rotate'})
 await assert.rejects(api(3,{action:'join',invite}),{status:403})
 await api(1,{room,action:'delete',message})
 assert.equal((await api(1,{room})).chat.length,0)
})
test('listed teams still require approval, events are staff only and links stay on site',async()=>{
 const api=setup(),{room}=await api(1,{action:'create',name:'Listed',listed:true})
 assert.equal((await api(2)).explore[0].id,room)
 await api(2,{action:'join',room})
 await assert.rejects(api(2,{room}),{status:403})
 await api(1,{action:'approve',peer:2,room})
 const event={action:'board',kind:'event',starts:Date.now()+60000,label:'Meet',room}
 await assert.rejects(api(2,event),{status:403})
 await api(1,event)
 await assert.rejects(api(2,{...event,kind:'market',link:'https://example.org/markets/?asset=solana'}),{status:400})
 await api(2,{...event,kind:'market',link:'https://maxifriends.com/markets/?asset=solana&tracking=123'})
 const {board}=await api(1,{room})
 assert.equal(board.length,2)
 assert.equal(board[0].path,'/markets/?asset=solana')
 await api(2,{room,action:'leave'})
 await assert.rejects(api(2,{room}),{status:403})
})
