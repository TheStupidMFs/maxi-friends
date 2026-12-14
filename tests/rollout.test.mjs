import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = f => readFileSync(new URL('../.github/workflows/'+f+'.yml',import.meta.url),'utf8')
test('shared pool changes select both production workflows and checks precede publish',()=>{
  const pages=read('pages'),worker=read('deploy-maxi-friends-backend')
  assert.match(worker,/paths:[\s\S]*"markets\/pools.js"/)
  assert.doesNotMatch(pages,/paths:/)
  for(const [script,publish] of [[pages,'actions/deploy-pages'],[worker,'wrangler deploy']]){
    const check=script.indexOf('node --test tests/*.mjs')
    assert.ok(check>0 && check<script.indexOf(publish))
    assert.doesNotMatch(script,/continue-on-error|always\(\)/)
  }
  assert.match(read('regression'),/pull_request:/)
})
