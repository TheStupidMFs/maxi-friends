import test from 'node:test'
import assert from 'node:assert/strict'
import {priceGeometry,priceView} from '../markets/price-view.js'

const a={timestamp:10000,price:120}
const b={timestamp:11000,price:121}
const c={timestamp:15000,price:119}

test('Market preview uses actual time intervals, including gaps',()=>{
 const {x,y,top,bottom,line}=priceGeometry([a,b,c])
 assert.deepEqual([a,b,c].map(x),[0,20,100])
 assert.ok(y(b)<y(a)&&y(a)<y(c))
 assert.ok(top>b.price&&bottom<c.price)
 assert.equal(line.split(' ').length,3)
})

test('Flat prices remain legible and missing or out-of-order samples never draw',()=>{
 const flat=priceGeometry([a,{...b,price:a.price}])
 assert.ok(Math.abs(flat.y(a)-50)<.001)
 for(const values of [[],null,[a],[a,a],[b,a],[a,null],[a,{...b,price:0}],
   [a,{...b,price:Infinity}],[a,{...b,timestamp:NaN}],[a,{...b,price:'121'}]]){
  assert.equal(priceGeometry(values),null)
 }
})

test('The chart does not request prices when the dashboard is absent',()=>{
 const desk=priceView({priceHistory:()=>assert.fail('unexpected history request')})
 desk.refresh(null,'SOL')
 desk.update()
})
