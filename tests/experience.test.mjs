import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('Shared search initializes after the sidebar on application pages',()=>{
 for(const route of ['', 'profile/', 'calendar/', 'wallet/', 'desk/', 'shift/', 'studio/', 'studio/record/', 'markets/', 'district/', 'membership/', 'live/', 'c/stuck/', 'c/token/']){
  const s=read(route+'index.html')
  assert.ok(s.includes('/experience.css?'),route)
  assert.ok(s.indexOf('/wayfind.js?')>=0 && s.indexOf('/experience.js?')>s.indexOf('/wayfind.js?'),route)
  assert.equal(s.split('/experience.js?').length,2)
 }
})
test('Creator workspaces share a consistent order and layout controls are present',()=>{
 const studio=read('studio/index.html'),record=read('studio/record/app.js')
 for(const source of [studio,record]){
  const nav=source.match(/<nav[^>]*>(.*?)<\/nav>/s)[1]
  const labels=[...nav.matchAll(/>([^<>]+)<\/(?:a|button)>/g)].map(m=>m[1])
  assert.deepEqual(labels,['Create','Record','Library','Brand kit','Planner','Insights','Media kit'])
 }
 for(const k of ['undo','redo','align','typeSize','saveLayout','openLayout','layoutInput'])assert.ok(studio.includes('id="'+k+'"'))
})
test('The search dialog does not write search results or chat content to persistent storage',()=>{
 const source=read('experience.js')
 assert.doesNotMatch(source,/localStorage\.setItem|sessionStorage\.setItem|\.innerHTML\s*=/)
})
