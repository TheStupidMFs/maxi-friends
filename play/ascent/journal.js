// Revisioned, account-scoped checkpoint cache. Only an authenticated server reply
// selects an account. The guest slot is the original Phase 2 browser save.
export function journal({user,session,send,valid,change,storage}){
 let maxi=false,key='maxi.ascent.2',owner,revision=0,pending=false,value=null,other=null,failed=false,flight,device=false
 const active=()=>user===session()
 const read=k=>{try{return JSON.parse(storage().getItem(k))}catch{return null}}
 const guest=()=>{const a=read('maxi.ascent.2');return valid(a)?a:null}
 function persist(){
  try{
   if(user)storage().setItem(key,JSON.stringify({revision,pending,value}))
   else if(value)storage().setItem(key,JSON.stringify(value))
   else storage().removeItem(key)
   device=true
  }catch{device=false}
  change()
 }
 function same(a,b){
  if(!a||!b)return a===b
  const fields=Object.keys({...a,...b,color:0}).sort()
  return JSON.stringify(a,fields)===JSON.stringify(b,fields)
 }
 async function load(){
  if(!user){value=guest();return}
  const r=await send('load')
  if(!active()||!Number.isSafeInteger(r.owner)||!Number.isInteger(r.revision)||r.save&&!valid(r.save))throw Error('Save unavailable')
  maxi=r.maxi===true;owner=r.owner;key='maxi.ascent.3.'+owner
  const local=read(key)
  revision=r.revision;value=r.save
  if(local?.pending&&(local.value===null||valid(local.value))&&!same(local.value,r.save)){
   value=local.value;pending=true
   if(local.revision!==revision)other=r
  }
  persist()
 }
 function write(v){
  if(!active()||user&&!owner)return
  value=v;pending=!!user
  persist()
 }
 async function flush(){
  if(!user||!pending||other||!active())return
  if(flight){await flight;if(!failed&&!other&&pending)return flush();return}
  const sent=value
  flight=(async()=>{
   try{
    const r=await send('save',{save:sent,revision})
    if(!active()||r.owner!==owner||!Number.isSafeInteger(r.revision))throw Error()
    maxi=maxi||r.maxi===true;failed=false
    if(r.conflict&&!same(r.save,sent))other=r
    else{revision=r.revision;pending=value!==sent}
   }catch{failed=true}
   finally{persist()}
  })()
  await flight;flight=null
 }
 function choose(local){
  if(!other)return
  revision=other.revision
  if(!local)value=other.save
  pending=local;other=null;persist()
 }
 function status(){
  if(!active())return 'Account changed · reload'
  if(!user)return device||!value?'Device only · Sign in':'Save unavailable'
  if(!owner)return 'Checking account…'
  if(other)return 'Choose a save'
  if(pending&&failed)return device?'Device only · Retry sync':'Save failed · Retry'
  if(pending)return 'Syncing…'
  return 'Cloud saved'
 }
 return {load,write,flush,choose,status,guest,get maxi(){return maxi},get current(){return value},get conflict(){return other},
  get safe(){return device||!!owner&&!pending},get pending(){return pending}}
}
