import {identity,card,highlights,founder,reputation} from '../moments/cards.js?v=clear1'
import {api,token,careerStrip,e} from './ui.js?v=clear1'
let session=token(),online=false,visits=false,last=0
const ping=async()=>{
 if(!session||token()!==session||!online||document.hidden||Date.now()-last<45000)return
 last=Date.now()
 try{online=!!(await api('/seasons/social',{action:'ping'})).online}catch{}
}
async function settings(){
 const initial=session=token()
 online=visits=false
 if(!initial)return
 try{
  const d=await api('/seasons/settings')
  if(token()!==initial||session!==initial)return
  online=!!d.online;visits=!!d.visits
  ping()
 }catch{}
}
const ready=settings()
document.addEventListener('sx-presence',settings)
document.addEventListener('maxi:account',settings)
document.addEventListener('visibilitychange',ping)
setInterval(ping,60000)
const root=document.getElementById('root')
async function attach(){
 const hub=document.querySelector('.ps-hub:not([data-sx])')
 if(!hub)return
 const path=location.pathname,peer=path.match(/^\/people\/(\d+)\/?$/)?.[1],guard=token()
 if(!peer&&!/^\/profile\/?$/.test(path))return
 hub.dataset.sx='1'
 try{
  const d=await api('/seasons/career'+(peer?'?id='+peer:''))
  if(!d.p||path!==location.pathname||guard!==token()||!hub.isConnected)return
  const panel=document.createElement('section')
  panel.className='sx-profile'
  panel.innerHTML=careerStrip(d)+'<div class="mx-cred">'+(reputation(d)?'<span>'+e(reputation(d))+'</span>':'')+(founder(d)&&d.s.n!==1?'<span class="mx-founder">Founding Class</span>':'')+
   highlights(d).map(([label,n])=>'<span>'+e(label)+' · '+e(n)+'</span>').join('')+
   (d.own?'<button type="button">My MAXI ID</button><a href="/seasons/#career">Edit highlights</a>':'')+'</div>'
  if(d.own)panel.querySelector('button').onclick=()=>{if(guard===token()&&path===location.pathname)card(identity(d))}
  if(!Object.keys(d.worn).length&&!d.joined&&!d.history.length)panel.querySelector('.sx-art').remove()
  const drawer=document.createElement('details')
  drawer.className='ps-career'
  drawer.innerHTML='<summary>Career &amp; highlights</summary>'
  drawer.append(panel)
  hub.querySelector('.ps-tabs')?.before(drawer)
  await ready
  if(peer&&!d.own&&visits&&guard&&guard===token()&&path===location.pathname&&hub.isConnected)
   await api('/seasons/social',{action:'visit',peer:Number(peer)})
 }catch{}
}
if(root){
 let busy=false
 new MutationObserver(()=>{
  if(!busy){busy=true;requestAnimationFrame(()=>{busy=false;attach()})}
 }).observe(root,{childList:true,subtree:true})
 attach()
}
