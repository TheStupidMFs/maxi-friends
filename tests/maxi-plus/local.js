// The private Stripe key stays in the local server. Only a temporary sandbox profile is used.
async function api(path,body){
 const res=await fetch(path,{method:body?'POST':'GET',headers:{'X-MAXI-Test':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
 const result=await res.json()
 if(!res.ok)throw Error(result.error||'Retry the test.')
 if(path==='/shift/member'&&result.plus?.active){
  document.querySelector('#testPunch').hidden=false
  document.querySelector('#instructions').textContent='Your test subscription is connected. Check that a single daily clock-in adds 50 MAXI Bucks.'
 }
 return result
}
window.MF={api,token:()=>true}
window.MFAccount={current:()=>true,connect(){}}
addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
addEventListener('DOMContentLoaded',()=>{
 const button=document.querySelector('#testPunch')
 button.onclick=async()=>{
  button.disabled=true
  try{
   const {newPunch}=await api('/test-punch',{})
   const state=await api('/shift/state')
   document.querySelector('#outcome').textContent=(newPunch?'Clocked in':'Already clocked in')+' · +'+state.award+' MAXI Bucks today. Balance '+state.balance+'.'
   document.querySelector('#bucks').textContent=state.balance
   document.querySelector('#perk').textContent='Earned today · +'+state.award+' MAXI Bucks. Resets at midnight PT.'
  }catch(err){document.querySelector('#outcome').textContent=err.message}
  finally{button.disabled=false}
 }
})
