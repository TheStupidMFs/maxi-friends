import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {districtFixture} from './district-fixture.js'
import {worn,releases} from '../backend/hq.js'
import {totals,derive,seal,unseal} from '../shift/vault.js'
import {sources,select,briefing} from '../shift/research.js'
import {WorldRoom} from '../backend/world-room.js'
const buy=(item,cost,day='2026-12-14')=>({item,cost,day,action:'buy'})
test('HQ requires sign-in and keeps brief data gated. Only the server sets cost and unlocks.',async()=>{
 const {DB,call,punch}=fixture()
 await assert.rejects(call(0,'hq'))
 await assert.rejects(call(1,'hq-calendar'),{status:403})
 await assert.rejects(call(1,'hq-item',buy('halo',15)),{status:403})
 punch(1,0);assert.equal((await call(1,'claim',{})).balance,0)
 await assert.rejects(call(1,'hq-item',buy('halo',15)),{status:409})
 DB.db.exec("INSERT INTO shift_ledger VALUES(1,'punch/2026-12-13',25,'2026-12-13',1)")
 await assert.rejects(call(1,'hq-item',buy('club',0)),{status:403})
 await assert.rejects(call(1,'hq-item',buy('halo',-20)),{status:409})
 await assert.rejects(call(1,'hq-item',buy('__proto__',0)),{status:400})
 await assert.rejects(call(1,'hq-item',buy('stripe',0)),{status:403})
 await Promise.all(Array.from({length:4},()=>call(1,'hq-item',buy('halo',15))))
 await assert.rejects(call(1,'hq-item',buy('bench',25)),{status:409})
 assert.equal((await call(1,'hq')).balance,10)
 assert.deepEqual((await call(1,'hq')).owned,['halo'])
 assert.deepEqual((await call(2,'hq')).owned,[])
 await call(1,'hq-item',{item:'halo',action:'remove'})
 assert.deepEqual((await call(1,'hq')).equipped,{})
 await call(1,'hq-item',{item:'halo',action:'equip'})
 assert.equal((await call(1,'hq')).balance,10)
})
test('Self-reported missions grant cosmetics, reset on Monday and never inflate MB',async()=>{
 const {call,state,punch}=fixture()
 for(const day of ['2026-12-18','2026-12-19','2026-12-20']){
  state.day=day;punch();await call(1,'claim',{})
  for(const task of ['learn','work','connect'])await call(1,'focus',{day,task,done:true})
 }
 assert.equal((await call(1,'hq')).week,3)
 for(const key of ['stripe','comet','club'])await call(1,'hq-item',buy(key,0,state.day))
 state.day='2026-12-21'
 const d=await call(1,'hq')
 assert.equal(d.balance,150);assert.equal(d.week,0);assert.equal(d.equipped.head,'comet')
 assert.equal(d.active,false)
})
test('Seasonal drops expire. A held item remains usable, with room and avatar slots isolated.',async()=>{
 const {call,state,punch,DB,request}=districtFixture()
 punch();await call(1,'claim',{})
 await call(1,'hq-item',buy('snow',25));await call(1,'hq-item',buy('halo',15))
 await request(1,'home',{title:'Studio',published:true})
 assert.deepEqual((await request(0,'space?key=h1')).room.decor,{decor:'snow'})
 assert.deepEqual(await worn(DB,1,true),{head:'halo'})
 state.day='2027-02-02';punch(2);await call(2,'claim',{})
 await assert.rejects(call(2,'hq-item',buy('snow',25,state.day)),{status:409})
 await call(1,'hq-item',{item:'snow',action:'equip'})
})
test('Presence does not include hidden or blocked users or people inside studios',async()=>{
 const server=new WorldRoom({},{})
 for(let i=1;i<5;i++)server.plaza.people.set(i,{public:i!==2,space:i===3?'b1':'',blocked:new Set(i===4?[5]:[]),expires:Date.now()+10000})
 const res=await server.fetch(new Request('https://internal/online',{method:'POST',body:JSON.stringify({peers:[1,2,3,4],id:5})}))
 assert.deepEqual((await res.json()).ids,[1])
})
test('Encrypted local vault binds records to the account. Partial quotes cannot silently become zero',async()=>{
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const key=await derive('testing-public-fixture',salt)
 const value={name:'Never plaintext',positions:[{symbol:'BTC',units:.23},{symbol:'ETH',units:1}]}
 const sealed=await seal(value,key,salt,'hq-1')
 assert.ok(!sealed.includes(value.name))
 assert.deepEqual(await unseal(JSON.parse(sealed),key,'hq-1'),value)
 await assert.rejects(unseal(JSON.parse(sealed),key,'hq-2'))
 const t=totals(value.positions,[{symbol:'BTC',priceUsd:100}])
 assert.equal(t.missing,1);assert.equal(t.total,23);assert.equal(t.rows[1].value,null)
})
test('Economic calendar uses BLS Eastern time entries, ignoring unrelated entries',()=>{
 assert.deepEqual(releases('BEGIN:VEVENT\r\nDTSTART;TZID=US-Eastern:20261215T083000\r\nSUMMARY:Producer Price Index\r\nEND:VEVENT'),[{date:'2026-12-15',time:'08:30 ET',source:'BLS',name:'Producer Price Index'}])
})
test('MAXI Bot uses the watchlist, limits responses to available sources and handles outages',()=>{
 const list=sources({quotes:{assets:[{symbol:'BTC',name:'Bitcoin',change24h:1,priceUsd:101},{symbol:'SOL',name:'Solana',change24h:-2,priceUsd:50}]},watch:{symbols:['SOL']},news:{items:[{url:'javascript:alert(1)',title:'fake'}]}})
 assert.equal(select('price of BTC',list)[0].symbol,'BTC')
 assert.equal(select('Biggest losers',list)[0].symbol,'SOL')
 assert.equal(select('my watchlist',list).length,1)
 assert.equal(list.news.length,0)
 assert.match(briefing(list),/SOL/)
 assert.match(briefing(sources()),/unavailable/)
})

