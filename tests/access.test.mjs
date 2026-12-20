import {mockMail} from './mock-mail.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {memory} from './memory-db.js'
import {access} from '../backend/access.js'
function fixture(config={}){
 const DB=memory()
 DB.db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,employee_number,wallet_address UNIQUE,primary_nft_mint,primary_nft_name,primary_nft_image,display_name,department,position,bio,x_username,telegram_username,favorite_aisle,status,is_public,account_type,primary_intent,created_at,updated_at);
 CREATE TABLE employee_stats(employee_id INTEGER PRIMARY KEY);
 CREATE TABLE builder_reward_progress(employee_id INTEGER PRIMARY KEY);
 CREATE TABLE employee_sessions(id INTEGER PRIMARY KEY,employee_id);
 INSERT INTO employee_sessions VALUES(1,1),(2,1);
 INSERT INTO employees(id,display_name) VALUES(1,'Founder'),(2,'Other'),(3,'New');`)
 function call(path,id=1,body){
  return access({method:body?'POST':'GET'},new URL('https://test/access/'+path),{DB,...config},{},{
   securityRateLimit(){},requireSession:()=>({employee_id:id,id:1,wallet_address:'wallet'}),
   requireModerator(){if(id!==1)throw Error('denied');return {employee_id:id}},
   readJson:()=>body,ensureMarketplaceAccounts(){},issueEmployeeSession:(_,id)=>({token:'t'+id}),
   createEmployeeNumber:()=>12345,sha256:s=>createHash('sha256').update(s).digest('hex'),
   portalRole:()=>id===1?'manager':'employee',json:x=>x
  })
 }
 return {DB,db:DB.db,call}
}
test('invites are optional, once only and expire for established members',async()=>{
 const {call,db}=fixture()
 const {me:{code}}=await call('hub')
 await assert.rejects(call('hub',1,{code}),{status:400})
 await call('hub',2,{code})
 await call('hub',2,{code})
 assert.equal((await call('hub')).count,1)
 const other=await call('hub',3)
 await assert.rejects(call('hub',2,{code:other.me.code}),{status:409})
 db.exec('UPDATE mf_invites SET created=0 WHERE owner=3')
 await assert.rejects(call('hub',3,{code}),{status:409})
 await call('profile',2,{name:'  Cat  ',public:false})
 assert.equal((await call('hub',2)).me.name,'Cat')
 assert.equal((await call('hub',2)).me.visible,0)
 await call('signout',1,{})
 assert.deepEqual(db.prepare('SELECT id FROM employee_sessions').all().map(r=>r.id),[2])
})
test('only moderators manage reports and each action is recorded',async()=>{
 const {call,db}=fixture()
 await assert.rejects(call('cases',2),/denied/)
 db.exec("INSERT INTO world_reports VALUES(3,2,'spam','abcdef',1)")
 const act={report:1,decision:'timeout',reason:'spam'}
 await assert.rejects(call('cases',2,act),/denied/)
 assert.ok((await call('cases',1,act)).items[0].until>Date.now())
 const res=await call('cases',1,{...act,decision:'restore'})
 assert.equal(res.items[0].until,0)
 assert.equal(res.audit.length,2)
})
test('unconfigured methods stay unavailable',async()=>{
 const {call}=fixture()
 assert.deepEqual(await call('methods'),{success:true,email:false,client:''})
 await assert.rejects(call('code',1,{}),{status:503})
})
test('email code limits, replay, private account and returning sign-in',async t=>{
 let code
 t.mock.method(globalThis,'fetch',async(u,o)=>{code=JSON.parse(o.body).text.match(/\d{8}/)[0];return Response.json({})})
 const {call,db}=fixture({RESEND_API_KEY:'mock',LOGIN_FROM:'sender@example.com'})
 const email='person@example.com'
 const request=()=>call('code',1,{email})
 const verify=(ticket,c=code)=>call('verify',1,{email,ticket,code:c})
 const first=await request()
 await assert.rejects(request(),{status:429})
 for(let i=0;i<5;i++)await assert.rejects(verify(first.ticket,'00000000'),{status:400})
 await assert.rejects(verify(first.ticket),{status:400})
 db.exec('UPDATE mf_challenges SET expires=0')
 const second=await request()
 const result=await verify(second.ticket)
 await assert.rejects(verify(second.ticket),{status:400})
 assert.equal((await verify((await request()).ticket)).token,result.token)
 const users=db.prepare("SELECT * FROM employees WHERE account_type='builder'").all()
 assert.equal(users.length,1)
 assert.equal(users[0].is_public,0)
 assert.match(users[0].wallet_address,/^member:/)
})
test('Google requires verified signature, audience and single-use nonce',async t=>{
 const client='test.apps.googleusercontent.com'
 const {call,db,DB}=fixture({GOOGLE_CLIENT_ID:client})
 const alg='RSASSA-PKCS1-v1_5'
 const keys=await crypto.subtle.generateKey({name:alg,hash:'SHA-256',modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify'])
 const key=await crypto.subtle.exportKey('jwk',keys.publicKey)
 t.mock.method(globalThis,'fetch',async()=>Response.json({keys:[{...key,kid:'a'}]}))
 const pack=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
 const attempt=async(aud,invalid=false,verified=true)=>{
  const {ticket}=await call('nonce',1,{})
  const now=Date.now()/1000
  const data=pack({kid:'a',alg:'RS256'})+'.'+pack({iss:'accounts.google.com',aud,iat:now,exp:now+60,sub:'user',nonce:ticket,email_verified:verified})
  const signature=await crypto.subtle.sign(alg,keys.privateKey,Buffer.from(data))
  return ()=>call('google',1,{ticket,credential:data+'.'+(invalid?'AAAA':Buffer.from(signature).toString('base64url'))})
 }
 await assert.rejects((await attempt('wrong'))(),{status:403})
 await assert.rejects((await attempt(client,true))(),{status:403})
 await assert.rejects((await attempt(client,false,false))(),{status:403})
 assert.equal(db.prepare("SELECT COUNT(*) n FROM mf_logins WHERE kind='google'").get().n,0)
 const run=await attempt(client)
 assert.ok((await run()).token)
 const {emailWriter}=await import('../backend/floor-policy.js')
 const row=db.prepare("SELECT id employee_id,wallet_address,account_type FROM employees WHERE wallet_address LIKE 'member:%'").get()
 assert.ok(row)
 assert.ok(await emailWriter({DB,FLOOR_EMAIL_RELEASE:'open'},row))
 await assert.rejects(run(),{status:400})
})
test('failed delivery allows retry, a resend cancels the old ticket and expired codes fail',async t=>{
 let attempts=0,code
 t.mock.method(globalThis,'fetch',async(_,options)=>{
  const mail=JSON.parse(options.body)
  assert.deepEqual(mail.to,['member@example.org'])
  code=mail.text.match(/\d{8}/)[0]
  assert.ok(mail.html.includes(code))
  return Response.json({},{status:++attempts===1?503:200})
 })
 const {call,db}=fixture({RESEND_API_KEY:'mock',LOGIN_FROM:'login@example.org'})
 const email='Member@example.org'
 const send=()=>call('code',1,{email})
 await assert.rejects(send(),{status:503})
 const first={...await send(),code,email}
 db.exec('UPDATE mf_challenges SET expires=expires-61000')
 const second={...await send(),code,email}
 await assert.rejects(call('verify',1,first),{status:400})
 db.exec('UPDATE mf_challenges SET expires=0')
 await assert.rejects(call('verify',1,second),{status:400})
 assert.equal(db.prepare('SELECT count(*) n FROM mf_logins').get().n,0)
})

test('only the first verified email sign-in sends a welcome',async t=>{
 const {sent,env}=mockMail(t)
 const {call,db}=fixture(env)
 t.after(()=>db.close())
 const email='new@example.com'
 for(let i=0;i<2;i++){
   const {ticket}=await call('code',1,{email})
   assert.equal(sent.at(-1).from,env.LOGIN_FROM)
   const code=sent.at(-1).text.match(/\d{8}/)[0]
   await call('verify',1,{ticket,email,code})
 }
 assert.equal(sent.length,3)
 assert.deepEqual(sent[1].to,[email])
 assert.equal(sent[1].subject,'Welcome to Maxi Friends')
})

test('Production advertises the configured Google web client alongside email',async()=>{
 const {readFile}=await import('node:fs/promises')
 const {vars}=JSON.parse(await readFile(new URL('../backend/wrangler.jsonc',import.meta.url),'utf8'))
 assert.match(vars.GOOGLE_CLIENT_ID,/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/)
 const {call}=fixture({...vars,RESEND_API_KEY:'mock',LOGIN_FROM:'sender@example.org'})
 assert.deepEqual(await call('methods'),{success:true,email:true,client:vars.GOOGLE_CLIENT_ID})
})
