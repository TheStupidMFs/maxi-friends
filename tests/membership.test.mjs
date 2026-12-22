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

test('Membership leads Manage in the desktop sidebar and grouped menu',async()=>{
 const nav=await readFile(new URL('../network.js',import.meta.url),'utf8')
 const menu=await readFile(new URL('../mobile.js',import.meta.url),'utf8')
 assert.ok(nav.includes("['My Membership','/membership/',icons.Membership]"))
 const sidebar=nav.split('extra.innerHTML=')[1]
 const manage=sidebar.split('>Manage</div>')[1]
 assert.ok(manage.match(/item\([^)]+\)/)?.[0]==="item('Membership','/membership/','My Membership')")
 assert.ok(sidebar.split('>Connect</div>')[0].includes("item('Watchlist','/markets/?watchlist=1')"))
 assert.match(menu,/\['Manage','[^']+',\['\/membership\/','\/billing\/'/)
 assert.match(menu,/\['Discover','[^']+',\[[^\]]*'\/markets\/\?watchlist=1'/)
 const html=await readFile(new URL('../membership/index.html',import.meta.url),'utf8')
 assert.match(html,/account-guard.js/)
 assert.match(html,/My Membership/)
})
