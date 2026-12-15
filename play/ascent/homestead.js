export const dwellings=['Tent','Insulated shelter','Cabin']
export const cost=[2,4]
export const gifts={wood:'wood',berries:'berries',meals:'meal'}
export function upgrade(p,camp){
 const tier=camp.tier??0
 if(p.mode!=='walk'||camp.n!==p.n||!cost[tier]||p.pack.wood<cost[tier])return false
 p.pack.wood-=cost[tier]
 camp.tier=tier+1
 return true
}
export function rest(p,tier){
 if(p.mode!=='walk')return false
 const old=p.pack.heat
 p.pack.heat=Math.max(old,[55,85,100][tier])
 return p.pack.heat>old
}
