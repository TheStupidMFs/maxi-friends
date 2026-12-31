import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guestWelcome,setupActivities} from '../guest-floor.js'

test('Play points directly at the full Maximalist start page for every visitor',()=>{
 assert.doesNotMatch(guestWelcome,/sign in|join|data-bell|warm-up|mf-warm/i)
 const link=guestWelcome.match(/<a class="roof-feature"([^>]*)>([\s\S]*?)<\/a>/)
 assert.ok(link)
 assert.match(link[1],/href="\/maximalist\/"/)
 assert.doesNotMatch(link[1],/hidden|target=|onclick=|aria-haspopup/)
 assert.match(link[2],/>Maximalist<.*>Play</)
})

test('Shuffle cycles through market and score dialogs and returns to the same native game link',()=>{
 const cards=Array.from(guestWelcome.matchAll(/<(?:a|button) class="roof-feature"[^>]*data-spot="(\w+)"[^>]*>/g),
  ([tag,spot])=>({dataset:{spot},hidden:tag.includes('hidden')}))
 const shuffle={}
 const picker={
  dataset:{spot:'pad'},
  querySelectorAll:key=>key==='.roof-feature'?cards:[],
  querySelector:key=>key==='.roof-shuffle'?shuffle:cards.find(c=>key==='[data-spot="'+c.dataset.spot+'"]')
 }
 setupActivities({querySelector:key=>key==='.roof-pick'?picker:null},null,()=>true)
 const shown=()=>cards.filter(c=>!c.hidden).map(c=>c.dataset.spot)
 assert.deepEqual(shown(),['pad'])
 assert.equal(cards[0].onclick,undefined)
 for(const expected of ['coin','cup','pad']){
  shuffle.onclick()
  assert.deepEqual(shown(),[expected])
  assert.equal(picker.dataset.spot,expected)
  assert.equal(typeof cards.find(c=>!c.hidden).onclick,expected==='pad'?'undefined':'function')
 }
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

test('The game start screen and room renderer use the same Fooly art as the timeline',async()=>{
 const {readFile}=await import('node:fs/promises')
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8')
 const [start,room]=await Promise.all([read('maximalist/index.html'),read('maximalist/room.js')])
 const image=guestWelcome.match(/<img class="roof-fooly" src="([^"]+)"/)?.[1]
 assert.ok(image)
 assert.ok(start.includes('class="host" src="'+image+'"'))
 assert.ok(start.includes('rel="preload" href="'+image+'"'))
 assert.ok(room.includes("hero.src='"+image+"'"))
 const png=await readFile(new URL('..'+image,import.meta.url))
 assert.equal(png.subarray(1,4).toString(),'PNG')
})
