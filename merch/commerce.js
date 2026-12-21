import {mock} from './studio.js?v=two1'
const base='https://maxi-friends-beta.foolyonsol.workers.dev/merch-api/'
const token=()=>localStorage.getItem('maxi.employee.session.v1')
const usd=n=>'$'+(n/100).toFixed(2)
const el=(root,tag,text,props={})=>{
 const n=document.createElement(tag)
 Object.assign(n,{textContent:text,...props})
 root.append(n)
 return n
}
async function api(path,data){
 const session=token()
 const res=await fetch(base+path,{credentials:'omit',redirect:'error',cache:'no-store',method:data?'POST':'GET',headers:{...(session?{Authorization:'Bearer '+session}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(24000)})
 const r=await res.json()
 if(!res.ok||!r.success)throw Error(r.error||'Try again later.')
 return r
}
function action(root,label,fn){
 const button=el(root,'button',label,{type:'button'})
 const status=el(root,'div','')
 status.setAttribute('role','status')
 button.onclick=async ev=>{
  ev.stopPropagation()
  button.disabled=true
  status.textContent='Working…'
  try{status.textContent=await fn()||''}
  catch(err){status.textContent=err.message}
  finally{button.disabled=false}
 }
}
export function controls(root,hub){
 if(hub==='house'){
  el(root,'a','Manage Printify releases',{href:'/merch/?manage=1',className:'mm-link'})
  return
 }
 const panel=el(root,'details','')
 el(panel,'summary','Community payouts')
 el(panel,'p','US communities receive 80% of net proceeds after production, shipping, supplier tax and Stripe processing fees. Transfers to Stripe start 14 days after confirmed delivery. Refunds and disputes can hold or reverse transfers.')
 action(panel,'Set up payouts with Stripe',async()=>{
  const r=await api('connect',{hub})
  if(r.enabled)return 'Your account can receive transfers.'
  location.assign(r.url)
 })
 const earnings=el(panel,'div','')
 action(panel,'Check earnings',async()=>{
  const r=await api('earnings',{hub})
  earnings.replaceChildren()
  for(const o of r.rows)el(earnings,'p','#'+o.drop_id+' · '+o.state+' · '+usd(o.share))
  return r.enabled?'Payouts connected.':'Complete Stripe setup.'
 })
 el(panel,'a','Browse drops',{href:'/merch/#drops'})
}
async function review(root,mode){
 const r=await api('review')
 el(root,'h2','Release desk')
 el(root,'p',mode==='test'?'Sandbox · Sample items only. No real orders.':'Prepare a print-ready draft in the configured Printify API shop. Tag it maxi- followed by the design number. Check artwork, rights, pricing and shipping before publishing.')
 for(const d of r.drops){
  const box=el(root,'details','')
  el(box,'summary','#'+d.id+' · '+d.details+' · '+(d.hub==='house'?'The Stupid MFs':'Community '+d.hub)+' · '+(d.state||'Unlisted'))
  if(d.state==='listed')action(box,'Pause sales',async()=>{await api('pause',{drop:d.id});location.reload()})
  if(d.state)continue
  const product=el(el(box,'label','Printify product ID · tag maxi-'+d.id),'input','',{hidden:mode==='test'})
  const gate=el(el(box,'label','Holders only'),'input','',{type:'checkbox'})
  const rights=el(el(box,'label','I confirmed artwork rights, product options, shipping and pricing.'),'input','',{type:'checkbox'})
  const preview=el(box,'div','')
  let digest
  if(mode==='live'){
   const clear=()=>{digest=null;rights.checked=false;preview.replaceChildren()}
   product.oninput=gate.onchange=clear
   action(box,'Preview Printify product',async()=>{
    clear()
    const a=await api('preview',{drop:d.id,product:product.value.trim(),holders:gate.checked,revision:d.revision})
    digest=a.digest
    el(preview,'strong',a.info.title+' · Shop '+a.shop)
    el(preview,'p',a.asset+' · '+(gate.checked?'Holders only':'Public'))
    if(/^https:\/\//.test(a.info.photo))el(preview,'img','',{width:200,src:a.info.photo,alt:a.info.title,referrerPolicy:'no-referrer'})
    for(const v of a.info.variants)el(preview,'p',v.label+' · '+usd(v.price))
   })
  }
  action(box,mode==='live'?'Publish to Printify and MAXI Merch':'List sample',async()=>{
   if(mode==='live'&&!digest)return 'Preview the product first.'
   if(!rights.checked)return 'Confirm the product details first.'
   if(!confirm('Release design #'+d.id+(gate.checked?' to holders only?':' for everyone?')))return ''
   await api('publish',{drop:d.id,product:product.value.trim(),holders:gate.checked,revision:d.revision,confirm:true,digest})
   location.reload()
  })
 }
 el(root,'h3','Recent orders')
 for(const o of r.orders)el(root,'p',o.id+' · '+o.state+' · '+usd(o.share)+(o.printer?' · Printify '+o.printer:'')+(o.transfer?' · '+o.transfer:'')+(o.flag?' · Review refund or dispute':''))
}
let sdk
function stripe(){
 return sdk??=new Promise((resolve,reject)=>{
  const s=el(document.head,'script','')
  s.onload=()=>resolve(window.Stripe)
  s.onerror=()=>{sdk=null;reject(Error('Could not load Stripe. Check your connection.'))}
  s.src='https://js.stripe.com/endive/stripe.js'
 })
}
async function checkout(item,id){
 if(!token()){
  sessionStorage.setItem('maxi.auth.return','/merch/?drop='+item.drop)
  sessionStorage.setItem('maxi.guest.signin','1')
  location.assign('/')
  return
 }
 const Stripe=await stripe()
 const r=await api('buy',{drop:item.drop,variant:id})
 const dialog=el(document.body,'dialog','',{className:'mm mm-pay'})
 el(dialog,'button','Close checkout',{type:'button',onclick:()=>dialog.close()})
 el(dialog,'h2',item.title)
 const frame=el(dialog,'div','')
 const session=await Stripe(r.key).createEmbeddedCheckoutPage({fetchClientSecret:async()=>r.clientSecret})
 dialog.onclose=()=>{session.destroy();dialog.remove()}
 dialog.showModal()
 session.mount(frame)
}
export async function store(root){
 const args=new URLSearchParams(location.search)
 if(args.has('setup'))el(root,'p','Return to your Community Studio and check earnings to confirm Stripe setup.')
 const drop=Number(args.get('drop'))
 const r=await api('list'+(drop?'?drop='+drop:''))
 if(!r.mode)return
 if(r.mode==='test')el(root,'p','Sandbox · No real purchases or payouts.')
 if(args.has('manage'))await review(root,r.mode)
 if(token()){
  const panel=el(root,'details','',{open:args.has('order')})
  el(panel,'summary','My merch orders')
  const target=el(panel,'div','')
  const refresh=async()=>{
   const {orders}=await api('orders')
   target.replaceChildren()
   for(const o of orders)el(target,'p','Drop #'+o.drop_id+' · '+o.state.replaceAll('_',' ')+' · '+o.id)
   return orders.length?'':'No orders yet.'
  }
  action(panel,'Refresh orders',refresh)
  if(panel.open)await refresh()
 }
 if(!r.items.length){if(drop)el(root,'p','This drop is unavailable.');return}
 el(root,'h2','Community drops')
 el(root,'p','One piece per order · US shipping '+usd(r.shipping)+' · Tax calculated at checkout')
 const grid=el(root,'div','',{className:'mm-grid'})
 for(const i of r.items){
  const box=el(grid,'article','')
  if(/^https:\/\//.test(i.photo))el(box,'img','',{src:i.photo,alt:i.title,loading:'lazy',referrerPolicy:'no-referrer'})
  else if(r.mode==='test')box.innerHTML=mock({item:'Tee',color:i.gate?'Ink':'Cream',title:i.gate?'MF ★':'MAXI'})
  el(box,'small',i.asset==='house'?'THE STUPID MFs':i.asset)
  el(box,'h3',i.title)
  if(i.gate)el(box,'p',i.asset==='house'?'Stupid MFs NFT required':'Token holders only · Sign in with your wallet')
  const select=el(el(box,'label','Choose an option'),'select','')
  for(const v of i.variants)el(select,'option',v.label+' · '+usd(v.price),{value:v.id})
  if(r.checkout)action(box,token()?'Checkout here':'Sign in to buy',()=>checkout(i,Number(select.value)))
  else el(box,'p','Sales paused')
 }
}
