import {mount,demo,mock} from './studio.js?v=two1'
const base='https://maxi-friends-beta.foolyonsol.workers.dev/token/community/merch-'
const token=()=>localStorage.getItem('maxi.employee.session.v1')
window.MF={token,login(){sessionStorage.setItem('maxi.auth.return','/merch/#studio');sessionStorage.setItem('maxi.guest.signin','1');location.assign('/')}}
async function api(path,body){
 const session=path==='house'&&token()
 const res=await fetch(base+path,{method:body?'POST':'GET',headers:{...(session?{Authorization:'Bearer '+session}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(11000)})
 if(session)window.MFAccount?.checkResponse(session,res)
 const data=await res.json()
 if(!res.ok||!data.success)throw Error(data.error||'Please try again.')
 return data
}
const grid=document.querySelector('#goods')
function add(parent,tag,text,props={}){
 const el=document.createElement(tag);Object.assign(el,{textContent:text,...props});parent.append(el);return el
}
function product(p){
 const tile=document.createElement('article')
 const frame=add(tile,'div','',{className:'mm-photo'})
 const img=add(frame,'img','',{alt:p.title,loading:'lazy',referrerPolicy:'no-referrer'})
 let index=0
 img.onerror=()=>{img.hidden=true;frame.classList.add('missing')}
 if(p.images.length)img.src=p.images[0];else img.onerror()
 img.onload=()=>frame.classList.remove('missing')
 if(p.images.length>1){
  const next=add(frame,'button','1 / '+p.images.length+' Next',{type:'button'})
  next.setAttribute('aria-label','Next photo of '+p.title)
  next.onclick=()=>{index=(index+1)%p.images.length;img.hidden=false;img.src=p.images[index];next.textContent=(index+1)+' / '+p.images.length+' Next'}
 }
 add(tile,'h3',p.title.replace(/ - Stupid Maxi Friends$/i,''))
 const select=add(tile,'select','')
 select.setAttribute('aria-label','Options for '+p.title)
 for(const v of p.variants)add(select,'option',v.label+' · $'+(v.price/100).toFixed(2))
 add(tile,'a','Open shop',{href:'https://www.stupidmfs.com/shop/',className:'mm-link'})
 return tile
}
async function load(){
 grid.textContent='Loading the collection…'
 try{
  const {products}=await api('catalog')
  if(!products.length)throw Error('No items are available right now.')
  catalog(products)
 }catch(err){
  grid.textContent=(err.message?.match(/^(Store inventory|The store|Could not reach|No items)/)?err.message:'Inventory is temporarily unavailable.')+' You can still visit the official shop above.'
  add(grid,'button','Retry',{onclick:load})
 }
}
load()
mount(document.querySelector('#studio'),body=>api('house',body),'The Stupid MFs')
import('./commerce.js?v=two1').then(async m=>{const root=document.querySelector('#drops');await m.store(root);if(root.querySelector('.mm-grid'))document.querySelector('#browse').href='#drops'}).catch(()=>{
 if(location.search)document.querySelector('#drops').append('Could not refresh community drops. Please retry.')
})
const lab=document.querySelector('#lab'),toggle=document.querySelector('[data-demo]')
toggle.onclick=()=>{
 lab.hidden=!lab.hidden
 toggle.setAttribute('aria-expanded',String(!lab.hidden))
 toggle.textContent=lab.hidden?'Try a design':'Hide preview'
 if(!lab.hidden){
  if(!lab.children.length)demo(lab)
  lab.scrollIntoView({block:'start'})
 }
}
const cover=document.querySelector('#cover')
cover.innerHTML=mock({item:'Tee',color:'Ink',title:'MAXI'})
function catalog(products){
 const featured=products.find(x=>x.images.length&&/tee|sleeve|hoodie|shirt/i.test(x.title))||products.find(x=>x.images.length)
 if(featured){
  const img=new Image()
  img.alt=featured.title
  img.referrerPolicy='no-referrer'
  img.onload=()=>{cover.replaceChildren(img);cover.parentElement.href='#piece-'+products.indexOf(featured)}
  img.src=featured.images[0]
 }
 const bar=document.querySelector('#filters'),query=bar.querySelector('input'),sort=bar.querySelector('select'),tabs=bar.querySelector('div')
 const type=p=>/hat|beanie|cap\b/i.test(p.title)?'Headwear':/shirt|tee|hoodie|sleeve|crewneck|jacket|sweat|tank/i.test(p.title)?'Tops':'Other'
 const price=p=>Math.min(...p.variants.map(v=>v.price))
 let active='All'
 function render(){
  for(const btn of tabs.children)btn.setAttribute('aria-pressed',String(btn.value===active))
  const list=products.filter(p=>(active==='All'||type(p)===active)&&p.title.toLowerCase().includes(query.value.trim().toLowerCase()))
  if(sort.selectedIndex)list.sort((a,b)=>(sort.selectedIndex===1?1:-1)*(price(a)-price(b)))
  grid.replaceChildren(...list.map(p=>Object.assign(product(p),{id:'piece-'+products.indexOf(p)})))
  if(!list.length)add(grid,'button','No matches · Clear filters',{onclick:reset})
 }
 function reset(){active='All';query.value='';sort.selectedIndex=0;render()}
 for(const key of new Set(['All',...products.map(type)]))add(tabs,'button',key,{value:key,onclick:()=>{active=key;render()}})
 cover.parentElement.onclick=reset
 query.oninput=sort.onchange=render
 bar.hidden=false
 render()
}
