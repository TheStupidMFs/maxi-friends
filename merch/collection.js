import {mount} from './studio.js?v=2'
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
 const img=add(tile,'img','',{alt:p.title,loading:'lazy',referrerPolicy:'no-referrer'})
 let index=0
 if(p.images.length)img.src=p.images[0];else img.hidden=true
 img.onerror=()=>{img.hidden=true}
 if(p.images.length>1){
  const next=add(tile,'button','1 / '+p.images.length+' Next',{type:'button'})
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
  grid.replaceChildren(...products.map(product))
 }catch(err){
  grid.textContent=(err.message?.match(/^(Store inventory|The store|Could not reach|No items)/)?err.message:'Inventory is temporarily unavailable.')+' You can still visit the official shop above.'
  add(grid,'button','Retry',{onclick:load})
 }
}
load()
mount(document.querySelector('#studio'),body=>api('house',body),'The Stupid MFs')
import('./commerce.js?v=1').then(m=>m.store(document.querySelector('#drops'))).catch(()=>{
 if(location.search)document.querySelector('#drops').append('Could not refresh community drops. Please retry.')
})
