import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './shift-fixture.js'
import {shift} from '../backend/shift.js'
const brand={name:'Ramen Radio',category:'Podcast',description:'Noodle news',url:'https://example.org',cta:'Listen',key:'keyabc',published:true}
test('Only opted-in public brands appear, with verified character names and no private fields',async()=>{
 const {call,DB}=fixture()
 await call(1,'business',brand)
 assert.deepEqual((await call(0,'collection')).cards,[])
 await call(1,'business',{...brand,gallery:true,character:'Fake',highlight:'Episode 1'})
 const {cards:[c]}=await call(0,'collection?q=Ramen')
 assert.equal(c.character,'MF #1')
 assert.equal(c.highlight,'Episode 1')
 assert.equal(c.cta,'Listen')
 assert.doesNotMatch(JSON.stringify(c),/wallet|license|keyabc|mint|balance|attendance|employee_number|Fake/)
 assert.equal((await call(0,'collection?q=other')).cards.length,0)
 assert.equal((await call(1,'member')).licenses[0].store.gallery,c.id)
 await call(1,'business',{...brand,gallery:true,name:'Renamed'})
 assert.equal((await call(0,'collection?brand='+c.id)).cards[0].name,'Renamed')
 DB.db.exec('UPDATE employees SET is_public=0')
 assert.equal((await call(0,'collection?brand='+c.id)).cards.length,0)
 DB.db.exec('UPDATE employees SET is_public=1')
 await call(1,'business',{...brand,gallery:true,published:false})
 assert.equal((await call(0,'collection?brand='+c.id)).cards.length,0)
 await call(1,'business',{...brand,gallery:true})
 assert.notEqual((await call(0,'collection')).cards[0].id,c.id)
 await call(1,'business',{...brand,gallery:false})
 assert.equal((await call(0,'collection')).cards.length,0)
})
test('Transfer removes access to prior links and publication requires fresh consent',async()=>{
 const {call,state}=fixture()
 await assert.rejects(call(2,'business',{...brand,gallery:true}),{status:403})
 await call(1,'business',{...brand,gallery:true})
 const id=(await call(0,'collection')).cards[0].id
 state.owner='wallet-two'
 assert.equal((await call(0,'collection')).cards.length,0)
 await call(2,'business',{...brand,name:'New brand',gallery:true})
 assert.equal((await call(0,'collection?brand='+id)).cards.length,0)
 assert.equal((await call(0,'collection')).cards[0].host,'Rene')
 await call(2,'business',{key:brand.key,remove:true})
 assert.equal((await call(0,'collection')).cards.length,0)
 await assert.rejects(call(0,'collection?brand=abc'),{status:400})
})
test('Failed ownership checks hide cards, and signed-in blocks are respected',async()=>{
 const {DB,call}=fixture()
 await call(1,'business',{...brand,gallery:true})
 const fetchCards=()=>shift(new Request('https://example.org',{headers:{Authorization:'Bearer account'}}),
  new URL('https://example.org/shift/collection'),{DB},{},{json:d=>d,securityRateLimit(){},requireSession:()=>({employee_id:2}),ownedNfts(){throw Error('Unavailable')}})
 const result=await fetchCards()
 assert.equal(result.partial,true)
 assert.deepEqual(result.cards,[])
 DB.db.exec("INSERT INTO world_social VALUES(1,2,'block')")
 assert.equal((await fetchCards()).partial,false)
})
