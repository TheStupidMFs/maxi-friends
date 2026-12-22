// Imported only when the server advertises released email posting.
// No access to the private composer's storage, draft or endpoint.
const {token,api}=window.MF
let detach
export function attach(identity,mode){
 detach?.()
 if(!identity||token()!==identity)return
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>form,p{margin:0;padding:12px 16px;border-bottom:1px solid #dedfe4;font:15px/1.5 system-ui;color:#172441}
 textarea{box-sizing:border-box;width:100%;padding:12px;border-radius:12px;border:1px solid #ccd3e0;font:16px/1.4 system-ui;resize:vertical;display:block}
 textarea:focus-visible{outline:2px solid #1544c9;outline-offset:1px}
 .actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:8px}
 small,span{font:13px/1.4 system-ui;color:#48556b}
 span{font-variant-numeric:tabular-nums;margin-left:auto}
 button:disabled{background:#e6ebf5;color:#52617a}
 output:not(:empty){margin:8px 0;color:#982423}
 button{background:#1744cd;border:0;border-radius:12px;color:white;padding:12px 18px;font:inherit;font-weight:700}
 output{display:block;overflow-wrap:anywhere}</style>`+(mode==='paused'?'<p>Free posting is paused. You can still browse and reply.</p>':
 '<form><textarea aria-label="Public Floor post" aria-describedby="audience" rows="2" required maxlength="800" placeholder="What’s happening?"></textarea><div class="actions"><small id="audience">Public, including guests</small><span>0/800</span><button disabled>Post publicly</button></div><output role="status"></output></form>')
 const input=root.querySelector('textarea')
 input?.addEventListener('input',()=>{
  root.querySelector('span').textContent=input.value.length+'/800'
  root.querySelector('button').disabled=input.readOnly||!input.value.trim()
  root.querySelector('output').textContent=''
 })
 let gate
 const reset=()=>{if(gate)gate.style.removeProperty('display');gate=null;host.remove()}
 const sync=()=>{
  if(identity!==token())return close()
  const next=location.pathname==='/'&&document.querySelector('.floor-main .floor-posting-gate')
  if(!next){if(gate)reset();return}
  if(gate===next&&host.isConnected)return
  reset();gate=next;gate.before(host);gate.style.setProperty('display','none','important')
 }
 const observer=new MutationObserver(sync),interval=setInterval(sync,1500)
 function close(){observer.disconnect();clearInterval(interval);reset();removeEventListener('storage',sync)}
 detach=close;observer.observe(document.body,{subtree:true,childList:true});addEventListener('storage',sync);sync()
 root.querySelector('form')?.addEventListener('submit',async e=>{
  e.preventDefault()
  const btn=root.querySelector('button'),field=root.querySelector('textarea'),out=root.querySelector('output')
  if(btn.disabled||identity!==token()||!field.value.trim())return
  btn.disabled=true;field.readOnly=true
  try{
   const result=await api('/floor/posts',{body:field.value.trim()})
   if(token()===identity)location.assign('/?post='+Number(result.id))
  }catch(err){out.textContent=err.message;btn.disabled=false;field.readOnly=false}
 })
}
