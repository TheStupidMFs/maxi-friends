import test from 'node:test'
import assert from 'node:assert/strict'
import {markets,returns,checkLevels} from '../markets/metrics.js'
test('Perp rows retain metadata alignment and exclude incomplete and delisted markets',()=>{
 const q={markPx:'12',prevDayPx:'10',funding:'-0.00001',dayNtlVlm:'99',openInterest:'15'}
 const meta={universe:[{name:'OLD',isDelisted:true},{name:'ABC'},{name:'EMPTY'},{name:'ZZ'}]}
 const result=markets([meta,[q,q,{...q,funding:null},{...q,dayNtlVlm:'123',prevDayPx:'0',funding:'0'}]])
 assert.deepEqual(result.map(r=>r.name),['ZZ','ABC'])
 assert.equal(result[0].change,null)
 assert.equal(result[1].oi,180)
 assert.equal(result[1].funding,-0.001)
 assert.equal(Math.round(result[1].change),20)
 assert.throws(()=>markets([meta,[q]]))
})
test('Compare uses aligned completed candles and rejects gaps or unrelated contracts',()=>{
 const series=['BTC','SOL'].map((s,i)=>[1,2,3,4,5].map(k=>({s,i:'1h',T:k*3600000-1,c:String(i?1:k)})))
 const read=()=>returns(series,['BTC','SOL'],'1h',4*3600000,4*3600000)
 assert.deepEqual(read().at(-1).values,[300,0])
 series[1][1].s='ETH'
 assert.throws(read)
})
test('Alerts check only newer observed marks, trigger once at equality and skip absent quotes',()=>{
 const levels=[{name:'BTC',target:20,above:true,created:10},{name:'BTC',target:20,above:false,created:10},{name:'SOL',target:2,above:false,created:10}]
 const q=[{name:'BTC',price:20}]
 assert.deepEqual(checkLevels(levels,q,9),levels)
 const next=checkLevels(levels,q,11)
 assert.deepEqual(next.map(l=>l.hit),[11,11,undefined])
 assert.deepEqual(checkLevels(next,q,12),next)
})
