import test from 'node:test'
import assert from 'node:assert/strict'
import {compareReports,reportHTML} from '../markets/token-risk.js'
const fixture={
  mint:'So11111111111111111111111111111111111111112',score:10,level:'good',
  riskCount:0,risks:[],pools:[],poolCount:1,poolIds:["poolA"],networks:2,liquidity:5000,
  fetchedAt:'2026-12-19T01:00:00.000Z'
}
test('Shows independent context, timestamps, raw address and limitations alongside the score',()=>{
  const html=reportHTML(fixture)
  for(const detail of ['Lower risk','Higher means more risk',fixture.mint,'2 networks','Links alone don’t prove shared ownership','Retrieved','10 minutes','Unknown','Incomplete','cannot predict'])assert.ok(html.includes(detail),detail)
  assert.doesNotMatch(html,/guaranteed safe|no risk|0% locked/i)
})
test('Missing flags or grades do not get a green label and provider strings never become markup',()=>{
  for(const data of [{riskCount:1,risks:[{name:'Conflicting data',level:'danger'}]},{riskCount:null},{score:null},{score:-2},{score:120},{level:null}]){
    const html=reportHTML({...fixture,...data})
    assert.doesNotMatch(html,/Lower risk/)
    assert.match(html,/data-tone="unknown"/)
  }
  const nasty='<img src=x onerror=alert(1)>'
  const html=reportHTML({...fixture,name:nasty,symbol:nasty,level:'danger',score:70,riskCount:1,
    risks:[{name:nasty,value:nasty,description:nasty}],pools:[{name:nasty,lockedPct:0}]})
  assert.doesNotMatch(html,/<img/)
  assert.match(html,/&lt;img/)
  assert.match(html,/LP locked 0%/)
})
test('Changes require same mint, newer fetch and comparable figures',()=>{
  const update={...fixture,score:12,liquidity:3500,fetchedAt:'2026-12-19T01:01:10.000Z'}
  assert.match(compareReports(update,fixture),/10 to 12.*fell 30%/)
  assert.equal(compareReports(fixture,update),'')
  assert.equal(compareReports({...update,mint:'other'},fixture),'')
  assert.equal(compareReports(update,update),'')
  for(const data of [{liquidity:null},{poolIds:['poolB']},{poolIds:null},{poolIds:[]}])assert.doesNotMatch(compareReports({...update,...data},fixture),/liquidity/)
})

test('never rounds fractional locks to completely locked or unlocked',()=>{
  const html=reportHTML({...fixture,pools:[{name:'One',lockedPct:99.999},{name:'Two',lockedPct:.001}]})
  assert.match(html,/LP locked &gt;99.99%/)
  assert.match(html,/LP locked &lt;0.01%/)
  assert.doesNotMatch(html,/LP locked (100|0)%/)
})

test('shows both holder totals without naming wallet owners',()=>{
  const html=reportHTML({...fixture,topHolderCount:20,topHolderPct:78.729,knownPoolPct:26.108,topExPoolPct:52.621})
  for(const value of ['78.73%','26.11%','52.62%','excluding known pools'])assert.ok(html.includes(value))
})

test('malformed tab history cannot generate changes or break a new report',()=>{
  const older={...fixture,risks:{},liquidity:'100',freezeAuthority:'false'}
  const later={...fixture,score:11,freezeAuthority:true,fetchedAt:'2026-12-20T01:00:00Z'}
  assert.equal(compareReports(later,older),'')
  assert.match(reportHTML(later,older),/freeze authority can stop transfers/)
})

test('incomplete or conflicting scores cannot produce a score delta',()=>{
  const later={...fixture,score:34,level:'warning',fetchedAt:'2026-12-20T01:00:00Z'}
  for(const data of [{riskCount:null},{level:null},{score:92},{risks:[{level:'danger'}]}]){
    assert.equal(compareReports(later,{...fixture,...data}),'')
    assert.equal(compareReports({...later,level:'good',...data},fixture),'')
  }
})
