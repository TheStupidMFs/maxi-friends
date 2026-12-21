import {test} from 'node:test'
import assert from 'node:assert/strict'
import {memory} from './memory-db.js'
import {tester} from '../backend/monthly-preview.js'
import {shift} from '../backend/shift.js'
import {readFileSync} from 'node:fs'
const member={employee_id:25,status:'ACTIVE',account_type:'builder',wallet_address:'member:sample'}
async function request({session=member,subject=tester,origin='https://maxifriends.com',method='GET',off='0',status='ACTIVE'}={}){
 const DB=memory()
 DB.db.exec('CREATE TABLE employees(id,status,account_type,wallet_address);CREATE TABLE mf_logins(account,kind,subject)')
 DB.prepare('INSERT INTO employees VALUES(25,?,?,?)').bind(status,'builder',member.wallet_address).run()
 DB.prepare('INSERT INTO mf_logins VALUES(?,?,?)').bind(member.wallet_address,'email',subject).run()
 const url=new URL('https://api.invalid/shift/app-preview')
 const before=DB.db.prepare('SELECT total_changes() n').get().n
 const result=await shift(new Request(url,{method,headers:{Origin:origin}}),url,{DB,APP_PREVIEW_DISABLED:off},{},{
  requireSession(){if(!session)throw Error('expired');return session},
  json:(data,code)=>({data,code})})
 assert.equal(DB.db.prepare('SELECT total_changes() n').get().n,before)
 assert.equal(DB.db.prepare('SELECT count(*) n FROM sqlite_master').get().n,2)
 return result
}
test('App preview only returns local navigation for authenticated primary and makes no writes',async()=>{
 const {data,code}=await request()
 assert.equal(code,200)
 assert.deepEqual(Object.keys(data),['success','version','sections'])
 for(const [, ...items] of data.sections)for(const [,url] of items){
  assert.match(url,/^\/(?!\/)[a-z0-9/?=#&_-]*$/i)
  assert.doesNotMatch(url,/checkout|charge|logout|claim/)
 }
})
test('App preview fails closed for other sessions, secondary, recycled identity, invalid origin and disabled rollout',async()=>{
 for(const change of [{employee_id:27},{employee_id:26},{wallet_address:'member:other'},{status:'LOCKED'},{account_type:'nft_holder'}]){
  assert.equal((await request({session:{...member,...change}})).code,403)
 }
 for(const options of [{subject:'other'},{origin:'https://other.invalid'},{off:'1'},{status:'LOCKED'}])
  assert.equal((await request(options)).code,403)
 assert.equal((await request({method:'POST'})).code,405)
 await assert.rejects(request({session:null}),/expired/)
})
test('Preview uses isolated worker, no private response caching or notification requests',()=>{
 const read=name=>readFileSync(new URL('../app-preview/'+name,import.meta.url),'utf8')
 assert.equal(JSON.parse(read('manifest.webmanifest')).start_url,'/app-preview/')
 assert.match(read('start.js'),/scope:'\/app-preview\/'/)
 assert.doesNotMatch(read('sw.js'),/caches\.|indexedDB/)
 assert.doesNotMatch(read('start.js')+read('ui.js'),/requestPermission|localStorage.setItem|\.subscribe\(/)
})
test('Pilot typing cues stay on the search shell and keep keyboard navigation visible',()=>{
 const css=readFileSync(new URL('../app-preview/pages.css',import.meta.url),'utf8')
 const panel=readFileSync(new URL('../app-preview/panel.css',import.meta.url),'utf8')
 assert.match(css,/\.topbar \.search[^{}]*:focus-within\{[^}]*box-shadow:/)
 assert.match(css,/\.market-search-wrap[^{}]* input:focus\{outline:none;box-shadow:none/)
 assert.doesNotMatch(css,/:is\(a,button,input,summary,textarea,select\):focus-visible/)
 assert.match(css,/summary,select[^{}]*:focus-visible\{outline:3px solid/)
 assert.match(panel,/input\[type=search\]:focus\{outline:2px solid transparent;[^}]*box-shadow:/)
})
