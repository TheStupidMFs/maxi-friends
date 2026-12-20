const token=()=>localStorage.getItem('maxi.employee.session.v1')
const user=token(),status=document.querySelector('[role=status]'),button=document.querySelector('button')
async function update(body){
 button.disabled=true
 try{
  if(!user||token()!==user)throw Error('Sign in with the owner account and reload.')
  const r=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/admin/floor-switch',{
   cache:'no-store',method:body?'POST':'GET',headers:{Authorization:'Bearer '+user,...(body?{'Content-Type':'application/json'}:{})},
   body:body?JSON.stringify(body):undefined})
  const d=await r.json()
  if(!r.ok||!d.success)throw Error(d.error||'Refresh to check the current setting.')
  status.textContent=(d.released?'Released. ':'Private rollout. Public email posting is closed. ')+(d.forced?'Paused by server configuration.':d.paused?'Switch paused.':'Switch ready.')
  button.hidden=d.forced
  button.textContent=d.paused?'Resume free posting':'Pause free posting'
  button.onclick=()=>{if(confirm(button.textContent+' for the site?'))update({paused:!d.paused,revision:d.revision})}
  button.disabled=false
 }catch(e){button.hidden=true;status.textContent=e.message}
}
update()
