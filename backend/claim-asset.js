import {searchDexAssets} from './market-data.js'
import {stuck} from '../markets/stuck.js'
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
export function canonical(raw){
  const match=/^([a-z0-9-]{1,32}):([A-Za-z0-9._-]{2,120})$/.exec(raw||'')
  if(!match||/^\.+$/.test(match[2]))fail(400,'Choose a token by its chain and contract.')
  const [,chain,address]=match
  return chain+':'+(/^0x[0-9a-f]{40}$/i.test(address)?address.toLowerCase():address)
}
export function pageFor(key){
  if(key===stuck.assetKey)return '/c/stuck/?'
  return '/c/token/?asset='+encodeURIComponent(key)+'&'
}
// The DEX search applies the directory's price and liquidity filters. Never
// substitute a same-symbol token. Retain the identity for an existing studio
// or pending payment even when a pool subsequently falls below the threshold.
export async function resolveAsset(db,key,fresh){
  if(key===stuck.assetKey)return stuck
  const saved=await db.prepare('SELECT listing,updated FROM community_assets WHERE asset=?').bind(key).first()
  if(!fresh&&saved&&Date.now()-saved.updated<180000)return JSON.parse(saved.listing)
  let result
  try{result=await searchDexAssets(key.split(':')[1],true)}catch{}
  const token=result?.assets.find(a=>a.chainId===key.split(':')[0]&&canonical(a.assetKey)===key)
  if(!token){
    if(!fresh&&saved)return {...JSON.parse(saved.listing),unavailable:true}
    fail(result?422:503,result?'No eligible pool found for this contract. A positive price and at least $5,000 liquidity are required.':'Could not check this contract right now. Try again shortly.')
  }
  const listing={...token,assetKey:key,id:key,updatedAt:result.updatedAt}
  await db.prepare('INSERT OR REPLACE INTO community_assets(asset,listing,updated) VALUES(?,?,?)')
    .bind(key,JSON.stringify(listing),Date.now()).run()
  return listing
}
