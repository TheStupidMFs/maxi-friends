import test from 'node:test'
import assert from 'node:assert/strict'
import {address,bars,liveLine,readDay,solPools} from '../markets/tks-data.js'
const sol='So11111111111111111111111111111111111111112'
const mint='E3jahqz3Gk3Tc5wzwjzNxGUw2Rs3ZyVkXLwaCtsepump'
const pool='64KY59RnFSD4pbEKwHTJkxgUba7dv8Dza5MdxZMYwFxT'
const pools=solPools({[pool]:[mint,sol],other:[sol,mint]},mint)
function record(){
  const b=Buffer.alloc(167)
  b.writeUInt32LE(1797382479,10)
  b[142]=17
  b.writeBigInt64LE(854474880000n,143)
  b.writeBigInt64LE(-131326162n,151)
  b.writeDoubleLE(1.5453127260099738e-7,159)
  return b
}
test('TKS restricts pool discovery to the exact SOL pair and handles reverse order',()=>{
  assert.equal(pools.size,1)
  assert.equal(pools.get(pool),0)
  assert.equal(solPools({[pool]:[sol,mint]},mint).get(pool),1)
  assert.equal(solPools({[pool]:[pool,mint]},mint).size,0)
  assert.equal(address(mint+'/'),false)
  const b=record()
  const a=liveLine(b.toString('base64'),0),r=liveLine(b.toString('base64'),1)
  assert.equal(a.side,'Sell')
  assert.equal(r.side,'Buy')
  assert.equal(a.volume,0.131326162)
  assert.equal(r.price,1/a.price)
  b[142]=35
  assert.equal(liveLine(b.toString('base64'),0).fee,'Creator')
})
test('SSE and history rows have identical ids and data, invalid references rejected',()=>{
  function part(name,row){
    const b=Buffer.alloc(name.length+9)
    b[0]=name.length
    b.write(name,1)
    b.writeUInt32LE(row.length,name.length+1)
    b.writeUInt32LE(row.length,name.length+5)
    return Buffer.concat([b,row])
  }
  const b=record(),tx=Buffer.alloc(76)
  tx.writeUInt32LE(1797382479,8)
  const entry=Buffer.concat([Buffer.alloc(14),b.subarray(142)])
  const day=()=>Uint8Array.from(Buffer.concat([part('txs',tx),part('addresses',Buffer.alloc(32)),part(pool,entry)])).buffer
  assert.deepEqual(readDay(day(),pools),[liveLine(b.toString('base64'),0)])
  entry[6]=1
  assert.throws(()=>readDay(day(),pools))
  assert.throws(()=>readDay(day().slice(0,-1),pools))
  assert.deepEqual(readDay(new ArrayBuffer(0),pools),[])
})
test('sparse TKS candles preserve gaps, extrema and volume',()=>{
  const points=bars([5,3,7,6,1].map((price,i)=>({price,time:i===4?99:i,volume:1})),10)
  assert.equal(points.length,2)
  assert.deepEqual(points[0],{timestamp:0,open:5,low:3,high:7,close:6,price:6,volume:4})
  assert.equal(points[1].timestamp,90)
})
