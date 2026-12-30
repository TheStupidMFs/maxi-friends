import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,ensureJobsTables} from './shift-fixture.js'
import {district} from '../backend/district.js'

const video={intent:'hire',topic:'SOL',skill:'Video'}
function setup(){
 const {DB}=fixture(),db=DB.db
 db.exec(`ALTER TABLE employees ADD COLUMN bio TEXT;
  ALTER TABLE employees ADD COLUMN primary_nft_image TEXT;
  ALTER TABLE maxi_discovery_profiles ADD COLUMN availability TEXT DEFAULT 'open';
  UPDATE employees SET bio='Solana NFT music' WHERE id=2;`)
 ensureJobsTables(DB)
 const env={DB},state={holder:true,owner:false},limits=[]
 function scan(body=video,id=1,method='POST'){
  return district({method,headers:new Headers()},new URL('https://example.org/district/scan'),env,{},{
   requireSession:()=>id?{employee_id:id,wallet_address:'wallet-one'}:null,readJson:()=>body,
   securityRateLimit:(_req,_env,...args)=>limits.push(args),ensureDiscoveryTables(){},ensureJobsTables,
   json:(data,status,headers)=>({data,status,headers}),isPlatformOwner:()=>state.owner,
   ownedNfts:()=>{if(state.outage)throw Error('offline');return state.holder?[{mint:'verified'}]:[]}
  })
 }
 return {scan,state,env,db,limits}
}

test('Creator Radar gates searches server-side and allows holders, owner and verified paid members',async()=>{
 const {scan,state,env,db,limits}=setup()
 await assert.rejects(scan(video,null),{status:401})
 await assert.rejects(scan(video,1,'GET'),{status:405})
 const {data,headers}=await scan()
 assert.equal(headers['Cache-Control'],'private, no-store')
 assert.deepEqual(limits,[['district-scan-1',6,60]])
 assert.deepEqual(data.creators.map(c=>c.id),[2])
 assert.deepEqual(data.creators[0].matches,['video','solana'])
 assert.doesNotMatch(JSON.stringify(data),/wallet|Secret/)
 state.holder=false
 await assert.rejects(scan({...video,owner:true,holder:true,active:true}),{status:403})
 state.outage=true
 await assert.rejects(scan(),{status:409})
 state.owner=true
 assert.equal((await scan()).status,200)
 state.owner=false
 env.PLUS_CHECKOUT='open'
 await assert.rejects(scan(),{status:409})
 db.prepare('INSERT INTO maxi_plus_accounts(owner,customer,snapshot,refreshed) VALUES(1,?,?,unixepoch())')
  .run('demo',JSON.stringify({active:true,until:Date.now()/1000+200}))
 assert.equal((await scan()).status,200)
})
test('Creator Radar respects availability, private drafts, inactive accounts and both block directions',async()=>{
 const {scan,db}=setup()
 await scan()
 db.exec(`INSERT INTO shift_profile VALUES(2,'{"specialty":"Sculpture","open":"Photography"}',0);
  INSERT INTO mf_available VALUES(2,'Expired',1);`)
 const guest=()=>scan({intent:'guest',topic:'Sculpture'})
 assert.equal((await guest()).data.creators.length,0)
 assert.equal((await scan()).data.creators[0].mode,null)
 db.exec('UPDATE shift_profile SET published=1')
 assert.equal((await guest()).data.creators[0].headline,'Sculpture')
 db.exec("UPDATE maxi_discovery_profiles SET availability='not_looking' WHERE employee_id=2")
 assert.equal((await scan()).data.checked.profiles,0)
 db.exec("UPDATE maxi_discovery_profiles SET availability='open'")
 const open=async()=> (await scan({intent:'work',skill:'design'})).data.checked
 assert.deepEqual(await open(),{profiles:1,roles:1})
 for(const pair of ['1,2','2,1']){
  db.exec("INSERT INTO world_social VALUES("+pair+",'block')")
  assert.deepEqual(await open(),{profiles:0,roles:0})
  db.exec("DELETE FROM world_social")
 }
 db.exec("UPDATE employees SET status='INACTIVE' WHERE id=2")
 assert.deepEqual(await open(),{profiles:0,roles:0})
})
test('Work matches needs and open roles, collaboration only shows collaboration listings',async()=>{
 const {scan,db}=setup()
 const search=async(intent,skill)=> (await scan({intent,skill})).data
 assert.equal((await search('work','Branding')).creators[0].need,'Branding')
 assert.equal((await search('work','Video')).creators.length,0)
 assert.equal((await search('collab','Design')).jobs.length,0)
 assert.deepEqual((await search('work','Design')).jobs.map(j=>j.id),[5])
 db.exec(`UPDATE maxi_jobs SET opportunity_kind='Collaboration';
  INSERT INTO maxi_jobs(id,employee_id,status,title,opportunity_kind,closes_at)
   VALUES(8,2,'open','Design','Collaboration',1),(9,3,'open','Design','Collaboration',NULL)`)
 assert.deepEqual((await search('collab','Designer')).jobs.map(j=>j.id),[5])
 assert.equal((await scan({...video,topic:'Bitcoin'})).data.creators.length,0)
 for(const body of [{},{intent:'hire'},{...video,skill:[]},{...video,topic:'x'.repeat(65)}]){
  await assert.rejects(scan(body),{status:400})
 }
})
test('Creator Radar caps candidate windows and result size',async()=>{
 const {scan,db}=setup()
 for(let i=10;i<211;i++){
  db.prepare("INSERT INTO employees(id,display_name,is_public,status,bio,updated_at) VALUES(?,'Public',1,'ACTIVE','Music',?)").run(i,i)
  db.prepare("INSERT INTO maxi_jobs(id,employee_id,status,title) VALUES(?,?,'open','Music')").run(i,i)
 }
 const {data}=await scan({intent:'work',topic:'music'})
 assert.deepEqual(data.checked,{profiles:180,roles:80})
 assert.equal(data.jobs.length,6)
 assert.equal((await scan({intent:'hire',topic:'Music'})).data.creators.length,6)
})

