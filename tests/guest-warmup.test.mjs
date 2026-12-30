import {test} from 'node:test'
import assert from 'node:assert/strict'
import {warmups,playWarmup,guestWelcome} from '../guest-floor.js'

test('The guest welcome lets visitors play without an account or a ranked submission',()=>{
 assert.doesNotMatch(guestWelcome,/sign in|join|data-bell/i)
 assert.equal(new Set(warmups.map(q=>q[0])).size,warmups.length)
 const values=new Map()
 const node=()=>({children:[],dataset:{},setAttribute(){},append(el){this.children.push(el)},
   replaceChildren(...els){this.children=els},focus(){}})
 globalThis.document={createElement:node,createTextNode:text=>text}
 globalThis.sessionStorage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}
 try{
  for(const outcome of ['hit','miss']){
   for(const [question,answer,alternate,explanation] of warmups){
    const actions=node(),heading=node(),stage=node()
    stage.querySelector=selector=>selector==='h2'?heading:actions
    playWarmup({querySelector:()=>stage})
    assert.equal(heading.textContent,question)
    assert.notEqual(answer,alternate)
    assert.deepEqual(actions.children.map(el=>el.textContent).sort(),[answer,alternate].sort())
    actions.children.find(el=>el.textContent===(outcome==='hit'?answer:alternate)).onclick()
    assert.equal(stage.dataset.outcome,outcome)
    assert.equal(heading.children[1],explanation)
    assert.ok(actions.innerHTML.includes('/maximalist/#scores'))
    for(const button of actions.children)button.onclick()
    assert.equal(stage.dataset.outcome,outcome)
   }
  }
  assert.deepEqual([...values],[['maxi.warmup','0']])
 }finally{delete globalThis.document;delete globalThis.sessionStorage}
})

import {collectCrew,visibleCrew} from '../rooftop-people.js'
import {period} from '../rooftop/panorama.js'

test('The rooftop follows the visitor’s morning, afternoon and night',()=>{
 assert.deepEqual([0,4,5,11,12,17,18,23].map(period),[2,2,0,0,1,1,2,2])
 assert.match(guestWelcome,/Fooly wearing a black MAXI shirt/)
})

test('The crew filters combine public posts and profiles once per creator',()=>{
 const crew=collectCrew([
  {employeeId:1,author:'Max',body:'A $SOL chart'},
  {employeeId:1,author:'Max',body:'Join the livestream'},
  {employeeId:0,author:'N/A',body:'gaming'},
  {employeeId:3,author:'',body:'gaming'}
 ],[
  {id:1,name:'Max',skills:['Branding'],avatar:'javascript:alert(1)'},
  {id:2,name:'Sky',headline:'Podcast host',avatar:'/profile/avatar/public?employeeId=2'},
  {id:'../',name:'Invalid'}
 ])
 assert.deepEqual(crew.map(person=>person.id),[1,2])
 assert.deepEqual([...crew[0].topics],['Markets','Streaming','Branding'])
 assert.equal(crew[0].avatar,undefined)
 assert.deepEqual([...crew[1].topics],['Podcasts'])
 assert.match(crew[1].avatar,/^https:.*employeeId=2$/)
})

test('Signed-in discovery respects the viewer’s feed and only enriches eligible authors',()=>{
 const posts=[
  {employeeId:7,author:'Me',body:'Gaming'},
  {employeeId:8,author:'Also me',mine:true},
  {employeeId:9,author:'Team',teamId:3},
  {employeeId:10,author:'Hidden',visibility:'private'},
  {employeeId:11,author:'Author',body:'Charts',visibility:'public'},
  {employeeId:11,author:'Author',body:'Streaming',teamId:3},
  {employeeId:12,author:'Another',body:'Live'},
 ]
 const directory=[7,8,9,10,11,13].map(id=>({id,name:'Person '+id,headline:'Podcast host'}))
 const crew=visibleCrew(posts,directory,7)
 assert.deepEqual(crew.map(p=>p.id),[11,12])
 assert.deepEqual([...crew[0].topics],['Markets','Podcasts'])
 assert.deepEqual([...crew[1].topics],['Streaming'])
 assert.deepEqual(visibleCrew([],directory,7),[])
})
