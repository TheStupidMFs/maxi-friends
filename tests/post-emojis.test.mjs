import test from 'node:test'
import assert from 'node:assert/strict'
import {emojis,insertEmoji} from '../post-emojis.js'

const rocket=String.fromCodePoint(0x1f680)
test('composer categories offer distinct, named choices and search across groups',()=>{
 const all=['Top','Crypto','Faces','Hands','More'].flatMap(group=>emojis(group))
 assert.ok(all.length>150)
 assert.equal(new Set(all.map(item=>item.text)).size,all.length)
 for(const {text,name} of all){
  assert.ok(name.length>0)
  assert.match(text,/^\p{Extended_Pictographic}\uFE0F?$/u)
 }
 assert.equal(emojis('Faces','  RoCKeT ')[0].text,rocket)
 assert.equal(emojis('Top','chart bullish')[0].name,'Chart up')
 assert.equal(emojis('Top','podcast')[0].name,'Microphone')
 assert.equal(emojis('Hands',rocket)[0].name,'Rocket')
 assert.deepEqual(emojis('Top','unmatched-query'),[])
})

function composer(value,start=value.length,end=start){
 return {value,maxLength:800,selectionStart:start,selectionEnd:end,isConnected:true,events:[],
  setRangeText(text,from,to,mode){
   assert.equal(mode,'end')
   this.value=this.value.slice(0,from)+text+this.value.slice(to)
   this.selectionStart=this.selectionEnd=from+text.length
  },
  dispatchEvent(event){this.events.push(event)}
 }
}

test('choosing an emoji replaces only selected text, then typing continues after it',t=>{
 const original=globalThis.InputEvent
 globalThis.InputEvent=class extends Event{
  constructor(type,init){super(type,init);this.data=init.data;this.inputType=init.inputType}
 }
 t.after(()=>{if(original)globalThis.InputEvent=original;else delete globalThis.InputEvent})
 const field=composer('We launch today',3,9)
 assert.ok(insertEmoji(field,rocket))
 assert.equal(field.value,'We '+rocket+' today')
 assert.equal(field.selectionStart,5)
 assert.equal(field.selectionEnd,5)
 assert.equal(field.events.length,1)
 const [event]=field.events
 assert.equal(event.type,'input')
 assert.ok(event.bubbles&&event.composed)
 assert.equal(event.data,rocket)
 assert.equal(event.inputType,'insertText')
 assert.ok(insertEmoji(field,rocket))
 assert.equal(field.value,'We '+rocket+rocket+' today')
 const full=composer('x'.repeat(800),798,800)
 assert.ok(insertEmoji(full,rocket))
 assert.equal(full.value.length,800)
 assert.equal(full.selectionEnd,800)
})

test('the picker refuses overflowing, disabled, read-only or detached drafts without changing them',()=>{
 for(const state of [{},{disabled:true},{readOnly:true},{isConnected:false}]){
  const value=Object.keys(state).length?'Draft':'x'.repeat(799)
  const field=Object.assign(composer(value),state)
  assert.equal(insertEmoji(field,rocket),false)
  assert.equal(field.value,value)
  assert.equal(field.selectionStart,value.length)
  assert.deepEqual(field.events,[])
 }
})
