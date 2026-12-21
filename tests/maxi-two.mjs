import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {Script} from 'node:vm'

const file = path => new URL('../'+path,import.meta.url)
const read = path => readFileSync(file(path),'utf8')

test('MAXI 2 entry points have one shared theme and one navigation initializer',()=>{
  for (const page of ['', 'markets/', 'live/', 'district/', 'profile/', 'alerts/', 'inbox/', 'desk/', 'membership/', 'merch/', 'c/stuck/', 'c/token/']) {
    const html=read(page+'index.html')
    for(const asset of ['theme.css','shell.js']) assert.equal(html.split('/v2/'+asset).length,2,page+asset)
  }
  new Script(read('v2/shell.js'))
  for(const asset of ['print.webp','garments.webp','head.ttf','OFL.txt']) assert.ok(statSync(file('v2/'+asset)).size>0)
})

test('shop preview and release management load a consistent studio module version',()=>{
  const imports = (path, name) => {
    const match=read('merch/'+path).match(new RegExp(name+'[.]js[?]v=([a-zA-Z0-9_-]+)'))
    assert.ok(match,path)
    return match[1]
  }
  assert.equal(imports('collection.js','studio'),imports('commerce.js','studio'))
  assert.equal(imports('collection.js','commerce'),imports('studio.js','commerce'))
})
