import {test} from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {handleCreatorStreamRoute,ensureTables} from '../backend/stream-backend.js'
import {auditInputs} from '../backend/broadcast.js'
const base='/stream/creator/channel',apply='/stream/creator/application',admin='/admin/stream/applications'
async function setup(t){
 const DB=memory(),db=DB.db
 t.after(()=>db.close())
 await ensureTables(DB)
 db.exec(`CREATE TABLE employees(id INTEGER PRIMARY KEY,display_name,app_username,status,is_public,primary_nft_mint,primary_nft_image,wallet_address,account_type);
 CREATE TABLE employee_sessions(employee_id,wallet_address,expires_at);
 CREATE TABLE maxi_profile_avatars(employee_id);
 CREATE TABLE maxi_notifications(employee_id,notification_type,title,body,target_type);
 INSERT INTO employees VALUES(2,'Creator','creator','ACTIVE',1,'mint','','wallet','nft_holder');
 INSERT INTO employee_sessions VALUES(2,'wallet',datetime('now','+1 hour'));
 INSERT INTO creator_stream_channels(employee_id,live_input_uid) VALUES(2,'abc');
 INSERT INTO creator_stream_access(employee_id,status,approved_by) VALUES(2,'approved',2)`)
 const env={DB,HELIUS_API_KEY:'fake',CLOUDFLARE_ACCOUNT_ID:'test',CLOUDFLARE_STREAM_API_TOKEN:'test'}
 const s={employee_id:2,wallet_address:'wallet',account_type:'builder'}
 const h={requireSession:()=>s,requireManager:()=>({employee_id:1}),ownedNfts:async()=>[],securityRateLimit(){},ensureNotificationTables(){},
   httpError:(status,message)=>Object.assign(Error(message),{status}),readJson:r=>r.json(),json:d=>d}
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls.push([url,options])
   return Response.json({success:true,result:{uid:'abc',enabled:false,rtmps:{streamKey:'mock'}}})
 })
 const call=(path,body,method=body?'POST':'GET')=>{
   const url=new URL('https://test'+path)
   return handleCreatorStreamRoute(new Request(url,{method,body:JSON.stringify(body)}),url,env,{},h)
 }
 return {env,s,h,calls,call}
}
test('old approvals and a stale primary mint cannot expose keys or enable streaming',async t=>{
 const {s,h,call,calls}=await setup(t)
 for(const path of ['/credentials','/rotate','/provision']){
   await assert.rejects(call(base+path,path==='/credentials'?undefined:{}),{status:403})
 }
 await assert.rejects(call(base,{},'PATCH'),{status:403})
 await assert.rejects(call('/admin/stream/creators/approval',{}),{status:410})
 s.account_type='nft_holder'
 h.ownedNfts=async()=>[{mint:'other'}]
 await assert.rejects(call(base+'/credentials'),{status:403})
 assert.equal(calls.length,0)
 h.ownedNfts=async()=>[{mint:'mint'}]
 assert.equal((await call(base+'/credentials')).credentials.streamKey,'mock')
 h.ownedNfts=async()=>{throw Error()}
 await assert.rejects(call(base+'/credentials'),{status:503})
})
test('profile proof needs a separate manager decision and revocation disables the existing input',async t=>{
 const {call,calls}=await setup(t)
 const {code}=await call(apply,{action:'start'})
 const body={action:'submit',code,plan:'Weekly gaming streams',confirm:true,profile:'https://twitch.tv/creator'}
 await assert.rejects(call(apply,{...body,profile:'https://twitch.tv.fake.test/creator'}),{status:400})
 await call(apply,body)
 await assert.rejects(call(base+'/credentials'),{status:403})
 const approve={employeeId:2,code,status:'approved',checked:true}
 await assert.rejects(call(admin,{...approve,checked:false}),{status:400})
 await assert.rejects(call(admin,{...approve,code:'old'}),{status:409})
 await call(admin,approve)
 await assert.rejects(call(admin,approve),{status:409})
 assert.equal((await call(base+'/credentials')).credentials.streamKey,'mock')
 await call(admin,{...approve,status:'revoked',reason:'Closed by request'})
 assert.equal(JSON.parse(calls.at(-1)[1].body).enabled,false)
 await assert.rejects(call(base+'/credentials'),{status:403})
})
test('a retained key is suspended after the NFT session expires',async t=>{
 const {env}=await setup(t)
 const toggles=[]
 const cf=async(e,path,opts)=>{toggles.push(path);return JSON.parse(opts.body)}
 await auditInputs(env,0,async()=>[{mint:'mint'}],cf)
 assert.equal(toggles.length,0)
 await auditInputs(env,0,async()=>{throw Error("offline")},cf)
 assert.equal(toggles.length,0)
 env.DB.db.exec('DELETE FROM employee_sessions')
 await auditInputs(env,1,async()=>[{mint:'mint'}],cf)
 assert.deepEqual(toggles,['/stream/live_inputs/abc'])
})

