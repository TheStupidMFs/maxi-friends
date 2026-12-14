// This picker supplies artwork only. It never issues a badge or changes account type.
export function ownedArtwork(items,owner) {
  const kinds=new Set(['V1_NFT','V2_NFT','ProgrammableNFT','MplCoreAsset','LEGACY_NFT'])
  return items.flatMap(a=>{
    if(!kinds.has(a?.interface)||a.burnt||a.ownership?.owner!==owner||!a.id||!a.content)return []
    const urls=[...(a.content.files||[]).filter(f=>!f.mime||f.mime.startsWith('image/')).map(f=>f.cdn_uri),a.content.links?.image,a.content.metadata?.image]
    const images=[...new Set(urls.filter(x=>typeof x==='string'&&x.length<1500).map(x=>x.replace(/^ipfs:\/\//,'https://ipfs.io/ipfs/')).filter(x=>/^https:\/\/[^/]+\/./i.test(x)))].slice(0,2)
    if(!images.length)return []
    return [{name:String(a.content.metadata?.name||'Untitled NFT').slice(0,72),mint:a.id,images}]
  })
}
