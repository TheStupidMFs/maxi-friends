import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source = readFileSync(new URL('../together.js',import.meta.url),'utf8')
function element(tag) {
  return {
    tag, children:[], classList:{add(){}},
    append(...items) { this.children.push(...items) },
    setAttribute(key,value) { this[key]=value },
    get pathname() { return this.href },
    querySelector(selector) {
      return this.children.find(n=>n.className?.split(' ').includes(selector.slice(1)))
    }
  }
}

test('Arcade links directly to Maximalist in either sidebar without changing the mobile dock',()=>{
  for (const [pathname,active] of [['/','The Floor'],['/bucks/','MAXI Bucks'],['/maximalist/','Arcade']]) {
    const side=element('aside'),dock=element('nav')
    const anchor={after:nav=>side.append(nav)}
    const child=side.querySelector.bind(side)
    side.querySelector=s=>s==='.primary-nav,.mx-links'?anchor:child(s)
    const document={
      readyState:'complete',head:element('head'),createElement:element,createElementNS:(_,tag)=>element(tag),
      addEventListener(){},querySelector:s=>s==='.mf-bottom'?dock:null,
      querySelectorAll:s=>s==='.sidebar,.mx-side'?[side]:[]
    }
    let remount
    runInNewContext(source,{document,location:{pathname},window:{},URLSearchParams,
      addEventListener(){},setInterval(){},requestAnimationFrame:fn=>fn(),
      MutationObserver:class {constructor(fn){remount=fn} observe(){}}
    })
    remount()
    assert.equal(side.children.length,1)
    const items=side.children[0].children
    const links=items.filter(a=>a.href==='/maximalist/')
    assert.equal(links.length,1)
    const [arcade]=links
    assert.equal(arcade.tag,'a')
    assert.equal(arcade.title,'Arcade')
    assert.equal(arcade['aria-label'],'Arcade')
    assert.ok(arcade.children[0].children[0].d)
    assert.equal(arcade.children[1].textContent,'Arcade')
    assert.equal(items.find(a=>a['aria-current']==='page').title,active)
    assert.deepEqual(dock.children.map(a=>a.children[1].textContent),['Home','Markets','Create','Network','Me'])
  }
})
