import test from 'node:test'
import assert from 'node:assert/strict'
import {districtFixture} from './district-fixture.js'
const home={title:'Loft',published:true,notes:true}
test('doors require opt-in, published homes, public senders and no blocks',async()=>{
 const {request:r,DB}=districtFixture()
 const note={message:'Hello',owner:2}
 await r(2,'home',{...home,notes:false})
 await assert.rejects(r(1,'note',note),{status:403})
 await r(2,'home',home)
 await assert.rejects(r(0,'note',note))
 await assert.rejects(r(2,'note',note),{status:400})
 await assert.rejects(r(3,'note',note),{status:403})
 await r(1,'note',note)
 await assert.rejects(r(1,'note',note),{status:429})
 assert.equal((await r(2,'pending')).mail,1)
 assert.equal((await r(1,'mail')).notes.length,0)
 await assert.rejects(r(1,'mail',{id:1,action:'delete'}),{status:404})
 await r(2,'mail',{id:1,action:'read'})
 assert.equal((await r(2,'pending')).mail,0)
 DB.db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 assert.equal((await r(2,'mail')).notes.length,0)
 await assert.rejects(r(1,'note',note),{status:403})
})
test('knocks, mailbox mute and unpublishing',async()=>{
 const {request:r}=districtFixture()
 await r(1,'home',home)
 await r(2,'note',{owner:1,knock:true})
 assert.equal((await r(1,'mail')).notes[0].message,'')
 await r(1,'mail',{id:1,action:'mute'})
 await assert.rejects(r(2,'note',{owner:1,knock:true}),{status:403})
 await r(1,'home',{...home,published:false})
 assert.equal((await r(1,'mail')).enabled,false)
})
