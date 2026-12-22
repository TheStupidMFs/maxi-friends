const {token,api}=window.MF
export function install(bell,identity,me){
 if(token()!==identity||!bell.isConnected||bell.querySelector('.floor-safety')||bell.nextElementSibling?.classList.contains('floor-safety'))return
 const details=document.createElement('details')
 details.className='floor-safety'
 details.style.cssText='padding:10px 16px;border-bottom:1px solid #dedfe4;font:14px/1.5 system-ui;color:#172441'
 details.innerHTML=`<summary style="cursor:pointer;color:#1643c5">Manage blocked accounts</summary>
 <p>Choose an author in your feed. Blocking hides your Floor posts and replies from each other when signed in. Neither of you can send new direct messages while blocked. Existing messages stay visible. Guests can still see public posts.</p>
 <form style="display:flex;gap:8px;flex-wrap:wrap"><select required aria-label="Author" style="min-width:0;max-width:100%;flex:1;min-height:44px"></select>
 <button>Block</button></form><div></div><output role="status"></output>`
 const list=details.querySelector('div'),form=details.querySelector('form'),select=form.querySelector('select'),out=details.querySelector('output')
 const current=()=>bell.isConnected&&details.isConnected&&token()===identity
 let version=0
 async function change(peer,blocked,name){
  if(!current()||!confirm((blocked?'Block ':'Unblock ')+name+'?'))return
  version++
  try{await api('/floor/blocks',{peer,blocked});location.reload()}catch(err){out.textContent=err.message}
 }
 form.onsubmit=e=>{e.preventDefault();if(select.value)change(+select.value,true,select.selectedOptions[0].text)}
 details.ontoggle=async()=>{
  const key=++version
  if(!details.open||!current())return
  select.replaceChildren(new Option('Select an author',''))
  const seen=new Set([Number(me)])
  for(const link of document.querySelectorAll('.floor-post .post-author[href^="/people/"]')){
   const id=Number(link.pathname.split('/')[2])
   if(!id||seen.has(id))continue
   seen.add(id)
   select.add(new Option(link.textContent,String(id)))
  }
  list.replaceChildren()
  out.textContent='Loading blocked accounts…'
  try{
   const {items}=await api('/floor/blocks')
   if(key!==version||!current())return
   out.textContent=items.length?'':'No blocked accounts.'
   for(const {peer,name} of items){
    const btn=document.createElement('button')
    btn.textContent='Unblock '+(name||'member '+peer)
    btn.style.cssText='display:block;min-height:44px;margin-top:6px'
    btn.onclick=()=>change(peer,false,name||'member')
    list.append(btn)
   }
  }catch(err){out.textContent=err.message}
 }
 const more=bell.querySelector('.floor-extras')
 if(more)more.append(details)
 else bell.after(details)
}
