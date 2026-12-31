import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {activateMarketRow} from '../markets/markets.js'
import {connect} from '../markets/tks.js'

const mint='So11111111111111111111111111111111111111112'
const url='https://maxifriends.com/markets/?dex=solana%3A'+mint

function clickRow({container='#asset-list > tr',control='td',selection=null,link=true,...event}={}){
  const opened=[]
  const row={
    querySelector:selector=>link&&selector.includes('/markets/?dex=')?{href:url,click:()=>opened.push(url)}:null,
    ownerDocument:{getSelection:()=>selection}
  }
  const target={closest:selector=>selector.split(', ').find(s=>s===container)?row:selector.split(', ').includes(control)?{}:null}
  activateMarketRow({button:0,target,...event})
  return opened
}

test('search, watchlist, discover and whale results follow the actual mint link',()=>{
  for(const container of ['#asset-list > tr','#dex-results > article','.sd-list > article','.cw-list > article','.cw-feed > article']){
    assert.deepEqual(clickRow({container}),[url])
  }
  assert.deepEqual(clickRow({link:false}),[])
  assert.deepEqual(clickRow({container:'.news > article'}),[])
})

test('buttons, keyboard-accessible links, expanded details and text selection retain native behavior',()=>{
  for(const control of ['a','button','details','input','select','label','textarea','[role="button"]','[role="link"]']){
    assert.deepEqual(clickRow({control}),[])
  }
  for(const event of [{defaultPrevented:true},{altKey:true},{button:2}]){
    assert.deepEqual(clickRow(event),[])
  }
  for(const intersects of [true,false]){
    const selection={rangeCount:1,isCollapsed:false,getRangeAt:()=>({intersectsNode:()=>intersects})}
    assert.deepEqual(clickRow({selection}),intersects?[]:[url])
  }
})

test('modified clicks open the same chart once in a separate browsing context',t=>{
  const open=t.mock.fn()
  globalThis.window={open}
  t.after(()=>{delete globalThis.window})
  for(const event of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{button:1}]){
    const preventDefault=t.mock.fn()
    assert.deepEqual(clickRow({...event,preventDefault}),[])
    assert.equal(preventDefault.mock.callCount(),1)
  }
  assert.equal(open.mock.callCount(),4)
  for(const call of open.mock.calls)assert.deepEqual(call.arguments,[url,'_blank','noopener'])
})

test('compact checker labels describe the action before a report is available',()=>{
  const source=readFileSync(new URL('../markets/markets.js',import.meta.url),'utf8')
  assert.match(source,/class="rc-quick"[^>]*>Rug check<\/button>/)
})

test('late TKS coverage leaves the standard chart visible unless explicitly requested',t=>{
  const streams=[]
  class Observer {observe(){}}
  const env={
    MutationObserver:Observer,ResizeObserver:Observer,
    EventSource:class {constructor(){streams.push(this)}close(){}},
    location:new URL(url),window:{addEventListener(){}},
    document:{createElement:()=>({
      firstChild:{},append(){},after(){},setAttribute(){},addEventListener(){},
      querySelector:()=>({value:'',setAttribute(){}}),querySelectorAll:()=>[]
    })}
  }
  Object.assign(globalThis,env)
  t.after(()=>{for(const key of Object.keys(env))delete globalThis[key]})
  t.mock.method(globalThis,'setTimeout',()=>0)
  for(const view of ['','overview','advanced','tks']){
    location.search=view?'?view='+view:''
    const state={}
    const node={dataset:{},querySelector:()=>({after(){}}),classList:{
      contains:()=>false,toggle:(name,enabled)=>{state[name]=enabled}
    }}
    streams.length=0
    connect(node,mint)
    streams[0].onmessage({data:JSON.stringify({whitelist:{[mint]:'SOL'}})})
    assert.equal(state['tk-active'],view==='tks',view)
    assert.equal(streams.length,view==='tks'?2:1,view)
  }
})
