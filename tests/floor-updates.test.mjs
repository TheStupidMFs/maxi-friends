import test from 'node:test'
import assert from 'node:assert/strict'
import {newPosts,unchangedBatch} from '../moments/post-updates.js'

const start=Date.parse('2026-12-31T20:00:00Z'), now=start+61000
const row=(id,fields)=>Object.freeze({id,employeeId:8,body:'Fresh post',author:'Dee',createdAt:start+1000,...fields})
const get=(rows,owner=1,first=72)=>newPosts(rows,owner,first,start,now)
test('Require a baseline and both a new ID and timestamp. Keep newest first without reordering the feed.',()=>{
 const rows=Object.freeze([row(72),row(73,{createdAt:'2026-12-31 20:00:01'}),row(74,{createdAt:start-1}),row(75),row(76,{createdAt:now+1})])
 assert.deepEqual(get(rows),[rows[3],rows[1]])
 assert.deepEqual(get(rows,1,75),[])
 assert.deepEqual(get(rows,1,null),[])
 assert.deepEqual(get(rows,NaN),[])
 assert.deepEqual(get(rows,null),[rows[3],rows[1]])
 assert.deepEqual(get(rows,8),[])
 assert.deepEqual(get([]),[])
 assert.deepEqual(get(null),[])
})
test('Do not revive a declined, unpublished or nonpublic row',()=>{
 const denied=[{mine:true},{isPublic:false},{private:true},{teamId:4},{teamName:'crew'},
  {visibility:'followers'},{audience:'private'},{deletedAt:now},{status:'draft'},
  {blocked:true},{removed:true},{edited:true},{restricted:true},{author:''},{body:null}]
 const rows=[null,...denied.map((patch,i)=>row(i+73,patch))]
 assert.deepEqual(get(rows),[])
 assert.deepEqual(get(rows,null),[])
 const duplicate=row(80)
 assert.deepEqual(get([duplicate,{...duplicate,private:true}]),[])
 assert.deepEqual(get([{...duplicate,private:true},duplicate]),[])
})
test('Only a still-visible and unchanged preview survives the next refresh',()=>{
 const post=row(73),same=rows=>unchangedBatch([post],rows,1,start,now)
 assert.ok(same([row(76),row(73,{likeCount:22})]))
 assert.ok(!same([]))
 assert.ok(!same(null))
 for(const patch of [{employeeId:2},{author:'ABC'},{body:'Replaced'},{createdAt:now},{isHidden:true},{deleted:true},{audience:'friends'}]){
   assert.ok(!same([row(73,patch)]))
 }
})
