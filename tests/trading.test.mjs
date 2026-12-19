import test from 'node:test'
import assert from 'node:assert/strict'
import {buckets,timeline} from '../markets/chart-data.js'
import {bars} from '../markets/tks-data.js'
test('TKS trades on candle boundaries remain in their own interval and currency',()=>{
 const swaps=[{time:60000,price:5,volume:2,side:'Buy'},{time:119999,price:6,volume:3,side:'Sell'},{time:120000,price:7,volume:1,side:'Buy'}]
 const groups=buckets(swaps,60000)
 assert.deepEqual(groups.get(60000),swaps.slice(0,2))
 assert.deepEqual(groups.get(120000),[swaps[2]])
 const prices=timeline(bars(swaps,60000),60000,true)
 assert.deepEqual(prices.map(p=>[p.time,p.open,p.close]),[[60,5,6],[120,7,7]])
})
test('TradingView spacing can insert whitespace without inventing prices',()=>{
 const p=[60000,240000].map(timestamp=>({timestamp,open:1,close:2,high:3,low:1}))
 assert.deepEqual(timeline(p,60000,true).map(t=>t.time),[60,240])
 const full=timeline(p,60000,false)
 assert.deepEqual(full.slice(1,3),[{time:120},{time:180}])
 assert.equal(full.at(-1).value,2)
})
