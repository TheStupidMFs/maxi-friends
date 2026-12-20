// Imported only when the server advertises released email posting.
// No access to the private composer's storage, draft or endpoint.
const {token,api}=window.MF
let detach
export function attach(identity,mode){
 detach?.()
 if(!identity||token()!==identity)return
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>form,p{padding:16px;border-bottom:1px solid #dedfe4;font:15px/1.5 system-ui;color:#172441}
 textarea{box-sizing:border-box;width:100%;padding:12px;border-radius:12px;border:1px solid #ccc;font:inherit;resize:vertical}
 button{background:#1744cd;border:0;border-radius:12px;color:white;padding:12px 18px;font:inherit;font-weight:700}
 output{display:block;overflow-wrap:anywhere}</style>`+(mode==='paused'?'<p>Free posting is paused. You can still browse and reply.</p>':
 '<form><label>Public Floor<textarea rows="3" required maxlength="800" placeholder="What’s happening?"></textarea></label><small style="display:block;margin:4px 0 12px">Anyone can see your post, including guests.</small><button>Post publicly</button><output role="status"></output></form>')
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
