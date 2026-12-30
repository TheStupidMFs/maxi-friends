import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,ensureJobsTables} from './shift-fixture.js'
import {district} from '../backend/district.js'

test('My matches excludes applied and expired roles, enforces access and blocks, and includes only public job details',async t=>{
 const {DB}=fixture(),db=DB.db
 t.after(()=>db.close())
 db.exec(`ALTER TABLE employees ADD COLUMN bio TEXT;
  ALTER TABLE employees ADD COLUMN primary_nft_image TEXT;
  ALTER TABLE maxi_discovery_profiles ADD COLUMN availability TEXT DEFAULT 'open';
  CREATE TABLE maxi_job_applications(id INTEGER PRIMARY KEY,employee_id INTEGER,job_id INTEGER,status TEXT,note TEXT);`)
 ensureJobsTables(DB)
 const end=Date.now()+86400000
 db.prepare("UPDATE maxi_jobs SET compensation_type='USDC',compensation_amount='40',closes_at=? WHERE id=5").run(end)
 db.exec(`INSERT INTO maxi_jobs(id,title,employee_id,status,closes_at) VALUES(10,'Design help',2,'open',1);
  INSERT INTO maxi_job_applications VALUES(1,3,5,'interested','private note');`)
 const identity=await district({method:'GET',headers:new Headers({Authorization:'Bearer test'})},new URL('https://example.org/district/me?view=matches'),{DB},{},{
  requireSession:()=>({employee_id:1}),json:(body,status,headers)=>({body,headers})
 })
 assert.deepEqual(identity.body,{success:true,id:1})
 assert.equal(identity.headers['Cache-Control'],'private, no-store')
 const options={intent:'work',skill:'design',digest:true}
 let access=true
 async function request(body=options){
  return district({method:'POST',headers:new Headers()},new URL('https://example.org/district/scan'),{DB},{},{
   requireSession:()=>({employee_id:1,wallet_address:'wallet-one'}),readJson:()=>body,
   securityRateLimit(){},ensureDiscoveryTables(){},ensureJobsTables,
   json:(data,status,headers)=>({data,status,headers}),isPlatformOwner:()=>access,ownedNfts:()=>[]
  })
 }
 const {data,headers}=await request()
 assert.equal(headers['Cache-Control'],'private, no-store')
 assert.deepEqual(data.jobs.map(j=>[j.id,j.pay,j.amount,j.deadline]),[[5,'USDC','40',end]])
 assert.doesNotMatch(JSON.stringify(data),/private note|wallet|interested/)
 db.exec("INSERT INTO maxi_job_applications VALUES(2,1,5,'interested','personal application')")
 assert.equal((await request()).data.jobs.length,0)
 assert.equal((await request({...options,digest:false})).data.jobs.length,1)
 db.exec("DELETE FROM maxi_job_applications WHERE employee_id=1;INSERT INTO world_social VALUES(2,1,'block')")
 assert.equal((await request()).data.jobs.length,0)
 access=false
 await assert.rejects(request(),{status:403})
})

test('Digest preview requires explicit saving, isolates accounts, and highlights only unreviewed matches',async t=>{
 const storage=new Map(),calls=[],fields={intent:{},topic:{},skill:{}},run={},status={}
 const save={},review={},edit={},clear={},panel={querySelector:s=>s==='#match-clear'?clear:edit}
 const output={isConnected:true,replaceChildren(){this.innerHTML=''},querySelector(s){return s==='#match-save'?save:this.innerHTML.includes('match-read')?review:null}}
 const form={elements:fields,querySelector:s=>s==='#radar-run'?run:{},querySelectorAll:()=>[run],setAttribute(){},removeAttribute(){}}
 const root={querySelector:s=>({'#creator-radar':form,'#match-panel':panel,'#match-status':status,'#radar-output':output})[s]}
 const jobs=[{id:2,title:'Video edit',project:'<invalid>',kind:'Job',matches:['video'],terms:'<script>'}]
 const creators=[{id:2,name:'Creator',matches:['video']}]
 let session='token-1',loggedIn=false
 globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
 globalThis.window={MF:{token:()=>session,esc:x=>String(x).replaceAll('<','&lt;'),login:()=>{loggedIn=true},
  api:async(path,body)=>{
   calls.push({path,body})
   return {creators,jobs,checked:{profiles:1,roles:jobs.length}}
  }}}
 t.after(()=>{delete globalThis.window;delete globalThis.localStorage})
 const {creatorRadar,previewMatches}=await import('../district/radar.js')
 const open=owner=>creatorRadar({digest:true,root,account:session,owner,face:()=>'',pitch:()=>''})
 const submit=()=>form.onsubmit({preventDefault(){},stopPropagation(){}})
 open(1)
 assert.equal(calls.length,0)
 fields.skill.value='Video'
 await submit()
 assert.equal(storage.size,0)
 assert.equal(calls[0].body.digest,true)
 assert.match(output.innerHTML,/Save my digest/)
 assert.doesNotMatch(output.innerHTML,/<script>|<invalid>/)
 save.onclick()
 assert.equal(storage.size,1)
 assert.match(output.innerHTML,/2 new/)
 review.onclick()
 assert.match(output.innerHTML,/0 new/)
 assert.doesNotMatch(JSON.stringify([...storage]),/token-1|Video edit|Creator|script/)
 jobs.push({...jobs[0],id:3,title:'Film editor'})
 await open(1)
 assert.match(output.innerHTML,/1 new/)
 let preview
 await previewMatches(1,session,x=>{preview=x})
 assert.equal(preview.label,'My matches · 1 new')
 assert.equal(preview.text,'Film editor')
 assert.deepEqual(calls[2],{path:'/district/scan',body:{intent:'work',topic:'',skill:'Video',digest:true}})
 await previewMatches(1,session,()=>{})
 assert.equal(calls.length,3)
 session='token-2'
 open(2)
 assert.equal(fields.skill.value,'')
 assert.equal(calls.length,3)
 session='token-1'
 await open(1)
 clear.onclick()
 assert.equal(storage.size,0)
 assert.equal(fields.skill.value,'')
 session=null
 open(null)
 await submit()
 assert.equal(loggedIn,true)
 assert.equal(calls.length,4)
})
