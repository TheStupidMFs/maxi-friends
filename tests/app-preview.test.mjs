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
test('Retired preview denies even the former tester without touching account data',async()=>{
 for(const options of [{},{session:null},{off:'1'},{subject:'other'},{origin:'https://other.invalid'}]){
  const result=await request(options)
  assert.equal(result.code,403)
  assert.deepEqual(result.data,{success:false})
 }
 assert.equal((await request({method:'POST'})).code,405)
})
test('Former preview links leave the account intact and return to the Floor',()=>{
 const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
 const start=read('app-preview/start.js')
 assert.match(start,/location.replace\('\/'\)/)
 assert.doesNotMatch(start,/localStorage|fetch\(|\.register\(/)
 assert.doesNotMatch(read('network.js'),/app-preview\/start|private-floor-guide/)
 assert.match(read('app-preview/sw.js'),/registration.unregister/)
})
