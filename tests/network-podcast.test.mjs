import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
const shared = read('together.js')
const mobile = read('mobile.js')

test('Network offers a direct route to the studio and keeps Create and Me shortcuts',()=>{
  assert.match(read('district/index.html'),/<a class="net-podcast" href="\/studio\/record\/">[\s\S]*?Start a podcast\s*<\/a>/)
  assert.ok(shared.includes("['Start a podcast','/studio/record/','Podcast']"))
  assert.ok(shared.includes("['Podcast','/studio/record/']"))
})

function element() {
  return {
    classList:{toggle(){}}, append(){},
    setAttribute(k,v){this[k]=v},
    removeAttribute(k){delete this[k]},
    get pathname(){return this.href}
  }
}

test('Podcast stays under Network on desktop and after mobile refresh, without taking over My Brand',()=>{
  const actions = shared.slice(shared.indexOf('const one='),shared.indexOf('const offerURL='))
  const refresh = mobile.slice(mobile.indexOf('function active(){'),mobile.indexOf('let lastPending='))
  const current = links => Array.from(links).filter(a=>a['aria-current']==='page').map(a=>a.href)
  for(const pathname of ['/studio/record/','/studio/record','/studio/']) {
    const document={createElement:element,createElementNS:element}
    const context={document,location:{pathname},create(){},$:()=>null,URLSearchParams}
    const {side,dock}=runInNewContext(actions+`
      ({side:sidebarGroups.flatMap(([,list])=>list.map(item=>action(item))),
        dock:mobilePages.map(item=>action(item,true))})`,context)
    const brand = pathname==='/studio/'
    assert.ok(!side.some(a=>a.href==='/studio/record/'))
    assert.deepEqual(current(side),brand?['/studio/']:['/district/'])
    assert.deepEqual(current(dock),brand?[]:['/district/'])
    document.querySelectorAll=()=>dock.filter(a=>a.href)
    runInNewContext(refresh+'\nactive()',context)
    assert.deepEqual(current(dock),brand?[]:['/district/'])
  }
})
