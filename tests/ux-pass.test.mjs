import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {recapFor} from '../moments/catch-up.js'
import {themeFor} from '../appearance.js'
import {runInNewContext} from 'node:vm'

const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const now=Date.parse('2026-12-31T20:00Z')
const post={id:21,employeeId:9,author:'Nico',body:'Friday show',createdAt:now-10000}
const prior=now-100000
test('recap stays quiet for first visits, old news and visitors without an account',()=>{
 const first=recapFor([post],100,0,now)
 assert.equal(first.cursor,post.createdAt)
 assert.equal(first.post,undefined)
 assert.equal(recapFor([post],100,first.cursor,now).post,undefined)
 for(const id of [null,0,undefined,-1])assert.equal(recapFor([post],id,prior,now).post,undefined)
})
test('only recent public posts from other members can surface',()=>{
 for(const changes of [{id:-1},{employeeId:100},{private:true},{isPrivate:true},{isPublic:false},{audience:'team'},{visibility:'followers'},{teamId:1},{body:' '},{mine:true},{createdAt:now+1000},{createdAt:now-49*3600000},{createdAt:'bad date'}]){
  assert.deepEqual(recapFor([{...post,...changes}],100,1,now),{cursor:0})
 }
})
test('a followed creator outranks active threads, which outrank recency',()=>{
 const recent={...post,id:22,createdAt:now-1}
 const thread={...post,commentCount:3}
 const followed={...post,id:11,following:1,createdAt:'2026-12-31 19:59:45'}
 assert.equal(recapFor([recent,thread],100,prior,now).post,thread)
 const result=recapFor([thread,followed,recent],100,prior,now)
 assert.equal(result.post,followed)
 assert.equal(result.cursor,recent.createdAt)
})
test('first paint matches runtime preference on direct links',()=>{
 for(const path of ['','studio/','live/','calendar/','shop/','markets/','support/','district/','profile/','alerts/','inbox/']){
  const page=source(path+'index.html')
  assert.equal(page.match(/data-mf-palette/g)?.length,1)
  const preamble=page.match(/<script>(try\{const m=localStorage[^<]+)<\/script>/)?.[1]
  assert.ok(preamble)
  for(const m of ['system','dark','light',null,'bad'])for(const matches of [true,false]){
   const dataset={}
   runInNewContext(preamble,{localStorage:{getItem:()=>m},document:{documentElement:{dataset}},matchMedia:()=>({matches})})
   assert.equal(dataset.maxiTheme,themeFor(m,matches))
  }
 }
})
test('calendar preserves viewer channel separately from hosting a show',()=>{
 assert.match(source('live-platform.js'),/scheduled\?[^\n]+save-show/)
 assert.match(source('live-platform.js'),/session!==MF.token\(\)/)
 assert.match(source('daily-plans.js'),/channel:type==='Stream'\?channel:undefined/)
 assert.match(source('account-pages.js'),/View channel','\/live\/\?channel='\+encodeURIComponent\(x.channel\)/)
})
test('crew labels and supporting text meet both surface thresholds',()=>{
 const css=source('appearance.css')
 const light=css.slice(css.indexOf(':root {'),css.indexOf('}',css.indexOf(':root {')))
 const dark=css.slice(css.indexOf('--mf-page: #0b1321'),css.indexOf('}',css.indexOf('--mf-page: #0b1321')))
 const value=(block,name)=>block.match(new RegExp('--mf-'+name+': *(#[0-9a-f]{6})'))?.[1]
 const lum=hex=>hex.slice(1).match(/../g).map(h=>parseInt(h,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],.05)
 for(const palette of [light,dark])for(const on of ['surface','page','raised'])for(const ink of ['title','caption','action']){
  const base=lum(value(palette,on)),text=lum(value(palette,ink))
  assert.ok(Math.max(text/base,base/text)>=4.5,ink+' on '+on)
 }
})
test('desktop avatar and fallback shell retain accessible controls',()=>{
 const app=source('assets/index-D9xLRch6.js')
 assert.match(app,/top-profile`,"aria-label":"My profile"/)
 const page=source('404.html')
 assert.ok(page.indexOf('maxi.appearance.v1')>0 && page.indexOf('maxi.appearance.v1')<page.indexOf('/appearance.css'))
 assert.match(page,/mfRoute/)
 assert.match(page,/\/profile-studio\.js/)
})
