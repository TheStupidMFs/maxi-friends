import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

test('guest redirection retains the requested page through repeated shell updates',()=>{
  const script=readFileSync(new URL('../guest-mode.js',import.meta.url),'utf8')
  const pending=new Map(), destinations=[]
  let update
  runInNewContext(script,{
    location:{pathname:'/inbox',search:'?thread=8',hash:'#latest'},
    window:{location:{replace:href=>destinations.push(href)}},
    document:{addEventListener(){},getElementById(){},body:{classList:{toggle(){}}}},
    localStorage:{getItem:()=>null},
    sessionStorage:{getItem:k=>pending.get(k),setItem:(k,v)=>pending.set(k,v)},
    MutationObserver:class{constructor(fn){update=fn}observe(){}}
  })
  for(let i=0;i<8;i++)update()
  assert.deepEqual(destinations,['/'])
  assert.equal(pending.get('maxi.auth.return'),'/inbox?thread=8#latest')
  assert.equal(pending.get('maxi.guest.signin'),'1')
})
