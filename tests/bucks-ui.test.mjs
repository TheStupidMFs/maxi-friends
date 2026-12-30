import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=readFileSync(new URL('../bucks/market.js',import.meta.url),'utf8')
test('Gift form supports custom amounts, use all, a one-Buck balance and fresh confirmations',async()=>{
 const nodes=new Map()
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{focus(){},replaceChildren(){},querySelectorAll(){return []},
   querySelector(){return null},showModal(){this.open=true},close(){this.open=false}})
  return nodes.get(id)
 }
 $('gift').elements={handle:{value:'@editor'},amount:$('gift-amount')}
 const sent=[],event={preventDefault(){},target:$('gift')}
 let balance=2500,lookups=0
 async function api(path,body){
  assert.equal(path,'/shift/bucks')
  if(!body)return {available:balance,balance,day:'2026-12-30',history:[],canShare:true}
  if(body.action==='lookup')return {person:{id:2,handle:'editor'},requestId:'review'+(++lookups)}
  assert.equal(body.action,'give')
  sent.push(body)
  balance-=body.amount
 }
 runInNewContext(source,{window:{MF:{token:()=>1,api,esc:String}},document:{getElementById:$},
   FormData:class {constructor(form){this.get=k=>form.elements[k].value}},location:{search:''},
   URLSearchParams,CustomEvent:class{},dispatchEvent(){},addEventListener(){}})
 await new Promise(resolve=>setImmediate(resolve))
 const send=$('send'),value=$('gift-amount')
 assert.equal(send.disabled,false)
 send.onclick()
 assert.match($('step').innerHTML,/inputmode="numeric"/)
 $('all-bucks').onclick()
 assert.equal(value.value,'2500')
 for(const invalid of ['2501','-1','0','1.5','']){
  value.value=invalid
  await $('gift').onsubmit(event)
  assert.equal(lookups,0)
 }
 value.value='2499'
 await $('gift').onsubmit(event)
 assert.equal(sent.length,0)
 assert.match($('step').innerHTML,/@editor/)
 await Promise.all([$('confirm').onclick(),$('confirm').onclick()])
 assert.equal(sent.length,1)
 assert.equal(send.disabled,false)
 send.onclick()
 $('all-bucks').onclick()
 assert.equal(value.value,'1')
 await $('gift').onsubmit(event)
 await $('confirm').onclick()
 assert.deepEqual(sent.map(x=>[x.requestId,x.recipient,x.amount,x.confirm]),[['review1',2,2499,true],['review2',2,1,true]])
 assert.equal(send.disabled,true)
})
