import {districtFixture} from './district-fixture.js'
import {layout,presets,safeLink} from '../profile-layout.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const config={preset:'Creator',accent:'Plum',order:['post','feature'],feature:{kind:'Portfolio',title:'Design',href:'https://example.org/work'}}
function init(){
 const f=districtFixture()
 f.DB.db.exec("ALTER TABLE employees ADD COLUMN created_at TEXT DEFAULT '2026-12-10';CREATE TABLE maxi_floor_posts(id INTEGER PRIMARY KEY,employee_id,body,status);INSERT INTO maxi_floor_posts VALUES(7,1,'Design week','active'),(8,2,'Video day','active')")
 return f
}
test('Every profile preset has a valid, unique order, links use HTTPS',()=>{
 for(const [preset,order] of Object.entries(presets))assert.deepEqual(layout({...config,preset,order}).order,order)
 for(const href of ['javascript:alert(1)','http://example.org/','//example.org','https://user:pass@example.org'])assert.equal(safeLink(href),'')
 for(const args of [{order:['post','post']},{accent:'red'},{preset:'__proto__'},{order:['fake']},{pin:-1}])assert.equal(layout({...config,...args}),null)
})
test('Showcases respect profile visibility and block lists, including after save',async()=>{
 const {DB,request:r}=init()
 await r(1,'showcase',config)
 assert.equal((await r(0,'showcase?id=1')).style.feature.href,config.feature.href)
 await assert.rejects(r(0,'showcase',config))
 await assert.rejects(r(2,'showcase?id=1',config))
 await assert.rejects(r(2,'showcase?id=3'))
 DB.db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 await assert.rejects(r(2,'showcase?id=1'))
 await assert.rejects(r(1,'showcase?id=2'))
 DB.db.exec('UPDATE employees SET is_public=0 WHERE id=1')
 await assert.rejects(r(0,'showcase?id=1'))
 assert.equal((await r(1,'showcase')).visible,false)
})
test('Only owned, active posts can be pinned and pins disappear on removal',async()=>{
 const {DB,request:r}=init()
 await assert.rejects(r(1,'showcase',{...config,pin:8}))
 await r(1,'showcase',{...config,pin:7})
 assert.equal((await r(0,'showcase?id=1')).pin.body,'Design week')
 DB.db.exec("UPDATE maxi_floor_posts SET status='removed'")
 assert.equal((await r(0,'showcase?id=1')).pin,null)
 await assert.rejects(r(1,'showcase',{...config,pin:7}))
})
test('Only opt-in streaks are visible and matches are specific to the visitor',async()=>{
 const {request:r,punch}=init()
 punch()
 assert.equal((await r(1,'showcase')).streak,1)
 assert.equal((await r(2,'showcase?id=1')).streak,undefined)
 assert.deepEqual((await r(2,'showcase?id=1')).match.needs,['video'])
 await r(1,'showcase',{...config,showStreak:true})
 const guest=await r(0,'showcase?id=1')
 assert.equal(guest.streak,1)
 assert.equal(guest.match,undefined)
 assert.equal(guest.joined,'2026-12')
})
test('Guestbook stays attached to an active owned thread and optional status can be cleared',async()=>{
 const {DB,request:r}=init()
 await assert.rejects(r(1,'showcase',{...config,guestbook:8}))
 await assert.rejects(r(1,'showcase',{...config,working:'a'.repeat(81)}))
 await r(1,'showcase',{...config,guestbook:7,working:'  Building  ',listening:'Jazz'})
 const read=async()=> (await r(0,'showcase?id=1')).style
 assert.equal((await read()).working,'Building')
 assert.equal((await read()).guestbook,7)
 DB.db.exec("UPDATE maxi_floor_posts SET status='deleted' WHERE id=7")
 assert.equal((await read()).guestbook,undefined)
 await r(1,'showcase',config)
 assert.equal((await read()).listening,undefined)
})
