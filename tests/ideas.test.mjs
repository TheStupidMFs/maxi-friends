import test from 'node:test'
import assert from 'node:assert/strict'
import {ideas} from '../backend/ideas.js'
import {fixture} from './shift-fixture.js'
const photo='data:image/jpeg;base64,/9j/2Q=='
export const pitch={title:'City Voices',topic:'Media',body:'A portrait series about street artists.',ask:'Who could help with the sound?',image:photo,video:'https://youtu.be/0123456789A'}
function setup(){
 const {DB,punch,state}=fixture()
 function call(id,path,body){
  const auth=()=>{if(!id)throw Error('Sign in');return {employee_id:id}}
  const h={json:d=>d,readJson:()=>body,optionalSession:()=>id?auth():null,requireSession:auth,securityRateLimit(){},
   requireModerator(){if(id!==4)throw Error('Staff only');return auth()},pacificDate:()=>state.day}
  return ideas({method:body?'POST':'GET'},new URL(path,'https://example.com/ideas/'),{DB},{},h)
 }
 return {call,punch,state,DB}
}
test('Pitches, images, visibility and validation',async()=>{
 const {call,DB}=setup()
 await assert.rejects(call(0,'pitch',pitch),/Sign in/)
 await assert.rejects(call(3,'pitch',pitch),/public/)
 for(const change of [{title:'X'},{video:'https://example.org'},{body:'https://example.org'},{image:'data:image/svg+xml,text'}])
  await assert.rejects(call(1,'pitch',{...pitch,...change}))
 const {id}=await call(1,'pitch',pitch)
 assert.equal((await call(0,'image?id='+id)).headers.get('Content-Type'),'image/jpeg')
 assert.equal((await call(0,'list?topic=Media')).items[0].video,'0123456789A')
 await assert.rejects(call(2,'remove',{id}),/own/)
 DB.db.exec("INSERT INTO world_social VALUES (1,2,'block')")
 assert.equal((await call(2,'list')).items.length,0)
 DB.db.exec('UPDATE employees SET is_public=0 WHERE id=1')
 assert.equal((await call(0,'list')).items.length,0)
 await assert.rejects(call(0,'image?id=1'),/unavailable/)
 await call(1,'remove',{id})
})
test('One changeable ballot per member, no self votes, no public voter IDs',async()=>{
 const {call}=setup(),{id}=await call(1,'pitch',pitch)
 const vote=(user,pick)=>call(user,'vote',{id,pick})
 await assert.rejects(vote(0,'build'))
 await assert.rejects(vote(1,'build'))
 await assert.rejects(vote(2,'invalid'))
 await vote(2,'work');await vote(2,'build');await vote(2,'build')
 const [row]=(await call(0,'list')).items
 assert.deepEqual([row.build,row.work,row.mine,row.voter],[1,0,null,undefined])
 assert.equal((await call(2,'detail?id=1')).item.mine,'build')
 await vote(2,'')
 assert.equal((await call(0,'list')).items[0].build,0)
})
test('Public collaboration, stage transitions and reporting',async()=>{
 const {call}=setup(),{id}=await call(1,'pitch',pitch)
 const note={id,kind:'join',body:'I can handle sound.'}
 await call(2,'note',note)
 const advance={...note,kind:'update',stage:1}
 await assert.rejects(call(2,'note',advance))
 await assert.rejects(call(1,'note',{...advance,stage:3}))
 await call(1,'note',advance)
 assert.equal((await call(0,'list?stage=projects')).items.length,1)
 await call(1,'report',{id,note:1,reason:'Spam'})
 await assert.rejects(call(2,'reports'))
 await assert.rejects(call(1,'review',{id:1,decision:'hide'}))
 assert.equal((await call(4,'reports')).items[0].body,note.body)
 await call(4,'review',{id:1,decision:'hide'})
 assert.deepEqual((await call(0,'detail?id=1')).notes.map(n=>n.kind),['update'])
 await call(2,'report',{id,reason:'Solicitation'})
 await call(4,'review',{id:2,decision:'hide'})
 assert.equal((await call(0,'list')).items.length,0)
})
test('Private focus and clock-gated PT close',async()=>{
 const {call,punch,state}=setup()
 await call(1,'focus',{topic:'Art',role:'Creator'})
 assert.equal((await call(2,'focus')).focus,null)
 assert.equal((await call(1,'focus')).focus.topic,'Art')
 await assert.rejects(call(1,'close'))
 punch();punch(2)
 const entry={day:state.day,body:'Ask for feedback'}
 await call(1,'close',entry)
 assert.equal((await call(2,'close')).items.length,0)
 state.day='2026-12-15'
 await assert.rejects(call(1,'close'))
 punch()
 await assert.rejects(call(1,'close',entry))
 assert.deepEqual({...((await call(1,'close')).items[0])},entry)
})
test('Bookmarks are private and do not resurrect withdrawn pitches',async()=>{
 const {call}=setup()
 const {id}=await call(1,'pitch',pitch)
 await call(2,'save',{id,saved:true})
 assert.equal((await call(2,'list?saved=1')).items.length,1)
 assert.equal((await call(1,'list?saved=1')).items.length,0)
 assert.equal((await call(0,'detail?id=1')).item.saved,0)
 await assert.rejects(call(0,'list?saved=1'))
 await call(2,'save',{id,saved:false})
 assert.equal((await call(2,'list?saved=1')).items.length,0)
 await call(2,'save',{id,saved:true})
 await call(1,'remove',{id})
 assert.equal((await call(2,'list?saved=1')).items.length,0)
})
