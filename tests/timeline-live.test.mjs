import test from 'node:test'
import assert from 'node:assert/strict'
import {attachPreview} from '../live/timeline.js'

function fixture(t, loading) {
  const calls = [], images = []
  const channel = {uid:'a'.repeat(32), displayName:'Creator'}
  const cover = {replaceChildren(...nodes) { this.nodes = nodes }}
  const label = {}
  const button = {
    hidden:false, setAttribute(name,value) { this[name] = value },
    querySelector(s) { return s === '.maxi-live-still' ? cover : label }
  }
  const slot = {
    hidden:true, nodes:[],
    replaceChildren(...nodes) { this.nodes = nodes },
    querySelector() { return null }
  }
  const host = {querySelector(s){ return s === '.maxi-live-play' ? button : slot }}
  const stage = {isConnected:true, querySelector(){ return host }}
  let observe
  const doc = Object.assign(new EventTarget(), {hidden:false, createElement:tag=>({tag})})
  const mocks = {
    location:{pathname:'/'}, window:new EventTarget(), document:doc,
    Image:class {constructor(){ images.push(this) } removeAttribute(){this.src = ''}},
    IntersectionObserver:class {
      constructor(fn){observe = fn}
      observe(element){assert.equal(element,host)}
      disconnect(){}
    }
  }
  t.after(()=>preview.dispose())
  for(const [name,value] of Object.entries(mocks)){
    const saved = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(saved)Object.defineProperty(globalThis,name,saved);else delete globalThis[name]})
  }
  const player = {source:()=>true,trackPlayer(frame,item){calls.push([frame,item])}}
  const preview = attachPreview(stage,channel,'https://example.org',loading || (()=>player))
  const show = visible => observe([{isIntersecting:visible,intersectionRatio:Number(visible)}])
  return {show,preview,images,slot,button,channel,calls,doc,player,cover}
}

test('only a deliberate tap loads protected playback, scrolling off or hiding tears it down',async t=>{
  const {show,preview,images,button,channel,calls,doc,slot,cover} = fixture(t)
  assert.equal(images.length,0)
  show(true)
  assert.equal(new URL(images[0].src).searchParams.get('input'),channel.uid)
  images[0].onload()
  assert.equal(cover.nodes[0],images[0])
  assert.equal(calls.length,0)
  assert.equal(slot.nodes.length,0)
  await Promise.all([button.onclick(),button.onclick()])
  assert.equal(calls.length,1)
  assert.equal(calls[0][0].src,undefined)
  assert.equal(calls[0][1],channel)
  assert.equal(preview.playing,true)
  show(false)
  assert.equal(slot.nodes.length,0)
  assert.equal(preview.playing,false)
  show(true)
  assert.equal(calls.length,1)
  await button.onclick()
  assert.equal(calls.length,2)
  assert.notEqual(calls[0][0],calls[1][0])
  doc.hidden=true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(slot.nodes.length,0)
  assert.equal(button.hidden,false)
  preview.dispose()
  assert.equal(button.onclick,null)
})

test('a delayed import cannot start playback after a scroll or channel replacement',async t=>{
  const lazy = Promise.withResolvers()
  const {button,show,calls,player,preview} = fixture(t,()=>lazy.promise)
  show(true)
  const attempt = button.onclick()
  show(false)
  show(true)
  preview.dispose()
  lazy.resolve(player)
  await attempt
  assert.equal(calls.length,0)
})

test('unavailable preview or player retains the full channel destination',async t=>{
  const {button,images,show,slot,channel} = fixture(t,async()=>{throw Error()})
  show(true)
  images[0].onerror()
  await button.onclick()
  assert.equal(slot.nodes[0].href,'/live/?channel='+channel.uid)
})
