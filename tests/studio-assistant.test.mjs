import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {cues,shortlist,cutSheet,mountClips} from '../studio/clips.js'

test('subtitle clips use supplied times and keep unrelated passages separate',()=>{
 const srt='1\r\n00:00:04,010 --> 00:00:09,200\r\nHow do you start a podcast?\r\n\r\n2\r\n00:00:09,220 --> 00:00:15,000\r\nPick one topic.\r\n\r\n3\r\n00:02:10,010 --> 00:02:13,000\r\nA different story.'
 const picks=shortlist(srt,15)
 assert.equal(picks.length,2)
 assert.equal(picks[0].timing,'00:04 – 00:15')
 assert.equal(picks[0].caption,'How do you start a podcast? Pick one topic.')
 assert.equal(picks[0].hook,'How do you start a podcast?')
 assert.equal(picks[1].timing,'02:10 – 02:13')
 const vtt='WEBVTT\n\nintro\n01:23:40.000 --> 01:23:42.100 align:start\n<v Ann>We made a show.</v>\n\n01:23:42.100 --> 01:23:45.000\nWe made a show.'
 assert.deepEqual(cues(vtt),[{start:5020,end:5025,text:'We made a show.',count:4}])
 assert.equal(shortlist(vtt)[0].timing,'01:23:40 – 01:23:45')
})

test('notes give reading estimates and time markers stay attached to their own text',()=>{
 const notes=shortlist('What makes people keep watching? We tried a shorter intro.')
 assert.equal(notes[0].timing,'Notes · ~4s read')
 const source='[0:10] How did you win your first client?\n00:28\nThrough a referral.\n01:45 Two editors helped.\n03:00 A guest came.\n04:10 Back home.'
 const short=shortlist(source,15)
 assert.equal(short.length,3)
 assert.equal(short[0].timing,'Start 00:10')
 assert.equal(short[0].caption,short[0].hook)
 assert.match(shortlist(source,30)[0].text,/Through a referral\./)
 assert.equal(shortlist('Start now.\nStart now.\nStart now.').length,1)
 assert.ok(shortlist('参加ありがとうございます。')[0].text)
})

test('bounded local clips reject broken times, never call a model and export only the requested notes',t=>{
 t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected network request'))
 for(const src of [null,'    ','1'.repeat(140001),'01:20 --> 00:05\nInvalid','Test\n'.repeat(6001)])assert.throws(()=>cues(src))
 assert.throws(()=>shortlist('Test',-1))
 const [first]=shortlist('00:05 '+'Sample '.repeat(180)+'\n03:05 Unselected passage.')
 assert.ok(first.hook.length<=64&&first.caption.length<=800)
 first.hook='New headline'
 first.caption='Edited draft'
 const text=cutSheet([first])
 assert.match(text,/New headline\nCaption\nEdited draft/)
 assert.doesNotMatch(text,/Unselected passage/)
})

test('Clip desk keeps edits across picks, uses explicit handoffs and clears the transcript on exit',async t=>{
 const html=await readFile(new URL('../studio/index.html',import.meta.url),'utf8')
 class Element{
  children=[]
  value=''
  append(el){this.children.push(el)}
  replaceChildren(){this.children=[]}
  get firstChild(){return this.children[0]}
  setAttribute(){}
  scrollIntoView(){}
  focus(){}
 }
 const nodes=new Map([...html.matchAll(/id="(clip-[^"]+)"/g)].map(m=>[m[1],new Element()]))
 const node=s=>nodes.get('clip-'+s)
 const events={},calls=[]
 const globals={document:{getElementById:id=>nodes.get(id),createElement:()=>new Element()},addEventListener:(key,fn)=>events[key]=fn}
 for(const [k,v] of Object.entries(globals)){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,k)
  Object.defineProperty(globalThis,k,{value:v,configurable:true})
  t.after(()=>descriptor?Object.defineProperty(globalThis,k,descriptor):delete globalThis[k])
 }
 mountClips({check(){},premium:true,design:(...v)=>calls.push(v),plan:v=>calls.push(v)})
 node('length').value='30'
 node('demo').onclick()
 const picks=node('picks').children
 assert.equal(picks.length,3)
 node('hook').value='My hook'
 node('caption').value='<b>My caption</b>'
 node('caption').oninput()
 picks[1].onclick()
 picks[0].onclick()
 assert.equal(node('hook').value,'My hook')
 assert.equal(calls.length,0)
 node('art').onclick()
 node('plan').onclick()
 assert.deepEqual(calls,[['My hook','<b>My caption</b>'],'<b>My caption</b>'])
 events.pagehide()
 assert.equal(node('source').value,'')
 assert.equal(node('caption').value,'')
 assert.equal(node('excerpt').textContent,'')
 assert.equal(node('picks').children.length,0)
})