test('restore only the designated existing IcyEuro input and honor revocation',async t=>{
 const {env,call,s}=await setup(t)
 const db=env.DB.db
 db.exec(`INSERT INTO employees VALUES(18,'IcyEuro','icyeuro','ACTIVE',1,NULL,'','member:18','builder');
 INSERT INTO creator_stream_channels(employee_id,live_input_uid,status) VALUES(18,'other','blocked');
 INSERT INTO creator_stream_access(employee_id,status,approved_by) VALUES(18,'approved',18)`)
 const toggles=[]
 const audit=()=>auditInputs(env,0,async()=>[{mint:'mint'}],async(e,path,options)=>{
   const data=JSON.parse(options.body)
   toggles.push([path,data.enabled])
   return data
 })
 await audit()
 assert.equal(toggles.length,0)
 const uid='86736d6ef9ba88d0abf44fe3fc0181d3'
 db.prepare('UPDATE creator_stream_channels SET live_input_uid=? WHERE employee_id=18').run(uid)
 await audit()
 await audit()
 assert.deepEqual(toggles,[['/stream/live_inputs/'+uid,true]])
 s.employee_id=18
 assert.equal((await call(base+'/credentials')).credentials.streamKey,'mock')
 const [item]=(await call(admin)).items
 assert.equal(item.employee,18)
 await call(admin,{employeeId:18,code:item.code,status:'revoked',reason:'Closed by request'})
 await audit()
 assert.equal(toggles.length,1)
 await assert.rejects(call(base+'/credentials'),{status:403})
})

test('only managers can grant access directly and a stale grant cannot reverse revocation',async t=>{
 const {env,h,call}=await setup(t)
 const grant={action:'grant',employeeId:2,status:'approved',review:null,version:null,confirm:true}
 const manager=h.requireManager
 h.requireManager=()=>{throw Object.assign(Error('denied'),{status:403})}
 await assert.rejects(call(admin+'?search=creator'),{status:403})
 await assert.rejects(call(admin,grant),{status:403})
 h.requireManager=manager
 assert.deepEqual((await call(admin+'?search=@Creator')).people.map(p=>p.employee),[2])
 await assert.rejects(call(admin,{...grant,employeeId:1}),{status:400})
 await assert.rejects(call(admin,{...grant,employeeId:99}),{status:409})
 await assert.rejects(call(admin,{...grant,confirm:false}),{status:400})
 await call(admin,grant)
 assert.equal((await call(base+'/credentials')).credentials.streamKey,'mock')
 const [row]=(await call(admin)).items
 await call(admin,{employeeId:2,code:row.code,status:'revoked',reason:'Manager decision'})
 await assert.rejects(call(admin,grant),{status:409})
 await assert.rejects(call(base+'/credentials'),{status:403})
 await call(admin,{...grant,review:'revoked',version:row.code})
 assert.equal(env.DB.db.prepare('SELECT reviewer FROM mf_broadcast_requests WHERE employee=2').get().reviewer,1)
})
