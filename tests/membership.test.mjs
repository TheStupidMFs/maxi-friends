import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {getMembership} from '../membership/tiers.js'

test('Membership counts unique licenses and changes designs only at holder thresholds',()=>{
 for(const [count,level] of [[0,0],[1,1],[2,1],[3,2],[4,2],[5,3],[9,3],[10,4],[23,4]]){
  const licenses=Array.from({length:count},(_,i)=>({key:'nft-'+i}))
  assert.deepEqual(getMembership({licenses:licenses.concat(licenses)}),{count,level})
 }
 assert.throws(()=>getMembership({}))
 assert.throws(()=>getMembership({licenses:[{}]}))
})

test('Membership is available directly after profile in the account menu and before watchlist in the sidebar',async()=>{
 const nav=await readFile(new URL('../network.js',import.meta.url),'utf8')
 assert.match(nav,/\['My profile'.*\n\s*\['My Membership','\/membership\/'/)
 assert.match(nav,/extra.innerHTML=item\('Membership','\/membership\/','My Membership'\)\+\s*item\('Watchlist'/)
 const html=await readFile(new URL('../membership/index.html',import.meta.url),'utf8')
 assert.match(html,/account-guard.js/)
 assert.match(html,/My Membership/)
})
