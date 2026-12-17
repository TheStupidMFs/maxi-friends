import test from 'node:test'
import assert from 'node:assert/strict'
import {seasonFixture} from './season-fixture.js'
import {source,windowFor,rangeFor} from '../live/clip.js'
import {receipt,identity,accuracy} from '../moments/cards.js'
import {midnight} from '../seasons/rules.js'
import {day} from '../community/rules.js'

test('Clip URLs use the recorded video and never the input ID or a supplied origin',()=>{
 const channel={isLive:true,uid:'a'.repeat(32),customerCode:'channel123'}
 for(const option of [{isLive:false},{enabled:false},{customerCode:'sample.com/path'},{audience:'Members'}])assert.equal(source({...channel,...option}),null)
 const video='b'.repeat(32)
 const headers=new Headers({'stream-media-id':video,'preview-start-seconds':'500.75'})
 const shot=windowFor(channel,headers)
 assert.equal(shot.edge,501)
 assert.equal(rangeFor(shot,60,10).url,'https://customer-channel123.cloudflarestream.com/'+video+'/clip.mp4?time=431s&duration=60s&filename=MAXI-bbbbbbbb-431-60.mp4')
 for(const [len,back] of [[61,0],[0,0],[5,-1],[60,241],[1.5,0]])assert.throws(()=>rangeFor(shot,len,back))
 assert.throws(()=>rangeFor({...shot,edge:12},15,0))
 headers.set('stream-media-id',channel.uid)
 assert.throws(()=>windowFor(channel,headers))
 assert.throws(()=>windowFor(channel,new Headers()))
})

test('Floor totals do not disclose private handshakes. Presence requires friendship, consent and a recent ping',async()=>{
 const {run,db}=await seasonFixture()
 const now=Date.now()
 db.prepare('UPDATE mf_links SET created=?').run(now)
 db.prepare("INSERT INTO br_pitch(owner,title,stage,changed,created) VALUES (2,'Hello',3,?,?), (3,'Hidden',3,?,?)").run(now,now,now,now)
 await run(2,'social',{action:'prefs',online:true})
 const guest=await run(0,'pulse')
 assert.equal(guest.connections,1)
 assert.equal(guest.shifts,1)
 assert.deepEqual(guest.friends,[])
 assert.deepEqual(guest.events.map(x=>x.kind),['launch'])
 const d=await run(1,'pulse')
 assert.equal(d.friends[0].id,2)
 assert.ok(d.events.some(x=>x.kind==='friend'))
 db.exec('UPDATE sx_prefs SET seen=0')
 assert.deepEqual((await run(1,'pulse')).friends,[])
 await run(2,'social',{action:'ping'})
 db.exec("INSERT INTO world_social VALUES (2,1,'block')")
 const hidden=await run(1,'pulse')
 assert.equal(hidden.connections,0)
 assert.deepEqual(hidden.events,[])
 assert.deepEqual(hidden.friends,[])
})
test('Wrapped is owner-only, uses Pacific days and counts decided calls by settlement time',async()=>{
 const {run,db,today}=await seasonFixture()
 await assert.rejects(run(0,'wrapped'))
 const guest=await run(1,'wrapped')
 const start=midnight(guest.start)
 assert.equal(guest.end,today)
 assert.equal(guest.mine,null)
 assert.equal(guest.stats.shifts,1)
 assert.equal(accuracy(guest.calls),'—')
 db.prepare('UPDATE mf_links SET created=?').run(start)
 for(const [i,result] of ['void','open','hit','miss','hit'].entries())
  db.prepare("INSERT INTO cm_calls(owner,coin,days,created,due,checked,result) VALUES(1,'SOL',7,?,?,?,?)").run(start-10*day,start+i,i===4?start-1:start,result)
 await run(1,'season',{action:'join',season:guest.s.n})
 const week=await run(1,'wrapped')
 assert.equal(week.mine.points,2)
 assert.equal(week.stats.friends,1)
 assert.equal(accuracy(week.calls),'50%')
 assert.equal(week.calls.decided,2)
 db.exec("INSERT INTO world_social VALUES (1,2,'block')")
 assert.equal((await run(1,'wrapped')).stats.friends,0)
})

test('Showcase settings use server counts, only change the owner and reject unrecognized keys',async()=>{
 const {run}=await seasonFixture()
 for(const b of [{earned:'on'},{projects:'on',wins:'on',accuracy:'on',bounties:'on'},{shifts:500}])
  await assert.rejects(run(1,'career',{action:'showcase',...b}))
 await run(1,'career?id=2',{action:'showcase',shifts:'on',accuracy:'on'})
 const d=await run(0,'career?id=1')
 assert.deepEqual(d.display,['shifts','accuracy'])
 assert.deepEqual(identity(d).stats,[['Clock-ins',1],['Call accuracy','—']])
 assert.deepEqual((await run(1,'career?id=2')).display,['projects','launches','endorsements'])
 assert.ok(!JSON.stringify(identity(d)).includes('earned'))
})
test('Receipts show unresolved calls without claiming a result',()=>{
 const a={id:13,result:'open',coin:'SOL',days:7,created:100,due:200,goal:101,opening:100,name:'Friend'}
 assert.equal(receipt(a).tag,'OPEN')
 assert.equal(receipt(a).stats[2][1],'—')
 assert.equal(receipt({...a,result:'void'}).tag,'UNSCORED')
 const hit=receipt({...a,result:'hit',checked:220,closing:104})
 assert.equal(hit.stats[2][1],'$104')
 assert.equal(hit.url,'https://maxifriends.com/community/#calls?call=13')
})

test('Wrapped distinguishes unscored weeks, handles singular counts and keeps the year when dates cross January',async t=>{
 const before=globalThis.window
 globalThis.window={MF:{esc:String}}
 t.after(()=>{if(before===undefined)delete globalThis.window;else globalThis.window=before})
 const {week}=await import('../moments/wrapped.js')
 const d={name:'Milo',stats:{shifts:1,posts:1,friends:1,reviews:1,projects:1},calls:{decided:0,hits:0},start:'2026-12-30',end:'2027-01-05',s:{n:1}}
 const {dates,pages,design}=week(d)
 assert.equal(dates,'Dec 30, 2026 – Jan 5, 2027')
 assert.equal(pages[0][3],'1 Floor post')
 assert.equal(pages[1][2],'new connection')
 assert.equal(pages[1][3],'1 pitch reviewed · 1 collaboration')
 assert.equal(pages[2][2],'calls scored')
 assert.equal(design.stats[3][1],'—')
 const scored=week({...d,start:'2027-01-01',end:'2027-01-07',calls:{decided:1,hits:0}})
 assert.equal(scored.pages[2][1],'0%')
 assert.equal(scored.dates,'Jan 1 – Jan 7, 2027')
})
