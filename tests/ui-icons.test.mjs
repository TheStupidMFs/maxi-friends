import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'

test('First-party UI uses icon artwork instead of emoji and arrow characters',async()=>{
 const root=new URL('../',import.meta.url)
 const problems=[]
 async function scan(path){
  for(const item of await readdir(new URL(path,root),{withFileTypes:true})){
   const name=path+item.name
   // Exclude archived code, generated glyph maps and third-party bundles.
   if(item.name.startsWith('.')||item.name==='node_modules'||/^(tests|play|live\/vendor|assets\/(index-18|jobPayment)|backend\/(paused-play|card-art))/.test(name))continue
   if(item.isDirectory()){await scan(name+'/');continue}
   if(!/\.(js|css|html)$/.test(name))continue
   const text=await readFile(new URL(name,root),'utf8')
   if(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\u2190-\u21ff\ufe0f]|&(?:[rlud]arr|nearr|#x219[0-9a-f]);/iu.test(text))problems.push(name)
  }
 }
 await scan('')
 assert.deepEqual(problems,[])
})
test('External links in About use the original, color-inheriting SVG mask',async()=>{
 const css=await readFile(new URL('../ui.css',import.meta.url),'utf8')
 assert.match(css,/--mi-external:url\("data:image\/svg\+xml/)
 assert.match(css,/#about a\[target="_blank"\]::after,[^{]+\{--mi:var\(--mi-external\)/)
})
