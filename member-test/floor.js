// The private composer uses only the isolated membership endpoint. Never fall back to a public POST.
const {token,api,esc}=window.MF
let active
export function attach(identity){
 if(!identity||token()!==identity||active)return
 const gate=()=>location.pathname==='/'&&document.querySelector('.floor-main .floor-posting-gate')
 const host=document.createElement('div')
 host.className='mf-private-writer'
 const root=host.attachShadow({mode:'open'})
 const $=q=>root.querySelector(q)
 let previous,info,s,busy=false,loading=false,dead=false
 const valid=()=>!dead&&token()===identity
 function detach(){
 if(previous){previous.style.removeProperty('display');previous=null}
 host.remove()
 }
 function close(){
 dead=true;observer.disconnect();detach();active=null
 removeEventListener('storage',check);removeEventListener('pagehide',close)
 clearInterval(poll)
 }
 function check(){
 if(!valid())return close()
 const node=gate()
 if(!node){if(previous)detach();return}
 if(previous===node&&host.isConnected)return
 if(!info){
 if(!loading)send()
 return
 }
 detach()
 previous=node
 node.before(host)
 node.style.setProperty('display','none','important')
 }
 const observer=new MutationObserver(check)
 observer.observe(document.body,{childList:true,subtree:true})
 const poll=setInterval(check,1500)
 active=true
 addEventListener('storage',check);addEventListener('pagehide',close)
 addEventListener('pageshow',function restore(e){if(e.persisted){removeEventListener('pageshow',restore);attach(identity)}})
 function status(msg){if($('output'))$('output').textContent=msg}
 async function send(body,notice){
 if(!valid()||busy||loading)return
 loading=true
 try{
 const data=await api('/shift/member-test',body?{...body,revision:info.revision}:undefined)
 if(!valid())return close()
 info=data;s=data.state
 render()
 check()
 status(notice||'')
 }catch(err){
 if(!info)return close()
 status(err.message||'Could not save. Try again.')
 }finally{loading=false}
 }
 function render(){
 const blocked=s.flags.includes('blocked')
 const stopped=info.operatorPaused||s.floorPaused
 const posts=s.posts.filter(p=>!p.author)
 root.innerHTML=`<style>
 :host{display:block;min-width:0;background:white;color:#131d39;font:15px/1.45 system-ui;text-align:left;overflow-wrap:anywhere}
 *{box-sizing:border-box}section,article{padding:16px;border-bottom:1px solid #dedfe4}section{background:linear-gradient(150deg,#fffdf5,white 55%)}
 .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}b{color:#17254b}small{color:#56617a;font-size:13px}
 .badge{font-weight:750;color:#604914;background:#fff0ab;padding:4px 10px;border-radius:20px;font-size:12px}
 a{margin-left:auto;text-decoration:none;color:#1944ba;font-weight:650;font-size:13px;padding:8px 0}
 button,input,textarea{font:inherit;color:inherit;border:0;border-radius:12px;min-height:44px;max-width:100%;min-width:0}
 button{padding:9px 12px;background:#eff3ff;color:#1942b5;font-size:14px;font-weight:700;cursor:pointer}
 button[type=submit],.on{background:#1744cd;color:white}button:disabled{opacity:.6}button[type=submit]{margin-left:auto}
 textarea,input{display:block;width:100%;padding:10px;background:#f6f7fb;font-size:16px;margin:8px 0}textarea{resize:vertical}
 [hidden]{display:none!important}output:not(:empty){display:block;margin-top:9px;color:#1642b3;font-weight:650}
 p{white-space:pre-wrap;margin:10px 0}img{display:block;max-width:100%;max-height:340px;border-radius:14px;margin-bottom:10px}
 .soft{background:none;font-size:13px;padding-inline:4px}.reply{border-left:3px solid #dce6ff;padding-left:10px}
 </style><section><div class="row"><span class="badge">Private Floor</span><b>${esc(s.profile.name)}</b><a href="/member-test/">Test settings</a></div>
 ${s.tier!=='guest'?`<div class="row"><small>Free posting · ${stopped?'Paused':'On'} · Test only</small>
 ${info.operatorPaused?'':`<button class="soft" data-do="pause">${stopped?'Resume':'Pause'} free posting</button>`}</div>`:''}
 ${stopped&&s.tier==='free'?'<p>Free posting is paused. Your posts and replies are still here.</p>':s.tier==='guest'?'<p>Guest view is on. Switch to your free email profile to post.</p><button data-do="free">Switch to Free</button>':
 `<form id="compose"><textarea aria-label="Post on the Floor" placeholder="What’s happening?" maxlength="800" rows="2"></textarea>
 <input hidden type="file" accept="image/jpeg,image/png,image/webp">
 <div id="poll" hidden><input placeholder="Option 1" aria-label="First poll option" maxlength="60"><input placeholder="Option 2" aria-label="Second poll option" maxlength="60"></div>
 <div class="row"><button type="button" data-do="photo">Photo</button><button type="button" data-do="poll">Poll</button><button type="submit">Post privately</button></div></form>
 <small>Only you can see your test posts. The public Floor continues below.</small>`}
 ${s.tier==='guest'?'':`<details><summary>Test interactions</summary>
 <p>Studio is a sample member. Only you see these alerts.</p>
 <button data-do="block">${blocked?'Unblock':'Block'} Studio</button>
 <small>${blocked?'Studio can’t interact with your posts.':'Use a post below to simulate a like and reply.'}</small>
 </details>`}
 <output role="status"></output></section>
 ${posts.map(p=>`<article data-id="${esc(p.id)}"><div class="row"><b>${esc(s.profile.name)}</b><small>${p.time>info.now?'Scheduled':'Only you'} · ${new Date(p.time).toLocaleString()}</small></div>
 <p>${esc(p.body)}</p>${p.image?'<img alt="Private photo" src="'+esc(p.image)+'">':''}
 ${s.tier!=='guest'&&p.time<=info.now?`<div class="row">${(p.poll||[]).map((v,i)=>`<button data-do="vote" data-choice="${i}" class="${p.vote===i?'on':''}">${esc(v)}</button>`).join('')}</div>
 <div class="row"><button class="soft" data-do="like">${p.like?'Liked':'Like'}</button><button class="soft" data-do="reply">Reply</button><button class="soft" data-do="repost">${p.repost?'Reposted':'Repost'}</button><button class="soft" data-do="delete">Delete</button></div>
 ${blocked?'':`<button class="soft" data-do="studio">${p.studio?'Retry same like and reply':'Simulate Studio like and reply'}</button>
 ${p.studio?`<div class="reply"><small>2 private alerts</small><br>Studio liked your post<br>Studio replied · ${esc(p.studio.reply)}</div>`:''}`}
 ${p.replies.map(v=>'<p class="reply">'+esc(v)+'</p>').join('')}<form hidden><input required maxlength="320" aria-label="Reply" placeholder="Reply privately"><button type="submit">Save reply</button></form>`:''}</article>`).join('')}`
 }
 root.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]')
 if(!b||busy||loading)return
 const a=b.dataset.do,article=b.closest('article')
 if(a==='pause'||a==='block'){
 if(root.querySelector('textarea')?.value||$('input[type=file]')?.files.length||[...root.querySelectorAll('article input')].some(x=>x.value))return status('Finish your draft first.')
 if(a==='block')return send({action:'toggle',item:'blocked'})
 return send({action:'pauseFloor',paused:!s.floorPaused})
 }
 if(a==='free')return send({action:'tier',tier:'free'})
 if(a==='photo'){
 const file=$('input[type=file]')
 file.hidden=!file.hidden;file.value='';$('#poll').hidden=true
 if(!file.hidden)file.click()
 return
 }
 if(a==='poll'){
 const p=$('#poll');p.hidden=!p.hidden
 const file=$('input[type=file]');file.value='';file.hidden=true
 if(!p.hidden)p.querySelector('input').focus()
 return
 }
 if(a==='reply'){const f=article.querySelector('form');f.hidden=!f.hidden;if(!f.hidden)f.querySelector('input').focus();return}
 if(a==='delete'&&!confirm('Delete this private test post?'))return
 if($('#compose textarea')?.value||$('input[type=file]')?.files.length||[...root.querySelectorAll('article input')].some(x=>x.value))return status('Finish your draft first.')
 await send({action:a,id:article.dataset.id,choice:Number(b.dataset.choice)})
 })
 root.addEventListener('submit',async e=>{
 e.preventDefault();e.stopPropagation()
 if(busy||loading||!valid())return
 const form=e.target
 if(form.id!=='compose'){
 if($('#compose textarea')?.value||$('input[type=file]')?.files.length||[...root.querySelectorAll('article input')].some(x=>x.form!==form&&x.value))return status('Finish your draft first.')
 return send({action:'reply',id:form.closest('article').dataset.id,text:form.querySelector('input').value})
 }
 const body=$('textarea').value,poll=$('#poll').hidden?null:[...root.querySelectorAll('#poll input')].map(el=>el.value)
 const file=$('input[type=file]').files[0]
 if(!body.trim()&&!file)return status('Write something or choose a photo first.')
 busy=true
 form.querySelector('button[type=submit]').disabled=true
 try{
 const image=await photo(file)
 busy=false
 await send({action:'post',body,poll,image},'Posted privately. Only you can see it.')
 }catch(err){status(err.message)}
 finally{busy=false;form.querySelector('button[type=submit]').disabled=false}
 })
 check()
}
async function photo(file){
 if(!file)return ''
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error('Choose a JPG, PNG or WebP up to 15 MB.')
 const el=new Image(),url=URL.createObjectURL(file)
 try{
 el.src=url;await el.decode()
 const canvas=document.createElement('canvas')
 for(const size of [1000,740,520,380]){
 const factor=Math.min(1,size/Math.max(el.naturalWidth,el.naturalHeight))
 canvas.width=Math.max(1,Math.round(el.naturalWidth*factor));canvas.height=Math.max(1,Math.round(el.naturalHeight*factor))
 canvas.getContext('2d').drawImage(el,0,0,canvas.width,canvas.height)
 const image=canvas.toDataURL('image/jpeg',.79)
 if(image.length<=140000)return image
 }
 throw Error('Choose a smaller image.')
 }finally{URL.revokeObjectURL(url)}
}
