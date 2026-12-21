import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../backend/worker.js'
import {memory} from '../tests/memory-db.js'
import {createHash} from 'node:crypto'
test('Inbox, discovery and settings respect account boundaries',async t=>{
t.mock.method(globalThis,'fetch',async()=>{throw Error('Offline')})
const DB=memory(),env={DB,HELIUS_API_KEY:'offline',PLUS_CHECKOUT:'closed'}

DB.db.exec("CREATE TABLE employees(id INTEGER PRIMARY KEY,account_type TEXT,status TEXT,wallet_address TEXT,display_name TEXT,app_username TEXT,is_public INTEGER,primary_nft_name TEXT,primary_nft_image TEXT,employee_number TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP); CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY, employee_id INTEGER,wallet_address TEXT,token_hash TEXT,expires_at TEXT,last_seen_at TEXT);CREATE TABLE api_rate_limits(bucket,key_hash,window_start,hits,updated_at,primary key(bucket,key_hash));CREATE TABLE mf_logins(kind,subject,account); CREATE TABLE attendance(employee_id,clock_in_date,xp_earned,primary key(employee_id,clock_in_date));CREATE TABLE employee_stats(employee_id primary key,total_clock_ins,last_clock_in_date,updated_at)")
for(const [id,kind,handle] of [[25,'builder','qatestpro'],[26,'builder','qafree'],[27,'nft_holder','holder'],[28,'nft_holder','manager'],[29,'builder','googleUser']]){
const wallet=kind==='builder'?'member:'+id:'wallet'+id
DB.prepare("insert into employees(id,account_type,status,wallet_address,display_name,app_username,is_public,primary_nft_name) values(?,?,'ACTIVE',?,?,?,1,?)").bind(id,kind,wallet,handle,handle,id===28?'Stupid MF #0':'').run()
DB.prepare("insert into employee_sessions(id,employee_id,wallet_address,token_hash,expires_at) values(?,?,?,?,'2099-01-01')").bind(id,id,wallet,createHash('sha256').update('fixture'+id).digest('hex')).run()}
const key='local-network-qa'
DB.prepare("INSERT INTO mf_logins VALUES('email',?,'member:25'),('email','qafree','member:26'),('google','verified-google','member:29')").bind(key).run()
async function call(id,path,b){
const r=await worker.fetch(new Request('https://example.test'+path,{method:b?'POST':'GET',headers:{'CF-Connecting-IP':'192.0.2.'+id,'Content-Type':'application/json',Origin:'https://maxifriends.com',...(id?{Authorization:'Bearer fixture'+id}:{})},body:b?JSON.stringify(b):undefined}),env,{waitUntil(){}})
const j=await r.json()
assert.ok(r.status<500,path+' '+j.error)
return {...j,code:r.status}}
const count=(sql,...args)=>DB.db.prepare('SELECT COUNT(*) n FROM '+sql).get(...args).n
const status=async(id,path,body,code)=>{
 const r=await call(id,path,body)
 assert.equal(r.code,code,path+' '+(r.error||''))
 return r
}
const log=msg=>t.diagnostic(msg)
const get=(id,path)=>status(id,path,undefined,200)
const free=26,pro=25,g=29
try{
DB.db.exec("ALTER TABLE employees ADD COLUMN updated_at TEXT;ALTER TABLE employees ADD COLUMN primary_nft_mint TEXT;ALTER TABLE employees ADD COLUMN x_username TEXT;CREATE TABLE activity_feed(employee_id,type,text,created_at);")
for(const k of ['bio','department','position','primary_intent'])DB.db.exec('ALTER TABLE employees ADD COLUMN '+k+' TEXT')
const alerts='/notifications',read=alerts+'/read',prefs=alerts+'/preferences',profile='/access/profile',people='/discovery?q='
await status(0,alerts,undefined,401)
const defaults=(await get(pro,alerts)).preferences
function seed(){
 DB.db.exec("DELETE FROM maxi_notifications")
 const add=DB.db.prepare('INSERT INTO maxi_notifications(id,employee_id,notification_type,title,body,target_type,target_id,read_at) VALUES(?,?,?,?,?,?,?,?)')
 for(let i=1;i<=105;i++)add.run(i,25,i===105?'message':'mention',i===105?'New message':'Mention '+i,'Hello member',i===105?'message':'profile',26,i>5&&i<105?'2026-01-01':null)
 add.run(106,26,'message','Other inbox','Hidden','message',25,null)
}
seed()
const remaining=()=>count('maxi_notifications WHERE employee_id=25 AND read_at IS NULL')
await status(pro,read,{id:106},200)
assert.equal(count('maxi_notifications WHERE employee_id=26 AND read_at IS NULL'),1)
const res=await call(pro,read,{id:'bad'})
await status(pro,prefs,{messages:false},200)
await status(free,profile,{name:'Sky Builder',public:true},200)
await status(free,'/profile/discovery',{username:'sky_test',headline:'Artist',skills:['Animation']},200)
const search=async q=>(await get(pro,people+encodeURIComponent(q))).items
assert.equal(res.code,400)
assert.equal(remaining(),6)
assert.deepEqual((await get(pro,alerts)).preferences,{...defaults,messages:false})
for(const id of [0,-2,1.5,'',false,[],{},'1x'])await status(pro,read,{id},400)
assert.equal((await get(pro,alerts)).unreadCount,6)
await status(pro,read,{id:105},200)
await status(pro,read,{id:'105'},200)
assert.equal((await get(pro,alerts)).unreadCount,5)
assert.equal((await get(pro,alerts)).items.length,100)
assert.equal((await get(pro,alerts+"?unread=1")).items.length,5)
await status(pro,read,{},200)
assert.equal(remaining(),0)
assert.equal((await get(free,alerts)).unreadCount,1)
log('105 notifications, cross-account isolation, invalid IDs, repeat reads, older unread and mark all')
await status(pro,prefs,{quietHours:true,quietStart:'23:50',quietEnd:'06:05'},200)
await status(pro,prefs,{teamLevel:'muted'},200)
for(const b of [{quietEnd:'25:00'},{quietStart:'02:60'},{jobs:'false'},{teamLevel:'nope'}])await status(pro,prefs,b,400)
assert.deepEqual((await get(pro,alerts)).preferences,{...defaults,messages:false,quietHours:true,quietStart:'23:50',quietEnd:'06:05',teamLevel:'muted'})
assert.deepEqual((await get(free,alerts)).preferences,defaults)
await status(pro,alerts+'/device',{pushToken:'invalid'},400)
await status(pro,alerts+'/device',{pushToken:'ExpoPushToken[TESTONLY]',platform:'ios'},200)
await status(free,alerts+'/device',{pushToken:'ExpoPushToken[TESTONLY]',platform:'android'},200)
assert.equal(count('maxi_push_devices WHERE employee_id=25'),0)
assert.equal(count('maxi_push_devices WHERE employee_id=26'),1)
log('Partial preferences, invalid times, quiet hours, muted teams and synthetic device reassignment')
await status(pro,prefs,defaults,200)
await status(free,profile,{name:'   ',public:false},400)
await status(free,profile,{name:'Sky Builder'},200)
assert.equal((await get(free,'/access/hub')).me.visible,1)
await status(g,'/profile/discovery',{username:'sky_test'},409)
for(const q of ['@SKY_TEST','Sky Builder','Animation','artist'])assert.equal((await search(q))[0].employeeId,free)
for(const q of ['%','s_y_test','qatestpro'])assert.equal((await search(q)).length,0)
for(const pair of ['26,25','25,26']){
 DB.db.exec("INSERT INTO world_social VALUES("+pair+",'block')")
 assert.equal((await search('sky_test')).length,0)
 DB.db.exec('DELETE FROM world_social')
}
await status(free,profile,{name:'Sky Builder',public:false},200)
for(const id of [0,25,29])assert.equal((await get(id,people+'sky_test')).items.length,0)
await status(free,profile,{name:'Sky Builder',public:true},200)
log('Name, visibility, duplicate username, handle, skill, headline, literal punctuation, private and blocked results')

await status(g,'/access/signout',{},200)
await status(g,alerts,undefined,401)
await get(free,alerts)
log('Sign-out revokes only the current session')
}finally{DB.db.close();log('Disposed in-memory accounts and sessions')}
})
