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
