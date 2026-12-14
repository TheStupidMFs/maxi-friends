// No networking in this module. Each account has its own local encrypted record.
const encode=new TextEncoder(),decode=new TextDecoder()
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
export async function derive(password,salt){
 const key=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function seal(value,key,salt,id){
 const iv=bytes(12)
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode.encode(id)},key,encode.encode(JSON.stringify(value)))
 return JSON.stringify({salt:[...salt],iv:[...iv],data:[...new Uint8Array(encrypted)]})
}
export async function unseal(record,key,id){
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(record.iv),additionalData:encode.encode(id)},key,new Uint8Array(record.data))
 return JSON.parse(decode.decode(clear))
}
export function totals(positions,assets){
 const rows=positions.map(p=>{
  const a=assets.find(a=>a.symbol===p.symbol)
  const value=a&&Number.isFinite(a.priceUsd)&&a.priceUsd>0?p.units*a.priceUsd:null
  return {...p,value}
 })
 return {rows,total:rows.reduce((n,p)=>n+(p.value||0),0),missing:rows.filter(p=>p.value===null).length}
}
export function vault(el,id,e,quotes){
 const field='maxi.vault.1.'+id
 const usd=v=>v===null?'No quote':v.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2})
 let key,salt,data,version=0,timer
 const button=(label,k)=>'<button type="button" class="btn light" data-act="'+k+'">'+label+'</button>'
 const error=message=>{el.querySelector('output').textContent=message}
 function lock(){
  version++;data=key=salt=null;clearTimeout(timer)
  const exists=!!localStorage.getItem(field)
  el.innerHTML='<form data-vault="open"><label>'+(exists?'Unlock':'Choose a unique passphrase')+'<input type="password" name="pass" required minlength="12" maxlength="180" autocomplete="'+(exists?'current':'new')+'-password" placeholder="12+ characters"></label><button class="btn">'+(exists?'Unlock on this device':'Create local vault')+'</button></form><p class="fine">Encrypted in this browser only. Locks after five minutes or when you leave. Clearing site data or losing the passphrase loses the records. Never use wallet secrets here.</p><output role="alert"></output>'
 }
 function paint(){
  const {rows,total,missing}=totals(data.positions,quotes.assets||[])
  const options=[...new Set((quotes.assets||[]).filter(a=>/^[A-Z0-9]{2,14}$/.test(a.symbol)).map(a=>a.symbol))].map(s=>'<option>'+s+'</option>').join('')
  el.innerHTML='<div class="rail"><h3>'+(missing?'Priced subtotal':'Tracked value')+'</h3>'+button('Lock','lock')+'</div><h2>'+usd(total)+'</h2><p class="fine">'+(missing?missing+' unpriced · ':'')+(quotes.updatedAt?e(quotes.source)+' · '+new Date(quotes.updatedAt).toLocaleString()+(quotes.stale?' · Delayed':''):'Live quotes unavailable')+'</p>'+
   rows.map((x,i)=>'<div class="row"><div><strong>'+e(x.symbol)+' · '+e(x.units)+'</strong><small>'+usd(x.value)+'</small></div>'+button('Remove',i)+'</div>').join('')+
   (options?'<form data-vault="asset"><label>Asset<select name="symbol">'+options+'</select></label><label>Total units<input type="number" name="units" min="0.000000000001" step="any" max="1000000000000000" required></label><button class="btn">Set position</button></form>':'')+
   '<hr><h3>Savings goals</h3>'+data.goals.map((g,i)=>'<div class="row"><div><strong>'+e(g.name)+'</strong><small>'+usd(g.saved)+' of '+usd(g.target)+'</small><progress max="'+g.target+'" value="'+g.saved+'"></progress></div>'+button('Edit','edit'+i)+button('×','del'+i)+'</div>').join('')+
   '<form data-vault="goal"><label>Goal<input name="name" required maxlength="60"></label><label>Target in USD<input type="number" name="target" required min=".01" max="1000000000000" step=".01"></label><label>Saved in USD<input type="number" name="saved" required min="0" max="1000000000000" step=".01"></label><button class="btn">Save goal</button></form><output role="alert"></output><p class="fine">Changes stay in this browser.</p>'+button('Delete local vault','delete')
 }
 let stored
 async function save(next){
  const v=version
  const value=await seal(next,key,salt,field)
  if(v!==version||!el.isConnected)return
  if(localStorage.getItem(field)!==stored){lock();error('Vault changed in another tab. Unlock again.');return}
  localStorage.setItem(field,value);stored=value;data=next;paint()
 }
 el.onsubmit=async ev=>{
  ev.preventDefault();ev.stopPropagation()
  const f=ev.target,action=f.dataset.vault,values=Object.fromEntries(new FormData(f)),v=version
  f.querySelector('button').disabled=true
  try{
   if(action==='open'){
    stored=localStorage.getItem(field)
    const record=stored&&JSON.parse(stored),s=record?new Uint8Array(record.salt):bytes(16)
    const k=await derive(values.pass,s)
    const clear=record?await unseal(record,k,field):{positions:[],goals:[]}
    if(v!==version||!el.isConnected)return
    key=k;salt=s
    if(!record)await save(clear)
    else{data=clear;paint()}
    if(v===version)timer=setTimeout(lock,300000)
    return
   }
   const next=structuredClone(data)
   if(action==='asset'){
    next.positions=next.positions.filter(p=>p.symbol!==values.symbol)
    next.positions.push({symbol:values.symbol,units:Number(values.units)})
   }else{
    const goal={name:values.name.trim(),saved:Number(values.saved),target:Number(values.target)}
    if(!goal.name)return error('Name your goal.')
    if(f.dataset.index!=null)next.goals[Number(f.dataset.index)]=goal
    else next.goals.push(goal)
   }
   await save(next)
  }catch{if(v===version)error(action==='open'?'Check the passphrase and browser storage.':'Could not save locally.')}finally{f.querySelector('button').disabled=false}
 }
 el.onclick=async ev=>{
  ev.stopPropagation()
  const k=ev.target.closest('[data-act]')?.dataset.act
  if(!k)return
  if(k==='lock')return lock()
  if(k==='delete'){
   if(confirm('Permanently delete the positions and goals on this browser?')&&localStorage.getItem(field)===stored){localStorage.removeItem(field);lock()}
   return
  }
  if(k.startsWith('edit')){
   const i=Number(k.slice(4)),f=el.querySelector('[data-vault=goal]')
   for(const [key,value] of Object.entries(data.goals[i]))f.elements[key].value=value
   f.dataset.index=i;f.elements.saved.focus();return
  }
  const next=structuredClone(data)
  if(k.startsWith('del'))next.goals.splice(Number(k.slice(3)),1)
  else next.positions.splice(Number(k),1)
  try{await save(next)}catch{error('Could not save locally.')}
 }
 lock()
 return lock
}
