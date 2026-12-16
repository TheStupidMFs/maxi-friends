export const tiers=[
 {title:'Community member',stamp:'MEMBER',label:'Member',range:'Free account',min:0,finish:'Cobalt blue'},
 {title:'Verified holder',stamp:'VERIFIED HOLDER',label:'1 NFT',range:'1–2 NFTs',min:1,finish:'Gold'},
 {title:'Collector',stamp:'COLLECTOR',label:'3 NFTs',range:'3–4 NFTs',min:3,finish:'Double border'},
 {title:'Gold collector',stamp:'GOLD COLLECTOR',label:'5 NFTs',range:'5–9 NFTs',min:5,finish:'Gold foil'},
 {title:'Platinum collector',stamp:'PLATINUM',label:'10+ NFTs',range:'10+ NFTs',min:10,finish:'Midnight foil'}
]
export function getMembership(result){
 if(!Array.isArray(result?.licenses))throw Error('Membership unavailable')
 const keys=new Set(result.licenses.map(l=>l.key))
 if([...keys].some(k=>typeof k!=='string'||!k))throw Error('Incomplete verification')
 const count=keys.size
 return {count,level:tiers.findLastIndex(t=>count>=t.min)}
}
