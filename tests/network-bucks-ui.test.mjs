import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {isBucksAmount,rewardLabel,sendBucksLink} from '../district/rewards.js'

test('Network offers whole Bucks, unpaid work or a skill exchange',async()=>{
 const page=await readFile(new URL('../district/index.html',import.meta.url),'utf8')
 const options=page.match(/<select name="compensationType">(.+?)<\/select>/)[1]
 assert.deepEqual([...options.matchAll(/value="([^"]+)"/g)].map(m=>m[1]),['MAXI BUCKS','FREE','OTHER'])
 assert.match(page,/name="compensationAmount" min="1" step="1" required/)
 assert.match(page,/href="\/bucks\/".*Send Bucks/)
 for(const amount of [1,'1',4,'5','100','500','501','100000',Number.MAX_SAFE_INTEGER])assert.equal(isBucksAmount(amount),true)
 for(const amount of [null,undefined,'',0,-1,'5.1','5e1','10x','9007199254740992',[5],{}])assert.equal(isBucksAmount(amount),false)
})

test('Only public member links with a different numeric recipient open gift review',()=>{
 assert.match(sendBucksLink(42,3),/href="\/bucks\/\?tip=42".*Send Bucks/)
 for(const id of ['3',3,0,-2,1.5,'4" onclick="alert(1)'])assert.equal(sendBucksLink(id,3),'')
 assert.equal(sendBucksLink(42,null),'')
})

test('The Bucks filter never converts historical amounts and preserves the job link',async t=>{
 globalThis.window={MF:{esc:value=>String(value).replaceAll('<','&lt;')}}
 globalThis.location={hash:'#jobs?group=MAXI+Bucks'}
 t.after(()=>{delete globalThis.window;delete globalThis.location})
 const {opening,board}=await import('../district/board.js')
 const paid={id:4,title:'Edit a reel',project:'Launch',category:'Creative',pay:'MAXI BUCKS',amount:'50'}
 const previous={...paid,id:7,title:'Previous role',pay:'USDC'}
 const exchange={...paid,id:8,title:'Skill swap',pay:'OTHER',terms:'Artwork <img>'}
 assert.match(opening({...paid,amount:'1'}),/1 MAXI Buck</)
 assert.match(opening({...paid,amount:'100000'}),/100000 MAXI Bucks/)
 assert.match(opening(paid),/50 MAXI Bucks.*\n.*data-apply="4"/)
 assert.match(opening({...paid,applied:true}),/href="\/work\/4">Interest sent/)
 assert.equal(rewardLabel({...paid,pay:'FREE'}),'Unpaid')
 assert.match(opening(exchange),/Artwork &lt;img>/)
 for(const job of [previous,{...previous,pay:'TOKEN DEAL'},{...previous,pay:'MAXI BUCKS',amount:'5.5'}]){
  assert.match(opening(job),/href="\/work\/7">View details/)
  assert.doesNotMatch(opening(job),/MAXI Bucks|data-apply/)
 }
 const listing=board([paid,previous,exchange,{...paid,asset:'sol:xyz'}],'')
 assert.match(listing,/Open roles · 1/)
 assert.match(listing,/Edit a reel/)
 assert.doesNotMatch(listing,/Previous role|Skill swap|View community role/)
})
