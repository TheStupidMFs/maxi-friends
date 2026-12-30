import {test} from 'node:test'
import assert from 'node:assert/strict'
import {series,plans,addPlans,setDone} from '../daily-plans.js'
import {inviteTime,inviteURL,communityAgenda} from '../calendar/social.js'
import {directoryRead} from '../backend/community-studio.js'
import {dayString} from '../account-data.js'
import {memory} from './memory-db.js'

test('repeats preserve local time, skip weekends and clamp month ends without sliding later months',()=>{
 const days=(date,pattern,n=4)=>series(date,'18:15',n,pattern).map(at=>{
  const d=new Date(at)
  assert.equal(d.toTimeString().slice(0,5),'18:15')
  return dayString(d)
 })
 assert.deepEqual(days('2096-01-31','monthly'),['2096-01-31','2096-02-29','2096-03-31','2096-04-30'])
 assert.deepEqual(days('2099-12-30','daily',3),['2099-12-30','2099-12-31','2100-01-01'])
 assert.deepEqual(days('2099-12-30','biweekly',2),['2099-12-30','2100-01-13'])
 const workdays=days('2099-12-30','weekdays',12)
 assert.ok(workdays.every(d=>![0,6].includes(new Date(d+'T12:00').getDay())))
 assert.equal(new Set(workdays).size,12)
 assert.throws(()=>days('2100-01-02','weekdays'))
 assert.throws(()=>days('2099-12-30','daily',13))
 assert.throws(()=>days('2099-12-30','forever'))
 assert.throws(()=>days('2099-02-29','monthly'))
})

test('a partner invite discloses the instant alone and cannot write into another account',t=>{
 const store=new Map()
 globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
 globalThis.window={MF:{token:()=> 'member-1'},dispatchEvent:()=>{}}
 t.after(()=>{delete globalThis.window;delete globalThis.localStorage})
 const at=Date.parse('2099-10-17T09:45:00Z')
 const url=inviteURL(at)
 assert.equal(url,'https://maxifriends.com/calendar#checkin='+at)
 assert.equal(inviteTime(new URL(url).hash),at)
 for(const hash of ['#checkin=0','#checkin='+(at+1),'#checkin='+at+'&id=12','#checkin=bad'])assert.equal(inviteTime(hash),null)
 assert.equal(inviteTime('#checkin='+at,at),null)
 assert.equal(store.size,0)
 const item={at,checkin:true,type:'Meetup',title:'Check in with Friend',rem:10}
 addPlans(1,'member-1',[item])
 const [plan]=plans(1)
 assert.equal(plan.checkin,true)
 assert.deepEqual(plans(2),[])
 assert.throws(()=>setDone(1,'other',plan),/Account changed/)
 assert.throws(()=>setDone(2,'member-1',plan),/changed/)
 setDone(1,'member-1',plan)
 assert.equal(plans(1)[0].done,true)
 assert.throws(()=>setDone(1,'member-1',plan),/changed/)
 setDone(1,'member-1',plans(1)[0])
 assert.equal(plans(1)[0].done,false)
})

test('community schedules only include visible, open events in the requested month and respect blocks',async t=>{
 const db=memory()
 t.after(()=>db.db.close())
 const from=Date.parse('2099-04-01T00:00:00Z'),until=from+30*86400000
 const read=(id=7,end=until)=>directoryRead({db,id,url:new URL('https://example.org/?view=events&from='+from+'&until='+end),ok:x=>x})
 assert.deepEqual((await read()).items,[])
 db.db.exec(`CREATE TABLE studio_hubs(hub INTEGER PRIMARY KEY,symbol);
 CREATE TABLE studio_entries(id INTEGER PRIMARY KEY,hub,title,stage,starts,closed,kind);
 CREATE TABLE employees(id INTEGER PRIMARY KEY,status,is_public);
 CREATE TABLE token_claims(id INTEGER PRIMARY KEY,asset,applicant,state);
 CREATE TABLE world_social(player,peer,state);
 INSERT INTO employees VALUES(1,'ACTIVE',1),(2,'ACTIVE',0),(3,'SUSPENDED',1),(4,'ACTIVE',1);
 INSERT INTO token_claims VALUES(1,'solana:test',1,'approved'),(2,'solana:private',2,'approved'),(3,'solana:gone',3,'approved'),(4,'sandbox:demo',1,'approved'),(5,'solana:pending',1,'reserved'),(6,'solana:other',4,'approved');
 INSERT INTO world_social VALUES(7,4,'block');`)
 for(let hub=1;hub<=6;hub++){
  db.db.prepare('INSERT INTO studio_hubs VALUES(?,?)').run(hub,'TEST')
  db.db.prepare('INSERT INTO studio_entries VALUES(?,?,?, ?,?,0,?)').run(hub,hub,'Meet','AMA',from,'Event')
 }
 db.db.exec(`INSERT INTO studio_entries VALUES(7,1,'Closed','AMA',${from},1,'Event'),(8,1,'News','',${from},0,'News'),
  (9,1,'Next','AMA',${until},0,'Event'),(10,1,'Previous','AMA',${from-1},0,'Event');`)
 const result=await read()
 assert.equal(result.items.length,1)
 assert.equal(result.more,false)
 const [event]=communityAgenda(result.items)
 assert.equal(event.communityURL,'/c/token/?asset=solana%3Atest#Events')
 assert.equal(+event.start,from)
 assert.equal(event.source,'Community')
 assert.deepEqual(communityAgenda([{...result.items[0],url:'https://example.invalid/'}]),[])
 assert.equal((await read(0)).items.length,2)
 db.db.exec("INSERT INTO world_social VALUES(1,7,'block')")
 assert.equal((await read()).items.length,0)
 await assert.rejects(read(7,from+33*86400000),{status:400})
})
