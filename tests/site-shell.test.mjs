import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'

test('Direct social links use the same app, navigation and mobile styles as the Floor',async()=>{
 const root=new URL('../',import.meta.url)
 const home=await readFile(new URL('index.html',root),'utf8')
 const pages=['work','quick-find','teams','inbox','profile','alerts','wallet','calendar','career','manager','holder-chat','clock-in']
 for(const member of await readdir(new URL('people/',root))){
  if(/^\d+$/.test(member))pages.push('people/'+member)
 }
 for(const path of pages)assert.equal(await readFile(new URL(path+'/index.html',root),'utf8'),home,path)
})
