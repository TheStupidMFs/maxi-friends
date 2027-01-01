// Run with Node 24 to refresh first-party previews. No API keys or live quotes.
const {mkdir,writeFile}=require('node:fs/promises')
const path=require('node:path')
async function build(){
 const {spotAssets,tokenID,site}=await import('../markets/share-id.js')
 const {communityCards}=await import('../markets/share-list.js')
 const {tokenPreview}=await import('../backend/token-preview.js')
 const {renderToken}=await import('../backend/post-card.js')
 const targets=spotAssets.map(([id])=>tokenID('spot',id))
 for(const a of communityCards)targets.push(tokenID(a.chainId,a.tokenAddress))
 for(const t of targets){
  const dir=path.join(__dirname,'..',t.path)
  await mkdir(dir,{recursive:true})
  for(const file of ['index.html','card.png']){
   const url=new URL(t.path+'/'+(file==='index.html'?'':file),site)
   const response=await tokenPreview(new Request(url),url,{staticPage:true})
   if(response.status!==200)throw Error('Unavailable: '+t.path)
   // Static Pages has no nonce header. Keep the generated markup reproducible.
   const content=file==='index.html'?(await response.text()).replace(/ nonce="[a-f0-9-]{36}"/g,''):new Uint8Array(await response.arrayBuffer())
   await writeFile(path.join(dir,file),content)
  }
 }
 const general=await renderToken({ticker:'Markets',name:'Explore a token',chain:'MAXI FRIENDS'})
 await writeFile(path.join(__dirname,'../assets/maxi-markets-v1.png'),new Uint8Array(await general.arrayBuffer()))
}
build().catch(e=>{console.error(e);process.exitCode=1})
