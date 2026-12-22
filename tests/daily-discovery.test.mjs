import test from 'node:test'
import assert from 'node:assert/strict'
import {mission,sinceVisit,matchPost} from '../moments/discovery.js'

test('Daily brief honors role, progress and watchlist without marking tasks done',()=>{
 const brief={people:[{name:'A',id:2}],tasks:[],jobs:[{title:'Designer'}]}
 assert.equal(mission(brief,'Builder').title,'Open role · Designer')
 assert.equal(mission(brief,'Creator').url,'/people/2')
 assert.equal(mission(brief,'Market watcher',true).url,'/markets/?watchlist=1')
 assert.deepEqual(brief.tasks,[])
 brief.tasks=['work','connect','work']
 assert.equal(mission(brief,'Builder').done,2)
 assert.equal(mission(brief,'Builder').url,'/markets/')
 brief.tasks.push('learn')
 assert.equal(mission(brief).url,'/shift/#progressHQ')
 assert.equal(mission({people:[{name:'X',id:'../'}]},'Creator').url,'/district/')
})
test('Pulse counts only dated updates in a returning member’s visit window',()=>{
 const rows=[[1,2,3,1],[1,2,3,2],[1,2,3,3],['live']]
 assert.deepEqual(sinceVisit(rows,1,1,2),[rows[1]])
 for(const v of [0,NaN,Infinity,4])assert.deepEqual(sinceVisit(rows,1,v,2),[])
 assert.deepEqual(sinceVisit(rows,null,1,2),[])
})
test('My mix prefers exact watched tickers, followed creators and then matching topics',()=>{
 const rank=(body,follow)=>matchPost(body,new Set(['SOL']),'Builder',false,true,follow)
 assert.equal(rank('$SOLANA').score,0)
 assert.equal(rank('$sol!').reason,'Watchlist · $SOL')
 assert.ok(rank('$SOL').score>rank('launch',true).score)
 assert.ok(rank('hello',true).score>rank('launch').score)
 assert.equal(rank('hello').reason,'')
})
