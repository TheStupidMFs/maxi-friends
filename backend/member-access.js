import {entitlement} from './plus.js'

// For member features only. Never use this to grant staff roles, room access,
// billing status, rewards or ownership of a specific mint.
export async function memberAccess(env,session,h,{display=false,checkHolder=false}={}){
 const id=Number(session?.employee_id)
 if(!Number.isSafeInteger(id)||id<1)return {active:false,holder:false}
 let owner=false,holder=false,unavailable=false
 try{owner=await h.isPlatformOwner?.(env.DB,session)===true}
 catch{unavailable=true}
 const wallet=session.wallet_address
 if((!owner||checkHolder)&&h.ownedNfts&&wallet&&!wallet.startsWith('member:')){
  try{holder=(await h.ownedNfts(wallet,env.HELIUS_API_KEY)).length>0}
  catch{unavailable=true}
 }
 if(owner||holder)return {active:true,holder}
 try{
  const plan=await entitlement(env,id,display)
  if(plan?.active)return {active:true,holder:false}
  if(plan?.unavailable)unavailable=true
 }catch{unavailable=true}
 if(unavailable&&!display)throw Object.assign(Error('Membership verification unavailable. Please try again.'),{status:409})
 return {active:false,holder:false,unavailable}
}
