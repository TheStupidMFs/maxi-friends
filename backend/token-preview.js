import {searchDexAssets} from './market-data.js'
import {landing} from './post-preview.js'
import {renderToken} from './post-card.js'
import {publicSnapshot} from './health.js'
import {communityCard} from '../markets/share-list.js'
import {quote as solanaPool} from './community-watch.js'
import {sameAddress} from '../markets/pools.js'
import {tokenID,shortAddress,site,gateway} from '../markets/share-id.js'

// Only the public directory supplies names and tickers. Never use a request's
// Host, ticker, image URL, price, redirect, wallet state or query parameters.
const clean=value=>Array.from(String(value||'').normalize('NFC')
 .replace(/[\p{C}\s]+/gu,' ').trim()).slice(0,60).join('')
const invalid=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
async function dexListing(target){
 return publicSnapshot('token-card:2:'+target.key,3600000,async()=>{
  // Search can miss a contract even when the corresponding pool is live.
  // Resolve Solana directly by mint first, with the same checks as Community
  // Watch. Limit each provider call so previews finish within crawler budgets.
  if(target.network==='solana'){
   const pool=await solanaPool(target.id,Date.now(),1100).catch(()=>null)
   if(pool)return {symbol:pool.symbol,name:pool.name}
  }
  const {assets}=await searchDexAssets(target.id,false,1300)
  const match=assets.find(a=>a.chainId===target.network&&sameAddress(a.tokenAddress,target.id))
  // Keep an exact, previously cached name during a transient lookup failure.
  if(!match)throw Error('Market listing unavailable')
  return {symbol:match.symbol,name:match.name}
 })
}
export async function tokenPreview(request,url,{staticPage=false}={}){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
 const m=/^\/token\/([^/]+)\/([^/]+)(?:\/(card\.png))?\/?$/.exec(url.pathname)
 const target=m&&tokenID(m[1],m[2])
 if(!target)return invalid(404)
 const fixed=target.network==='spot'?target:communityCard(target)
 if(staticPage&&!fixed)return invalid(404)
 const head=request.method==='HEAD'
 const page=(staticPage?site:gateway)+target.path+(staticPage?'/':'')
 const image=(staticPage?page:page+'/')+'card.png'
 const chain=target.network==='spot'?'SPOT MARKET':target.network.toUpperCase()
 const identity=target.key?shortAddress(target.id):'MAXI FRIENDS'
 let listing=fixed
 if(!fixed){
  try{listing=await dexListing(target)}catch{}
 }
 // Don't substitute a matching ticker if the original pool is unavailable.
 // Preserve the exact destination even during a temporary data outage.
 const found=typeof listing?.symbol==='string'&&/^[a-z0-9._-]{1,24}$/i.test(listing.symbol)
 const ticker=found?'$'+listing.symbol.toUpperCase():'Token'
 const name=found?clean(listing.name)||ticker:'Market details'
 const title=ticker+' · '+(target.key?chain+' · '+identity:name)+' on MAXI Friends'
 const description=target.key?
  (found?name+'. ':'')+'Check the chart and contract on MAXI Friends.'+(found&&target.network==='solana'?' Review a swap with AquaVaults.':''):
  'Explore the '+name+' chart and follow the conversation on MAXI Friends.'
 if(m[3]){
  const headers={'Content-Type':'image/png','X-Content-Type-Options':'nosniff',
   'Cache-Control':found?'public, max-age=1800':'no-store','Referrer-Policy':'no-referrer'}
  return new Response(head?null:await renderToken(found?{ticker,name,chain,identity}:
   {ticker:chain==='SOLANA'?'Solana':chain,name:'View token chart',chain:'CONTRACT',identity}),{headers})
 }
 return landing({label:'MARKETS',title,description},page,target.market,image,'image/png',head,'market')
}
