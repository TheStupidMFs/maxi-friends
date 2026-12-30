import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {addIntroductions,starters} from '../profile-intro.js'

test('Suggestions use profile details without assuming availability or inventing a match',()=>{
 const founder=starters({name:'Alex',headline:'Founder',services:true})
 assert.equal(founder[0].key,'founder')
 assert.match(founder[0].description,/Hey Alex!/)
 assert.ok(!founder.some(item=>item.key==='work'))
 assert.ok(starters({services:true,open:true}).some(item=>item.key==='work'))
 const creator=starters({name:'Artist',style:{working:'Album',feature:{title:'Debut'}},match:{shared:['design']}})
 assert.deepEqual(creator.slice(0,3).map(item=>item.key),['common','now','feature'])
 const fallback=starters({name:'<img src=x>',style:{working:'https://example.com'}})
 assert.ok(fallback.length>=3)
 for(const item of [...creator,...founder,...fallback]){
  assert.doesNotMatch(item.description,/img|https:/)
  assert.ok(item.title.length<=80&&item.description.length<=350)
 }
})

function profile(t,guest=false,hash=''){
 const requests=[],storage=new Map(),next={},write={},line={},title={},description={},status={},submit={},recipient={}
 let current=true
 const form={elements:{title,description},querySelector:s=>({button:submit,output:status,'.ps-recipient':recipient})[s]}
 const el={open:false,isConnected:true,querySelector:()=>form,close(){this.open=false}}
 const dialog=()=>{el.open=true;return el}
 const page={querySelector:s=>({
  '.profile-identity h1':{textContent:'Alex'},'.profile-identity .headline':{textContent:'Founder'},
  '.profile-identity .handle':{textContent:'@alex'}
 })[s]}
 const card={setAttribute(){},querySelector:s=>({'.ps-next':next,'.ps-write':write,p:line,a:{focus(){}}})[s]}
 const login=t.mock.fn()
 const globals={
  document:{createElement:()=>card},location:{pathname:'/people/2/',search:'',hash},
  window:{MF:{token:()=>guest?null:'test',api:(path,body)=>{requests.push({path,body});return Promise.resolve()},login}},
  sessionStorage:{setItem:(k,v)=>storage.set(k,v)},history:{replaceState(){}},requestAnimationFrame:fn=>fn()
 }
 for(const [key,value] of Object.entries(globals)){
  const before=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>before?Object.defineProperty(globalThis,key,before):delete globalThis[key])
 }
 addIntroductions({page,details:{after(){}},dialog,data:{owner:2},valid:()=>current,services:false})
 return {el,card,requests,login,storage,line,description,recipient,write,next,leave:()=>{current=false},send:()=>form.onsubmit({preventDefault(){}})}
}

test('Guest selection survives sign-in as a preset only, with no message sent',t=>{
 const guest=profile(t,true)
 const original=guest.line.textContent
 guest.next.onclick()
 assert.notEqual(guest.line.textContent,original)
 guest.write.onclick()
 assert.equal(guest.login.mock.callCount(),1)
 const back=guest.storage.get('maxi.auth.return')
 assert.equal(back,'/people/2/#intro-first')
 assert.equal(guest.el.open,false)
 assert.deepEqual(guest.requests,[])
 const member=profile(t,false,new URL(back,'https://example.org').hash)
 assert.equal(member.el.open,true)
 assert.equal(member.description.value,guest.line.textContent)
 assert.deepEqual(member.requests,[])
})
test('Opening an introduction only drafts it and explicit submission uses the edited text once',async t=>{
 const p=profile(t)
 p.write.onclick()
 assert.equal(p.recipient.textContent,'To Alex · @alex')
 assert.deepEqual(p.requests,[])
 p.description.value='  '
 await p.send()
 assert.deepEqual(p.requests,[])
 p.description.value='Do you want to collaborate?'
 await Promise.all([p.send(),p.send()])
 assert.deepEqual(p.requests,[{path:'/district/pitch',body:{peer:2,kind:'Collaboration',title:'How you got started',description:p.description.value}}])
 assert.equal(p.el.open,false)
 assert.match(p.card.innerHTML,/Introduction sent/)
})
test('A change of profile or session invalidates an open draft',async t=>{
 const p=profile(t)
 p.write.onclick()
 p.leave()
 await p.send()
 assert.deepEqual(p.requests,[])
})

test('Long skill names survive a save and excessive length fails instead of cutting a word',()=>{
 const source=readFileSync(new URL('../backend/worker.js',import.meta.url),'utf8')
 const skills=runInNewContext(source.slice(source.indexOf('function discoverySkills('),source.indexOf('function discoveryRow('))+';discoverySkills',{httpError:(code,message)=>new Error(message)})
 const name='Creative Director & Brand Manager'
 assert.deepEqual([...skills(name+', Art, Art')],[name,'Art'])
 assert.equal(skills(Array.from({length:10},(_,i)=>'tag'+i)).length,8)
 assert.throws(()=>skills('x'.repeat(81)),/80 characters/)
})
