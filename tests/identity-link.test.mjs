import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {memory} from './memory-db.js'
import {access,prepare} from '../backend/access.js'
import {preview,tester} from '../backend/monthly-preview.js'
const email='punch@example.com',origin='https://maxifriends.com'
const sha256=s=>s==='email:'+email?tester:createHash('sha256').update(s).digest('hex')
const alg='RSASSA-PKCS1-v1_5'
const keys=await crypto.subtle.generateKey({name:alg,hash:'SHA-256',modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify'])
const key=await crypto.subtle.exportKey('jwk',keys.publicKey)
const aud='test.apps.googleusercontent.com'
async function credential(nonce,sub='solo'){
 const now=Date.now()/1000,pack=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
 const data=pack({kid:'a',alg:'RS256'})+'.'+pack({iss:'accounts.google.com',aud,iat:now,exp:now+60,sub,nonce,email_verified:true})
 return data+'.'+Buffer.from(await crypto.subtle.sign(alg,keys.privateKey,Buffer.from(data))).toString('base64url')
}
async function fixture(t){
 const DB=memory(),db=DB.db
 const env={DB,LINK_PREVIEW:'private',PLUS_CHECKOUT:'closed',RESEND_API_KEY:'fake',LOGIN_FROM:'support@example.com',GOOGLE_CLIENT_ID:aud}
 await prepare(DB)
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,employee_number,wallet_address UNIQUE,primary_nft_mint,primary_nft_name,primary_nft_image,display_name,department,position,bio,x_username,telegram_username,favorite_aisle,status,is_public,account_type,primary_intent,created_at,updated_at,app_username);
 CREATE TABLE employee_stats(employee_id INTEGER PRIMARY KEY,bucks);
 CREATE TABLE builder_reward_progress(employee_id INTEGER PRIMARY KEY);
 CREATE TABLE employee_sessions(token_hash PRIMARY KEY,employee_id,wallet_address,expires_at);
 INSERT INTO employees(id,wallet_address,app_username,status,account_type) VALUES(25,'member:p','punch','ACTIVE','builder'),(27,'member:s','solo','ACTIVE','builder');
 INSERT INTO employee_stats VALUES(25,50),(27,0);`)
 db.prepare('INSERT INTO mf_logins VALUES(?,?,?),(?,?,?)').run('email',tester,'member:p','google',sha256('google:solo'),'member:s')
 let code
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
  if(url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[{...key,kid:'a'}]})
  assert.equal(url,'https://api.resend.com/emails')
  code=JSON.parse(opt.body).text.match(/[0-9]{8}/)[0]
  return Response.json({})
 })
 function issue(_,id,account){
  const token=crypto.randomUUID()
  db.prepare('INSERT INTO employee_sessions VALUES(?,?,?,?)').run(sha256(token),id,account,'2099-01-01')
  return {token,id,account}
 }
 const p=issue(env,25,'member:p'),s=issue(env,27,'member:s')
 const hooks=(body,user)=>({
  requireSession(){
   const row=db.prepare('SELECT * FROM employee_sessions WHERE token_hash=?').get(sha256(user.token))
   if(!row)throw Error('signed out')
   return {...row,account_type:'builder'}
  },readJson:()=>body,securityRateLimit(){},ensureMarketplaceAccounts(){},createEmployeeNumber:()=>1,
  issueEmployeeSession:issue,json:x=>x,sha256
 })
 function call(body,user=p,path='link',site=origin){
  const url=new URL('https://test/access/'+path)
  return access(new Request(url,{headers:{Origin:site},method:body?'POST':'GET'}),url,env,{},hooks(body,user))
 }
 async function login(method){
  if(method==='google'){
   const {ticket}=await call({},p,'nonce')
   return call({ticket,credential:await credential(ticket)},p,'google')
  }
  const {ticket}=await call({email},p,'code')
  return call({ticket,email,code},p,'verify')
 }
 async function begin(user=p){
  const {revision,main}=await call(undefined,user)
  const args={target:main?0:25,revision}
  const {ticket}=await call({...args,step:'begin'},user)
  return {...args,ticket}
 }
 async function proof(user=p){
  const args=await begin(user)
  await call({...args,step:'send',email,credential:await credential(args.ticket)},user)
  return {...args,step:'confirm',code,confirm:true}
 }
 return {db,env,p,s,call,issue,begin,proof,login,hooks}
}
test('only the pilot pair can begin and only Punch can be selected',async t=>{
 const {call,issue,env,p}=await fixture(t)
 await assert.rejects(call(undefined,issue(env,30,'member:x')),{status:403})
 await assert.rejects(call({step:'begin',revision:0,target:27}),{status:409})
 await assert.rejects(call({step:'begin',revision:0,target:25},p,'link','https://other.example'),{status:403})
 env.PLUS_CHECKOUT='open'
 await assert.rejects(call(),{status:403})
 env.PLUS_CHECKOUT='closed';env.LINK_PREVIEW='off'
 await assert.rejects(call(),{status:403})
})
test('requires both exact identities, signed nonce, initiating session and fresh ticket',async t=>{
 const {call,s,begin,db}=await fixture(t)
 const a=await begin(),args={...a,step:'send',email,credential:await credential(a.ticket)}
 await assert.rejects(call({...args,email:'wrong@example.com'}),{status:400})
 for(const bad of ['invalid',await credential(a.ticket,'other'),await credential('other')])
  await assert.rejects(call({...args,credential:bad}),{status:403})
 await assert.rejects(call(args,s),{status:409})
 db.exec('UPDATE mf_pair_proof SET expires=0')
 await assert.rejects(call(args),{status:409})
 assert.equal((await call()).main,0)
})
test('confirmation is explicit, attempt limited and session bound',async t=>{
 const {call,proof,s}=await fixture(t)
 const a=await proof()
 await assert.rejects(call(a,s),{status:409})
 await assert.rejects(call({...a,confirm:false}),{status:409})
 for(let i=0;i<5;i++)await assert.rejects(call({...a,code:'00000000'}),{status:400})
 await assert.rejects(call(a),{status:409})
 assert.equal((await call()).main,0)
})
test('Google and email open Punch, sessions rotate, checkout pauses and unlink restores both identities',async t=>{
 const {call,db,proof,s,login,hooks,env}=await fixture(t)
 const before=()=>JSON.stringify(['mf_logins','employee_stats','employees'].map(table=>db.prepare('SELECT * FROM '+table).all()))
 const saved=before()
 assert.equal((await login('google')).id,27)
 const confirm=await proof(s)
 assert.equal((await call(confirm,s)).changed,true)
 assert.equal(db.prepare('SELECT count(*) n FROM employee_sessions').get().n,0)
 await assert.rejects(call(),/signed out/)
 const g=await login('google'),m=await login('email')
 assert.equal(g.id,25);assert.equal(m.id,25);assert.equal(g.account,m.account)
 assert.equal((await call(undefined,g)).main,25)
 await assert.rejects(call(confirm,g),{status:409})
 for(const action of ['start','annual-start','wallet-start','decline-start']){
  await assert.rejects(preview(new Request(origin,{headers:{Origin:origin}}),env,{},hooks({action,agree:true},g)),/paused/)
 }
 assert.equal((await preview(new Request(origin,{headers:{Origin:origin}}),env,{},hooks({action:'status'},g))).status,'linked')
 await call(await proof(g),g)
 await assert.rejects(call(undefined,m),/signed out/)
 assert.equal((await login('google')).id,27)
 assert.equal((await login('email')).id,25)
 assert.equal(before(),saved)
})
test('competing proofs cannot reverse a confirmed change or revoke a fresh session',async t=>{
 const {call,proof,s,login,db}=await fixture(t)
 const first=await proof(),second=await proof(s)
 await call(first)
 const fresh=await login('google')
 await assert.rejects(call(second,fresh),{status:409})
 assert.equal((await call(undefined,fresh)).main,25)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM mf_pair_proof').get().n,0)
})
test('a session revoked during confirmation cannot update routing or clear other sessions',async t=>{
 const {call,proof,s,db,hooks,env,p}=await fixture(t)
 const a=await proof()
 const h=hooks(a,p),session=h.requireSession()
 db.prepare('DELETE FROM employee_sessions WHERE token_hash=?').run(session.token_hash)
 h.requireSession=()=>session
 const url=new URL('https://test/access/link')
 await assert.rejects(access(new Request(url,{method:'POST',headers:{Origin:origin}}),url,env,{},h),{status:409})
 assert.equal((await call(undefined,s)).main,0)
})
test('live subscriptions use the linked primary and preserve verified unlink without new enrollment',async t=>{
 const {shift}=await import('../backend/shift.js')
 const {billing,salesOpen}=await import('../backend/plus.js')
 const {call,proof,login,env,hooks,db}=await fixture(t)
 await call(await proof())
 const g=await login('google')
 Object.assign(env,{PLUS_CHECKOUT:'open',PLUS_TAX:'off',PLUS_LIVE_KEY:'rk_live_fixture',PLUS_WEBHOOK_SECRET:'whsec_fixture'})
 assert.equal(salesOpen(env),true)
 const member=user=>shift({method:'GET'},new URL(origin+'/shift/member'),env,{},{
  ...hooks(null,user),pacificDate:()=> '2026-12-20',ownedNfts:()=>[]
 })
 const linked=await member(g)
 assert.equal(linked.linkActive,true)
 assert.equal(linked.monthlyPreview,undefined)
 assert.equal(linked.plus.open,true)
 const url=new URL(origin+'/plus/checkout')
 await assert.rejects(billing(new Request(url,{method:'POST',headers:{Origin:origin}}),url,env,{},hooks({},g)),{status:400})
 assert.equal(db.prepare('SELECT COUNT(*) n FROM maxi_plus_accounts').get().n,0)
 await call(await proof(g),g)
 const separate=await login('google')
 assert.equal(separate.id,27)
 assert.equal((await member(separate)).linkActive,undefined)
 await assert.rejects(call({step:'begin',target:25,revision:2},separate),{status:403})
})

test('Google and email share a single checkout and trial on Punch without moving Bucks',async t=>{
 const {billing}=await import('../backend/plus.js')
 const {shift}=await import('../backend/shift.js')
 const {call,proof,login,env,hooks,db,issue}=await fixture(t)
 await call(await proof())
 const google=await login('google'),mail=await login('email')
 assert.equal(google.id,25)
 assert.equal(mail.id,25)
 Object.assign(env,{PLUS_CHECKOUT:'open',PLUS_TAX:'automatic',PLUS_LIVE_KEY:'rk_live_fixture',PLUS_WEBHOOK_SECRET:'whsec_fixture'})
 const member=user=>shift({method:'GET'},new URL(origin+'/shift/member'),env,{},{
  ...hooks(null,user),pacificDate:()=> '2026-12-21',ownedNfts:()=>[]
 })
 await member(mail)
 db.exec("INSERT INTO shift_ledger(owner,entry,amount,created) VALUES(25,'balance',75,1)")
 const url=new URL(origin+'/plus/checkout')
 const start=(user,plan='month')=>billing(new Request(url,{method:'POST',headers:{Origin:origin}}),url,env,{},{
  ...hooks({plan,renewal:'2026-12-18',trialDays:7},user),ownedNfts:()=>[]
 })
 const shadow=issue(env,27,'member:s')
 await assert.rejects(start(shadow),{status:409})
 db.exec("INSERT INTO maxi_plus_accounts(owner,customer) VALUES(27,'cus_Existing')")
 await assert.rejects(start(mail),{status:409})
 db.exec('DELETE FROM maxi_plus_accounts WHERE owner=27')
 const checkoutKeys=new Set(),customers=new Set(),customer='cus_Shared'
 let history=[]
 t.mock.method(globalThis,'fetch',async(href,init)=>{
  const u=new URL(href),ok=data=>Response.json({livemode:true,...data})
  if(u.pathname==='/v1/customers'){
   customers.add(init.headers['Idempotency-Key'])
   return ok({id:customer})
  }
  if(u.pathname==='/v1/subscriptions'){
   assert.equal(u.searchParams.get('customer'),customer)
   return ok({data:history,has_more:false})
  }
  assert.equal(u.pathname,'/v1/checkout/sessions')
  assert.equal(init.body.get('customer'),customer)
  assert.equal(init.body.get('automatic_tax[enabled]'),'true')
  checkoutKeys.add(init.headers['Idempotency-Key'])
  return ok({customer,mode:'subscription',status:'open',url:'https://checkout.stripe.com/shared'})
 })
 await Promise.all([start(google),start(mail)])
 assert.equal(customers.size,1)
 assert.equal(checkoutKeys.size,1)
 assert.ok([...checkoutKeys][0])
 assert.deepEqual(db.prepare('SELECT owner FROM maxi_plus_accounts').all().map(r=>r.owner),[25])
 await assert.rejects(start(mail,'year'),{status:409})
 const until=Math.floor(Date.now()/1000)+86400
 history=[{customer,livemode:true,status:'trialing',trial_end:until,metadata:{project:'maxi_plus'},
  items:{data:[{quantity:1,current_period_end:until,price:{id:'price_1UnAKwDqO8aTQfC5BXIVvViq',product:'prod_VokDahnaWMv51m',
   currency:'usd',livemode:true,unit_amount:499,recurring:{interval:'month',interval_count:1}}}]}}]
 for(const user of [mail,google]){
  await assert.rejects(start(user),{status:409})
  const {plus}=await member(user)
  assert.equal(plus.manage,true)
  assert.equal(plus.active,true)
 }
 assert.equal(db.prepare('SELECT SUM(amount) AS balance FROM shift_ledger WHERE owner=25').get().balance,75)
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM shift_ledger WHERE owner=27').get().n,0)
})