test('Radar preview never contacts a member, handles free users and escapes matching text',async t=>{
 const calls=[],run={focus(){}},output={isConnected:true,replaceChildren(){this.innerHTML=''}}
 const controls={intent:{value:'collab'},topic:{value:''},skill:{value:''}}
 const form={elements:controls,querySelector:s=>s==='#radar-run'?run:{},querySelectorAll:()=>[run],setAttribute(){},removeAttribute(){}}
 const root={querySelector:s=>s==='#creator-radar'?form:output}
 let account=null,loggedIn=false,paid=false
 globalThis.window={MF:{token:()=>account,esc:x=>String(x).replaceAll('<','&lt;'),login:()=>{loggedIn=true},api:async(path,body)=>{
  calls.push({path,body})
  if(!paid)throw Error('Creator Radar requires MAXI+')
  return {creators:[{id:2,name:'<svg>',headline:'<script>',matches:['solana']}],jobs:[],checked:{profiles:1,roles:0}}
 }}}
 t.after(()=>{delete globalThis.window})
 const {creatorRadar}=await import('../district/radar.js')
 const render=()=>creatorRadar({root,account,face:()=>'',pitch:()=>'<button>Draft</button>'})
 const submit=()=>form.onsubmit({preventDefault(){},stopPropagation(){}})
 render()
 await submit()
 assert.ok(loggedIn)
 account='signed-in'
 render()
 form.onclick({target:{closest:()=>({dataset:{example:1}})}})
 assert.equal(calls.length,0)
 await submit()
 assert.match(output.innerHTML,/href="\/membership\//)
 paid=true
 await submit()
 assert.equal(calls.length,2)
 assert.deepEqual(calls[1],{path:'/district/scan',body:{intent:'guest',topic:'Solana',skill:''}})
 assert.match(output.innerHTML,/href="\/people\/2"/)
 assert.doesNotMatch(output.innerHTML,/<svg>|<script>/)
 assert.equal(run.disabled,false)
})
