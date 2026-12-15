import {test} from 'node:test'
import assert from 'node:assert/strict'
import {districtFixture} from './district-fixture.js'
import {boardroom} from '../backend/boardroom.js'
import {ideas} from '../backend/ideas.js'

export function boardFixture(){
 const data=districtFixture(),{DB}=data
 DB.db.exec(`CREATE TABLE maxi_teams(id INTEGER PRIMARY KEY,owner_employee_id,name,focus,bio,seeking,status);
 INSERT INTO maxi_teams VALUES(1,2,'Sound Team','Music','Video production','Artists','active'),(2,1,'Old','Art','','','closed');`)
 async function run(fn,id,path,body){
  const auth=()=>{if(!id)throw Error('Sign in');return {employee_id:id}}
  const url=new URL(path,'https://example.org/'+(fn===boardroom?'boardroom':'ideas')+'/')
  return fn({method:body?'POST':'GET'},url,{DB},{},{json:d=>d,readJson:()=>body,
   requireModerator(){if(id!==4)throw Error('Staff only');return auth()},requireSession:auth,optionalSession:()=>id?auth():null,securityRateLimit(){}})
 }
 return {...data,board:run.bind(null,boardroom),idea:run.bind(null,ideas)}
}
const pitch={title:'City Voices',topic:'Media',body:'A series of short films about street artists.',ask:'Looking for sound engineers'}
const update={id:1,kind:'update',stage:1,body:'Filmed the opening scene.'}
const listing={id:1,publish:true}
const save={id:1,kind:'project',save:true,note:'Private reminder'}
async function listed(){
 const f=boardFixture()
 await f.idea(1,'pitch',pitch)
 await f.idea(1,'note',update)
 await f.board(1,'listing',listing)
 return f
}
test('Boardroom requires an explicit listing, a public profile with a headline and a visible milestone',async()=>{
 const {board,idea,DB}=boardFixture()
 await idea(1,'pitch',pitch)
 await assert.rejects(board(0,'listing',listing))
 await assert.rejects(board(1,'listing',listing))
 await idea(1,'note',update)
 await assert.rejects(board(2,'listing',listing))
 assert.equal((await board(0,'browse?kind=project')).items.length,0)
 DB.db.exec("UPDATE maxi_discovery_profiles SET headline='' WHERE employee_id=1; INSERT INTO shift_profile VALUES(1,'{\"specialty\":\"Film\"}',0)")
 await assert.rejects(board(1,'listing',listing))
 DB.db.exec('UPDATE shift_profile SET published=1')
 await board(1,'listing',listing)
 assert.equal((await board(0,'browse?kind=project&q=voices')).items[0].summary,update.body)
 assert.equal((await board(1,'mine')).items[0].ready,1)
 await board(2,'listing',{id:1,publish:false})
 assert.equal((await board(0,'browse?kind=project')).items.length,1)
 await idea(1,'remove',{id:1,note:1})
 assert.equal((await board(0,'browse?kind=project')).items.length,0)
 assert.equal((await board(1,'mine')).items[0].ready,0)
})
test('Shortlist entries and notes are private per member and type, and follow visibility changes',async()=>{
 const {board,DB}=await listed()
 await assert.rejects(board(0,'browse?kind=saved'))
 await assert.rejects(board(0,'mine'))
 await assert.rejects(board(0,'save',save))
 await assert.rejects(board(2,'save',{...save,note:'a'.repeat(501)}))
 await board(2,'save',save)
 await board(2,'save',{...save,kind:'person',note:'Artist'})
 assert.equal((await board(2,'browse?kind=saved')).items.length,2)
 assert.equal((await board(2,'browse?kind=project')).items[0].note,save.note)
 for(const user of [0,1]){
  assert.doesNotMatch(JSON.stringify(await board(user,'browse')),/Private reminder|wallet-one|Secret/)
 }
 await board(2,'save',{...save,kind:'person',save:false})
 DB.db.exec('UPDATE employees SET is_public=0 WHERE id=1')
 assert.equal((await board(2,'browse?kind=saved')).items.length,0)
 await assert.rejects(board(2,'save',save))
 DB.db.exec('UPDATE employees SET is_public=1 WHERE id=1')
 await board(1,'listing',{id:1,publish:false})
 assert.equal((await board(2,'browse?kind=saved')).items.length,0)
 await board(2,'save',{...save,save:false})
 assert.equal(DB.db.prepare('SELECT count(*) n FROM board_saved').get().n,0)
})
test('Directory filters blocked members, unpublished spaces and closed work, including in search',async()=>{
 const {board,DB,request}=await listed()
 await request(2,'home',{title:'Sound lab',published:true})
 await request(1,'home',{title:'Secret studio',published:false})
 const all=await board(0,'browse')
 assert.deepEqual([...new Set(all.items.map(x=>x.kind))],['person','project','studio','team','work'])
 assert.doesNotMatch(JSON.stringify(all),/Old|Secret|Closed project/)
 assert.equal((await board(0,'browse?kind=team&q=video')).items[0].owner,2)
 await assert.rejects(board(0,'browse?kind=constructor'))
 DB.db.exec("INSERT INTO world_social VALUES(2,1,'block')")
 for(const viewer of [1,2])assert.ok((await board(viewer,'browse')).items.every(x=>x.owner===viewer))
 await assert.rejects(request(1,'pitch',{peer:2,title:'Music',kind:'Collaboration',description:'Can we work together?'}))
})
test('Boardroom uses Network introductions and only the recipient can open chat',async()=>{
 const {board,request}=await listed()
 const [project]=(await board(2,'browse?kind=project')).items
 const body={peer:project.owner,title:project.title,kind:'Collaboration',description:'I can mix the sound.'}
 await request(2,'pitch',body)
 assert.equal((await request(1,'me')).projects[0].chat,null)
 await assert.rejects(request(2,'project',{id:1,action:'accept'}))
 await request(1,'project',{id:1,action:'close'})
 await assert.rejects(request(1,'project',{id:1,action:'accept'}))
 await request(2,'pitch',body)
 await request(1,'project',{id:2,action:'accept'})
 assert.equal((await request(2,'me')).projects[0].chat,22)
})
test('Only moderators can spotlight listed projects, and withdrawing a listing clears its spotlight',async()=>{
 const {board,DB}=await listed()
 const body={id:1,featured:true}
 await assert.rejects(board(1,'feature',body),/Staff only/)
 await board(4,'feature',body)
 assert.ok((await board(0,'browse?kind=project')).items[0].featured)
 DB.db.exec('UPDATE employees SET is_public=0 WHERE id=1')
 await assert.rejects(board(4,'feature',body))
 assert.equal((await board(0,'browse?kind=project')).items.length,0)
 DB.db.exec('UPDATE employees SET is_public=1 WHERE id=1')
 await board(1,'listing',{...listing,publish:false})
 await board(1,'listing',listing)
 assert.equal((await board(0,'browse?kind=project')).items[0].featured,0)
})
test('Search, pagination and thumbnails use only public directory records',async()=>{
 const {board,DB}=await listed()
 DB.db.exec("INSERT INTO br_photo VALUES(1,'private image data')")
 const project=(await board(0,'browse?kind=project')).items[0]
 assert.equal(project.photo,1)
 assert.doesNotMatch(JSON.stringify(project),/private image data/)
 for(let i=10;i<24;i++)DB.db.prepare("INSERT INTO maxi_jobs VALUES(?,1,?,'Art','Design','open',0)").run(i,'Poster '+i)
 const first=await board(0,'browse?kind=work&q=poster')
 assert.equal(first.items.length,12)
 assert.equal(first.more,true)
 const last=await board(0,'browse?kind=work&q=poster&offset=12')
 assert.equal(last.more,false)
 assert.equal(new Set([...first.items,...last.items].map(x=>x.id)).size,14)
 assert.equal((await board(0,'browse?q=poster')).items.length,3)
 assert.equal((await board(0,'browse?q=%25')).items.length,0)
})
