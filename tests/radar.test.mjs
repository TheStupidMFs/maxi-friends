import test from 'node:test'
import assert from 'node:assert/strict'
import {leaders,summarize} from '../backend/radar.js'
test('Leaderboard reader bounds the sample and handles chunks, escapes and excluded records',async()=>{
 const values=Array.from({length:101},(_,i)=>({ethAddress:'0x'+i.toString(16).padStart(40,'0'),displayName:'"}{',windowPerformances:[['allTime',{pnl:i===99?-1:10}],['month',{pnl:i}]]}))
 const data=JSON.stringify({leaderboardRows:values})
 const stream=new ReadableStream({start(c){
  for(let i=0;i<data.length;i+=29)c.enqueue(new TextEncoder().encode(data.slice(i,i+29)))
  c.close()
 }})
 const sample=await leaders(stream)
 assert.deepEqual(sample.map(x=>x.month),[98,97,96,95,94])
 await assert.rejects(leaders(new Response('{"leaderboardRows":[]}').body))
})
test('Radar sums open exposure by side and skips missing liquidation estimates',()=>{
 const account=(szi,positionValue,liquidationPx)=>({assetPositions:[{position:{coin:'SOL',szi,positionValue,liquidationPx}}]})
 assert.deepEqual(summarize([account('1','100',null),account(-2,200,'140'),account(0,0,1)]),[{coin:'SOL',long:100,short:200,levels:[{price:140,value:200}]}])
})

test('Positioning compares unique accounts at opposite ends of monthly P&L',async()=>{
 const leaderboardRows=Array.from({length:100},(_,i)=>({
  ethAddress:'0x'+Math.max(1,i).toString(16).padStart(40,'0'),
  windowPerformances:[['month',{pnl:i-50}],['allTime',{pnl:i===99?-5:100}]]
 }))
 const {winners,laggards}=await leaders(new Response(JSON.stringify({leaderboardRows})).body,true)
 assert.deepEqual(winners.map(x=>x.month),[48,47,46,45,44])
 assert.deepEqual(laggards.map(x=>x.month),[-49,-48,-47,-46,-45])
})

import {compareGroups} from '../markets/positioning.js'
test('Long share is weighted by dollars and absent exposure never becomes a short',()=>{
 const [aggregate,btc,eth]=compareGroups({items:[{coin:'BTC',long:30,short:70},{coin:'ETH',long:900,short:0}],laggards:{items:[{coin:'BTC',long:20,short:5}]}})
 assert.equal(aggregate.x,93)
 assert.equal(btc.gap,50)
 assert.equal(btc.opposite,true)
 assert.equal(eth.gap,null)
 assert.equal(eth.opposite,false)
 assert.equal(compareGroups({items:[]})[0].gap,null)
})
