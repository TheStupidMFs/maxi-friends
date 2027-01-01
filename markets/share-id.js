// Public link identity only. Never infer a contract from its symbol or from a connected wallet.
export const spotAssets=[
 ['bitcoin','BTC','Bitcoin'],
 ['ethereum','ETH','Ethereum'],
 ['solana','SOL','Solana'],
 ['tether','USDT','Tether'],
 ['usd-coin','USDC','USDC'],
 ['ripple','XRP','XRP'],
 ['binancecoin','BNB','BNB'],
 ['dogecoin','DOGE','Dogecoin'],
 ['cardano','ADA','Cardano'],
 ['avalanche-2','AVAX','Avalanche'],
 ['chainlink','LINK','Chainlink'],
 ['polkadot','DOT','Polkadot']
]
export const site='https://maxifriends.com'
export const gateway='https://maxi-friends-beta.foolyonsol.workers.dev'

export function isMint(address){
 if(typeof address!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address))return false
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
 let value=0n
 for(const c of address)value=value*58n+BigInt(alphabet.indexOf(c))
 return value!==0n&&address.match(/^1*/)[0].length+Math.ceil(value.toString(2).length/8)===32
}
export function tokenID(network,id) {
 if(typeof id!=='string'||typeof network!=='string')return null
 const path='/token/'+network+'/'+id
 if(network==='spot'){
  const row=spotAssets.find(([key])=>key===id)
  if(!row)return null
  return {network,id,path,symbol:row[1],name:row[2],market:site+'/markets/?asset='+id}
 }
 // These namespaces already serve community pages. Never treat them as DEX networks.
 if(!/^[a-z0-9-]{1,32}$/.test(network)||['community','stuck'].includes(network))return null
 if(!/^[a-zA-Z0-9._-]{2,80}$/.test(id)||id.includes('..')||network==='solana'&&!isMint(id))return null
 const key=network+':'+id
 return {network,id,key,path,market:site+'/markets/?dex='+encodeURIComponent(key)}
}
export const shortAddress=id=>id.length>17?id.slice(0,7)+'…'+id.slice(-7):id
