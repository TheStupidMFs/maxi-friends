import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8')
const network = read('network.js')
const mobile = read('mobile.js')
const css = read('network.css')

test('The Me shortcuts stay outside the hidden navigation and share the available width',()=>{
 const footer = network.split('menu.innerHTML=')[1].split('const xLink')[0]
 assert.match(footer,/<\/nav>\s*<div class="gs-menu"/)
 assert.match(footer,/data-gs="pulse".*<span>Community Pulse<\/span>/)
 assert.match(footer,/data-gs="mine".*<span>My activity<\/span>/)
 assert.doesNotMatch(mobile,/group\.append\(menu\.querySelector\(['"]\.gs-menu/)
 assert.doesNotMatch(css,/\.gs-menu button::?before/)
 assert.match(css,/\.gs-menu\{[^}]*repeat\(auto-fit,minmax\(/)
 assert.match(css,/\.gs-menu>\.gs-actions\{display:contents/)
 assert.match(css,/\.gs-menu button\{[^}]*overflow-wrap:anywhere/)
})

test('A parser-blocking Network script waits for Gather before dropping shortcuts',()=>{
 const check = network.slice(network.indexOf('function checkGather'),network.indexOf('// Keep guest sign-in'))
 for(const readyState of ['loading','interactive']){
  for(const hasGather of [true,false]){
   const document = Object.assign(new EventTarget(),{readyState})
   let removed = false
   const menu = {querySelector:()=>({remove:()=>{removed=true}})}
   document.querySelector = selector => selector.includes('/gather.js') && hasGather && document.readyState!=='loading'
   runInNewContext(check,{document,menu})
   if(readyState==='loading'){
    assert.equal(removed,false)
    document.readyState='interactive'
    document.dispatchEvent(new Event('DOMContentLoaded'))
   }
   assert.equal(removed,!hasGather)
  }
 }
})

test('Shortcut search supports Enter, restores both actions on Escape and hides nonmatches',()=>{
 const code = mobile.slice(mobile.indexOf('const searchItems='),mobile.indexOf("const host=$('main:is(#desk"))
 const search = new EventTarget(), result = {}, clicked = []
 const items = ['Community Pulse','My activity','Membership'].map(textContent=>({
  textContent,dataset:{},closest:()=>null,click:()=>clicked.push(textContent)
 }))
 const row = {querySelector:()=>items.slice(0,2).find(item=>!item.hidden)}
 const menu = Object.assign(new EventTarget(),{
  classList:{toggle(){}},
  querySelectorAll:selector=>selector.includes('.gs-menu button')?items:[row]
 })
 runInNewContext(code,{menu,search,result,account:false,accountResult:{},Event})
 search.addEventListener('input',search.oninput)
 const type = text => {search.value=text;search.dispatchEvent(new Event('input'))}
 const key = key => search.dispatchEvent(Object.assign(new Event('keydown'),{key}))
 type('membership')
 assert.equal(row.hidden,true)
 type('my activity')
 assert.equal(row.hidden,false)
 assert.equal(items[0].hidden,true)
 key('Enter')
 assert.deepEqual(clicked,['My activity'])
 type('unknown tool')
 assert.match(result.textContent,/No matches/)
 key('Escape')
 assert.equal(search.value,'')
 assert.equal(row.hidden,false)
 assert.ok(items.every(item=>!item.hidden))
})
