import test from 'node:test'
import assert from 'node:assert/strict'
import {districtFixture} from './district-fixture.js'

const pitch={peer:2,kind:'Collaboration',title:'Video project',description:'Could we make a short film together?'}

test('Profile starters keep match details private and respect visibility and blocks',async t=>{
 const {DB,request}=districtFixture(),db=DB.db
 t.after(()=>db.close())
 db.exec("ALTER TABLE employees ADD COLUMN created_at TEXT DEFAULT '2026-01-01'")
 assert.equal((await request(0,'showcase?id=2')).match,undefined)
 assert.deepEqual((await request(1,'showcase?id=2')).match.offers,['video'])
 await assert.rejects(request(0,'pitch',pitch),/Sign in/)
 await assert.rejects(request(1,'pitch',{...pitch,peer:1}),{status:400})
 await assert.rejects(request(1,'showcase?id=3'),{status:404})
 await assert.rejects(request(1,'pitch',{...pitch,peer:3}),{status:403})
 db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 await assert.rejects(request(1,'showcase?id=2'),{status:404})
 await assert.rejects(request(1,'pitch',pitch),{status:403})
 await assert.rejects(request(2,'pitch',{...pitch,peer:1}),{status:403})
 assert.equal(db.prepare('SELECT count(*) n FROM district_projects').get().n,0)
})

test('A single pending introduction opens a chat only when the recipient accepts',async t=>{
 const {DB,request}=districtFixture(),db=DB.db
 t.after(()=>db.close())
 await request(1,'pitch',pitch)
 await assert.rejects(request(1,'pitch',{...pitch,title:'Another idea'}),{status:409})
 const projects=db.prepare('SELECT id,stage,chat FROM district_projects')
 assert.equal(projects.all().length,1)
 const accept={id:projects.get().id,action:'accept'}
 await assert.rejects(request(1,'project',accept),{status:409})
 db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 await assert.rejects(request(2,'project',accept),{status:403})
 assert.equal(projects.get().stage,'pending')
 assert.equal(projects.get().chat,null)
 db.exec("DELETE FROM world_social WHERE player=2 AND peer=1")
 await request(2,'project',accept)
 assert.equal(projects.get().stage,'active')
 assert.equal(projects.get().chat,22)
})
