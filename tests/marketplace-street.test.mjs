import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const midnight=Date.parse('2026-12-31T08:00:00Z')

async function street(tasks=[],member=''){
 const nodes={},calls=[]
 const $=id=>nodes[id]??={showModal(){this.open=true}}
 let now=midnight-1000,onResume,copied
 const api=async(...args)=>{calls.push(args);return {tasks,now}}
 runInNewContext(source('bucks/street.js'),{
  Date:class extends Date{static now(){return now}},
  window:{MF:{api,token:()=>member}},
  document:{getElementById:$,addEventListener(type,handler){if(type==='visibilitychange')onResume=handler}},
  navigator:{clipboard:{writeText:async s=>{copied=s}}},
  setTimeout(){},clearTimeout(){}
 })
 await new Promise(resolve=>setImmediate(resolve))
 return {$,calls,resume(t){now=t;onResume()},clipboard:()=>copied}
}

test('a guest can copy the daily prompt for free and gets a new one at Pacific midnight',async()=>{
 const {$,calls,resume,clipboard}=await street()
 assert.equal($('board').hidden,true)
 assert.equal($('daily-drop').hidden,false)
 const today=$('drop-name').textContent
 $('daily-drop').onclick()
 assert.equal($('drop-title').textContent,today)
 assert.ok($('drop-body').textContent.length>30)
 await $('copy-prompt').onclick()
 assert.equal(clipboard(),$('drop-body').textContent)
 resume(midnight-1)
 assert.equal($('drop-name').textContent,today)
 resume(midnight)
 assert.notEqual($('drop-name').textContent,today)
 assert.deepEqual(calls,[['/seasons/tasks']])
})

test('the board shows only open, unexpired bounties and includes prize boosts',async()=>{
 const {$,calls,resume}=await street([
  {state:'open',title:'Later',reward:20,due:midnight+120000},
  {state:'refunded',title:'Closed',reward:5,due:midnight+1},
  {state:'open',title:'Too late',reward:25,due:midnight-1001},
  {state:'open',title:'First',reward:100,bonus:20,due:midnight+60000}
 ],'member')
 assert.equal($('board-text').textContent,'First')
 assert.equal($('board-title').textContent,'120 Buck bounty')
 assert.equal($('board-go').textContent,'2m left')
 assert.equal($('next-bounty').hidden,false)
 $('next-bounty').onclick()
 assert.equal($('board-text').textContent,'Later')
 resume(midnight+60000)
 assert.equal($('next-bounty').hidden,true)
 assert.equal($('board-go').textContent,'1m left')
 resume(midnight+120000)
 assert.equal($('board').hidden,true)
 assert.deepEqual(calls,[['/seasons/tasks']])
})

test('guest previews match the official shop prices, titles and kit contents',()=>{
 const backend=source('backend/buck-shop.js'),shop=source('bucks/shop.js')
 const packs=runInNewContext(backend.slice(backend.indexOf('const packs='),backend.indexOf('const fail='))+'\npacks')
 const {demo,samples}=runInNewContext(shop.slice(shop.indexOf('const demo='),shop.indexOf('const sample='))+'\n;({demo,samples})')
 assert.equal(demo.length,packs.length)
 for(const [id,title,price,description,content] of packs){
  const g=demo.find(item=>item.id===id)
  assert.deepEqual([g.title,g.price,g.description],[title,price,description])
  assert.ok(content.includes(samples[id].replace(/^Day 2 · /,'')))
  assert.ok(!shop.includes(content))
 }
})
