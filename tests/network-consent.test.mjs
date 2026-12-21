import test from 'node:test'
import assert from 'node:assert/strict'
import {districtFixture} from './district-fixture.js'

for(const pair of ['1,2','2,1']){
 test('Network hides project history and references after a block by '+pair[0],async t=>{
  const {request,call,DB}=districtFixture()
  t.after(()=>DB.db.close())
  await request(1,'pitch',{peer:2,title:'Design',kind:'Partnership',description:'Private offer'})
  await request(2,'project',{action:'accept',id:1})
  for(const id of [1,2])await request(id,'project',{action:'confirm',id:1})
  const ref={peer:2,project:'Design',skill:'Art',note:'Beautiful detail'}
  await call(1,'credit',ref)
  await call(2,'credit',{action:'accept',peer:1})
  const history=async()=> (await request(0,'history?id=1')).history
  const credits=async()=> (await call(0,'profile?id=2')).credits
  assert.equal((await history()).length,1)
  assert.equal((await credits()).length,1)
  DB.db.exec("INSERT INTO world_social VALUES("+pair+",'block')")
  assert.deepEqual(await history(),[])
  assert.deepEqual(await credits(),[])
  assert.deepEqual((await call(2,'resume')).requests,[])
  await assert.rejects(call(2,'credit',{action:'accept',peer:1}),{status:403})
  await call(2,'credit',{action:'remove',peer:1})
  await assert.rejects(call(1,'credit',ref),{status:403})
  await request(1,'project',{action:'hide',id:1})
  DB.db.exec("DELETE FROM world_social")
  assert.deepEqual(await history(),[])
  assert.deepEqual(await credits(),[])
 })
}
