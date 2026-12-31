import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {themeChoice,themeFor} from '../appearance.js'

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')

test('the website starts light even on a dark device until a visitor opts in',()=>{
  for(const value of [null,undefined,'night','day','prototype','',42]){
    assert.equal(themeChoice(value),'light')
    assert.equal(themeFor(themeChoice(value),true),'light')
  }
})

test('only System follows device changes, including a change back to light',()=>{
  for(const preference of ['light','dark','system']){
    assert.equal(themeChoice(preference),preference)
    assert.deepEqual([false,true,false].map(dark=>themeFor(preference,dark)),
      preference==='system'?['light','dark','light']:[preference,preference,preference])
  }
})

test('Markets and Floor share one guest-accessible theme separate from rooftop art',()=>{
  for(const file of ['index.html','markets/index.html'])assert.match(source(file),/src="\/wayfind\.js/)
  assert.match(source('wayfind.js'),/import\(['"]\/appearance\.js/)
  const ui=source('appearance.js')
  assert.match(ui,/\.mf-menu/)
  assert.match(ui,/prefers-color-scheme: dark/)
  assert.match(ui,/localStorage\.setItem\(key,choice\)/)
  assert.doesNotMatch(ui,/employee\.session|\.roof-|fetch\(/)
  assert.doesNotMatch(source('appearance.css'),/filter:\s*invert|\.roof-home/)
})

test('chart follows appearance changes and releases its listener on teardown',()=>{
  const chart=source('markets/trading.js')
  assert.match(chart,/chart\.applyOptions\(/)
  assert.match(chart,/addEventListener\('maxi:theme',applyTheme\)/)
  assert.match(chart,/removeEventListener\('maxi:theme',applyTheme\)/)
})
