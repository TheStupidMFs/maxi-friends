import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
const root=new URL('../',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')
const routes=read('network.js').split('const destinations=[')[1].split('\n  ]')[0]
const links=[...routes.matchAll(/\['([^']+)','(\/[^']*)'/g)].map(m=>m.slice(1))
test('Internal menu destinations have a page and a unique link',()=>{
 assert.ok(links.length>=36)
 assert.equal(new Set(links.map(([,href])=>href)).size,links.length)
 for(const [label,href] of links){
  const path=new URL(href,'https://maxifriends.com').pathname.slice(1).replace(/\/?$/,'/')
  assert.ok(existsSync(new URL('.'+(path==='/'?'/':'/'+path)+'index.html',root)),label)
 }
})
test('Recording, branding and streaming each have a distinct entry and a return menu',()=>{
 const menu=new Map(links)
 for(const [label,path] of [['Brand tools','/studio/'],['MAXI Studio','/studio/record/'],['Go live','/creator-studio/']]){
  assert.equal(menu.get(label),path)
  const page=read(path.slice(1)+'index.html')
  assert.match(page,/network\.js/)
  if(path.startsWith('/studio/'))assert.match(page,/<button[^>]*data-more/)
 }
})
test('Each menu destination is assigned to one section or shortcut',()=>{
 const source=read('mobile.js')
 const groups=source.split('const groups=[')[1].split('function extra(')[0]
 assert.deepEqual([...groups.matchAll(/^\s*\['([A-Z][a-z]+)',/gm)].map(m=>m[1]),['Discover','Connect','Create','Manage'])
 const paths=[...groups.matchAll(/'(\/[^']*)'/g)].map(m=>m[1])
 const assigned=[...paths,'/profile','/inbox','/alerts','/support/','/terms/','/privacy/']
 assert.equal(new Set(assigned).size,assigned.length)
 assert.deepEqual(assigned.sort(),[...links.map(([,url])=>url),'/seasons/#markets','/seasons/#store','/shift/#bank'].sort())
})