import {guide} from '../shift/guide.js'
test('MAXI Bot distinguishes watching from broadcasting, gated tools from public pages, and questions from actions',()=>{
 assert.equal(guide('Who’s live?',false).live,true)
 assert.equal(guide('How do I go live?',true).url,'/creator-studio/')
 assert.equal(guide('Find work',false).url,'/district/#jobs')
 assert.equal(guide('What are handshakes?',false).url,'hands')
 assert.equal(guide('Show my portfolio',false).url,'clock')
 assert.equal(guide('Show my portfolio',true).url,'#money')
 assert.equal(guide('Live BTC price',true),null)
 assert.equal(guide('What are the economic releases?',true),null)
})
test('MAXI Bot keeps coin queries on topic and never substitutes other headlines for a missing match',()=>{
 const list=sources({quotes:{assets:[{symbol:'BTC',name:'Bitcoin',priceUsd:20,change24h:4},{symbol:'SOL',name:'Solana',priceUsd:10,change24h:-2}]},news:{items:[{title:'New jobs today',url:'https://example.org'}]}})
 for(const q of ['How is BTC doing','Bitcoin today','Whats up with bitcoin'])assert.equal(select(q,list)[0].symbol,'BTC')
 assert.equal(select('show me SOL',list)[0].symbol,'SOL')
 assert.deepEqual(select('BTC news today',list),[])
 assert.deepEqual(select('who is on my watchlist',list),[])
 assert.deepEqual(select('random unrecognized input',list),[])
})
test('MAXI Bot sends hosts to Studio and does not let general help override the topic',()=>{
 for(const q of ['How do I start streaming?', 'Help me set up a stream','How can I host a live stream?', 'Start broadcasting']){
  assert.equal(guide(q,false).url,'/creator-studio/')
 }
 assert.equal(guide('Who is streaming?',true).live,true)
 assert.equal(guide('Help me open my inbox',true).url,'/inbox')
 assert.equal(guide('Help me with my profile',false).url,'/profile')
 assert.equal(guide('Help me find my missions',true).url,'#progressHQ')
})
