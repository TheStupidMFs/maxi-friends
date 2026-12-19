import test from 'node:test'
import assert from 'node:assert/strict'
import {candleAxis,aggregate,windowFor,postTime} from '../markets/chart-tools.js'

test('grouping candles preserves first open, last close, extremes, volume and gaps',()=>{
  const points=[{timestamp:100,open:5,high:7,low:3,close:4,price:4,volume:2},
    {timestamp:110,open:4,high:6,low:1,close:6,price:6,volume:5},
    {timestamp:180,open:3,high:4,low:2,close:4,price:4,volume:1}]
  const rows=aggregate(points,20)
  assert.deepEqual(rows,[{timestamp:100,open:5,high:7,low:1,close:6,price:6,volume:7},points[2]])
  assert.equal(points[0].volume,2)
  assert.deepEqual(aggregate([],20),[])
})
test('pan stays inside available dates and keeps a price visible in sparse ranges',()=>{
  const points=[1,9,98]
  for(let start=-20;start<140;start+=2){
    const left=windowFor(100,20,start,points)
    assert.ok(left>=0&&left<=80)
    assert.ok(points.some(t=>t>=left&&t<=left+20))
  }
  assert.equal(windowFor(100,100,90,points),0)
})
test('Floor posts align on the chart across UTC and local timestamps',()=>{
  const t=Date.UTC(2026,11,19,1,15)
  for(const value of [t,'2026-12-19 01:15:00','2026-12-19T01:15:00Z','2026-12-18T17:15:00-08:00'])
    assert.equal(postTime(value),t)
  assert.ok(Number.isNaN(postTime('invalid')))
})

test('compact spacing keeps timestamps reversible across long gaps and zoom',()=>{
  const points=[100,110,250,320,330,580].map(timestamp=>({timestamp}))
  const axis=candleAxis(points,10,1,0)
  assert.deepEqual(axis.visible,points)
  points.forEach(({timestamp},i)=>assert.equal(axis.fraction(timestamp),(i+.5)/6))
  const zoom=candleAxis(points,10,2,.5)
  assert.deepEqual(zoom.visible,points.slice(3))
  for(const a of [axis,zoom])for(const t of [95,100,115,250,329,470,580,585]){
    assert.ok(Math.abs(a.timeAt(a.fraction(t))-t)<1e-8)
  }
})
test('a lone candle stays centered and preserves its original time',()=>{
  const axis=candleAxis([{timestamp:60}],15,1,0)
  assert.equal(axis.fraction(60),.5)
  assert.equal(axis.timeAt(.5),60)
})
