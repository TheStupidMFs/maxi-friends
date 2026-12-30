import test from 'node:test'
import assert from 'node:assert/strict'
import {buildWeek,weekURL} from '../calendar/creator-week.js'
import {addPlans,plans} from '../daily-plans.js'

const sample={
 kind:'Podcast',topic:'Spring collection',first:'2099-12-27',rem:30,weeks:4,
 slots:[{day:0,time:'12:00',include:true},{day:2,time:'19:45',include:true},{day:4,time:'12:30',include:true}],
}
function local(t){
 const data=new Map(),events=[]
 t.after(()=>{delete globalThis.localStorage;delete globalThis.window})
 globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
 globalThis.window={MF:{token:()=>'demo'},dispatchEvent:e=>events.push(e)}
 return {data,events}
}

test('creator templates keep weekly local time, cross a year, support skipped steps and carry prep notes',()=>{
 const items=buildWeek(sample)
 assert.equal(items.length,12)
 assert.equal(items[1].type,'Podcast')
 assert.equal(new Date(items.at(-1).at).getFullYear(),2100)
 for(const row of items.filter(x=>x.type==='Podcast')){
   assert.equal(new Date(row.at).toTimeString().slice(0,5),'19:45')
   assert.match(row.title,/Spring collection/)
   assert.match(row.description,/story/)
 }
 const stream=buildWeek({...sample,kind:'Stream',weeks:1,slots:sample.slots.map((s,i)=>({...s,include:i>0}))})
 assert.deepEqual(stream.map(x=>x.type),['Stream','Focus'])
 assert.equal(buildWeek({...sample,kind:'Posts',weeks:1}).length,3)
 assert.throws(()=>buildWeek({...sample,slots:sample.slots.map(s=>({...s,include:false}))}),/one step/)
 assert.throws(()=>buildWeek({...sample,first:'2020-01-01'}),/future/)
 assert.throws(()=>buildWeek({...sample,slots:[...sample.slots.slice(0,2),sample.slots[0]]}),/after/)
})

test('saving a creator week is scoped to the active account and rejects conflicting batches before writing',t=>{
 const {data,events}=local(t)
 const items=buildWeek(sample)
 const one=addPlans(1,'demo',[items.at(-1)])
 assert.equal(one.length,1)
 assert.equal(events[0].detail,items.at(-1).at)
 const before=data.get('mf.plans.v1.1')
 assert.throws(()=>addPlans(1,'demo',items),/Another plan/)
 assert.throws(()=>addPlans(2,'expired',items),/Account changed/)
 assert.throws(()=>addPlans(2,'demo',[items[0],items[0]]),/Another plan/)
 assert.equal(data.get('mf.plans.v1.1'),before)
 assert.equal(plans(2).length,0)
 assert.equal(events.length,1)
 addPlans(2,'demo',items)
 assert.equal(events.length,2)
 assert.equal(plans(1).length,1)
 assert.equal(plans(2).length,12)
 assert.equal(plans(2)[0].description,items[0].description)
 assert.equal(plans(2)[0].rem,30)
 assert.throws(()=>addPlans(2,'demo',items),/Another plan/)
 data.set('mf.plans.v1.3','{}')
 assert.throws(()=>addPlans(3,'demo',items))
 assert.equal(data.get('mf.plans.v1.3'),'{}')
})

test('calendar download has one container with individual alarms, prep text, escaped titles and distinct event IDs',t=>{
 local(t)
 const items=buildWeek({...sample,topic:'My topic, today\nEND:VEVENT',weeks:1})
 const body=decodeURIComponent(weekURL(addPlans(1,'demo',items)).split(',')[1])
 assert.equal(body.match(/BEGIN:VCALENDAR/g).length,1)
 assert.equal(body.match(/END:VCALENDAR/g).length,1)
 assert.equal(body.match(/BEGIN:VEVENT/g).length,3)
 assert.equal(body.match(/\r\nEND:VEVENT/g).length,3)
 assert.equal(body.match(/TRIGGER:-PT30M/g).length,3)
 assert.equal(new Set(body.match(/UID:.*/g)).size,3)
 assert.match(body,/DESCRIPTION:Choose a listener question/)
 assert.match(body,/My topic\\, today\\nEND:VEVENT/)
})
