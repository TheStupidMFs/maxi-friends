// MAXI+ can come from a live subscription (including its trial) or verified
// ownership of a collection NFT. Preview passes and operator tools are separate.
export function livePlus(plan){
 return plan?.active===true&&!plan.privatePass
}
export async function earnsBucks(env,id,wallet,owned,plus){
 const verified=await owned(wallet,env.HELIUS_API_KEY)
 return verified.some(n=>n.mint)||livePlus(await plus(env,id))
}
