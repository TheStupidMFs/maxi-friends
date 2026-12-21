import {verifyEvent} from './plus.js'
const site='https://maxifriends.com/merch/'
const check=(condition,message='This action is unavailable.',status=409)=>{if(!condition)throw Object.assign(Error(message),{status})}
const idOk=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)
const money=n=>Number.isSafeInteger(n)&&n>=0
const query=(e,sql,...a)=>e.DB.prepare(sql).bind(...a)
const mode=e=>e.MERCH_MODE
const live=e=>mode(e)==='live'
const ready=e=>['test','live'].includes(mode(e))&&e.MERCH_KEY?.startsWith('rk_'+mode(e)+'_')&&e.MERCH_PUBLIC?.startsWith('pk_'+mode(e)+'_')&&e.MERCH_HOOK?.startsWith('whsec_')&&(!live(e)||e.MERCH_PRINTIFY_TOKEN&&/^\d+$/.test(e.MERCH_SHOP))
const schema=e=>e.DB.batch([
 'CREATE TABLE IF NOT EXISTS mm_sellers(mode,hub,owner,account,PRIMARY KEY(mode,hub),UNIQUE(mode,account))',
 'CREATE TABLE IF NOT EXISTS mm_items(mode,drop_id INTEGER,owner,hub,asset,gate,product,state,info,shop,PRIMARY KEY(mode,drop_id),UNIQUE(mode,product))',
 "CREATE TABLE IF NOT EXISTS mm_sales(id TEXT PRIMARY KEY,mode,buyer,drop_id,variant,price,shipping,product,account,state,created,due,session UNIQUE,intent UNIQUE,printer UNIQUE,transfer UNIQUE,share DEFAULT 0,lease DEFAULT 0,token,flag DEFAULT 0)",
 'CREATE INDEX IF NOT EXISTS mm_due ON mm_sales(mode,due)',
 "CREATE UNIQUE INDEX IF NOT EXISTS mm_single ON mm_sales(mode,buyer,drop_id) WHERE state IN ('starting','open')"
].map(s=>e.DB.prepare(s)))
async function remote(url,headers,body){
 const res=await fetch(url,{method:body?'POST':'GET',headers,body,redirect:'manual',signal:AbortSignal.timeout(15000)})
 check(res.ok,'The provider could not complete this step. Check setup or review the order.',409)
 return res.json()
}
const stripe=(e,path,params,key)=>remote('https://api.stripe.com/v1/'+path,{
 Authorization:'Bearer '+e.MERCH_KEY,'Stripe-Version':'2026-11-18.endive','Content-Type':'application/x-www-form-urlencoded',
 ...(key?{'Idempotency-Key':'mf-merch-'+key}:{})
},params?new URLSearchParams(params):undefined)
function print(e,path,body){
 check(live(e)&&e.MERCH_PRINTIFY_TOKEN&&/^\d+$/.test(e.MERCH_SHOP))
 return remote('https://api.printify.com/v1/shops/'+e.MERCH_SHOP+'/'+path+'.json',{
  Authorization:'Bearer '+e.MERCH_PRINTIFY_TOKEN,'User-Agent':'MaxiFriends/1.0','Content-Type':'application/json'
 },body?JSON.stringify(body):undefined)
}
async function owner(e,hub){
 if(hub==='house')return {asset:'house',applicant:0}
 const c=await query(e,"SELECT token_claims.asset,token_claims.applicant FROM token_claims JOIN employees ON applicant=employees.id WHERE token_claims.id=? AND token_claims.state='approved' AND employees.status='ACTIVE' AND is_public=1",hub).first()
 check(c&&!c.asset.startsWith('sandbox:'),'Community approval required.',403)
 return c
}
async function access(e,hub,user,manager){
 const c=await owner(e,hub)
 if(hub==='house')await manager()
 else check(user.employee_id===c.applicant,'Collection owner required.',403)
 return c
}
async function eligible(e,row,s,h){
 if(!row.gate)return
 const w=s.wallet_address
 check(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(w||''),'Sign in with your holder wallet.',403)
 if(row.hub==='house'){
  check((await h.ownedNfts(w,e.HELIUS_API_KEY)).length,'A Stupid MFs NFT is required.',403)
  return
 }
 check(/^solana:[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(row.asset)&&e.HELIUS_API_KEY,'Holder verification unavailable.',403)
 const mint=row.asset.slice(7)
 const r=await remote('https://mainnet.helius-rpc.com/?api-key='+encodeURIComponent(e.HELIUS_API_KEY),{'Content-Type':'application/json'},JSON.stringify({jsonrpc:'2.0',id:1,method:'getTokenAccountsByOwner',params:[w,{mint},{encoding:'jsonParsed',commitment:'finalized'}]}))
 check(r.result?.value?.some(a=>{
  const i=a.account?.data?.parsed?.info
  return i?.mint===mint&&i.owner===w&&/^\d+$/.test(i.tokenAmount?.amount)&&BigInt(i.tokenAmount.amount)>0n
 }),'This drop requires a positive balance of the community token.',403)
}
function describe(p){
 check(p?.id&&Array.isArray(p.variants))
 const variants=p.variants.filter(v=>v.is_enabled&&v.is_available===true&&Number.isSafeInteger(v.id)&&money(v.price)&&v.price>=100&&v.price<=50000&&money(v.cost)&&v.price>v.cost).map(v=>({id:v.id,label:v.title,price:v.price}))
 check(variants.length,'No sellable variants. Check stock and pricing.')
 return {title:p.title,photo:p.images?.find(i=>i.is_default)?.src||p.images?.[0]?.src||'',variants}
}
async function seller(e,hub,c){
 const saved=await query(e,'SELECT account FROM mm_sellers WHERE mode=? AND hub=? AND owner=?',mode(e),hub,c.applicant).first()
 if(!saved)return null
 const a=await stripe(e,'accounts/'+saved.account)
 check(a.id===saved.account&&a.metadata?.hub===hub&&a.metadata?.owner===String(c.applicant),'Verify the payout account.')
 return {account:a.id,enabled:a.capabilities?.transfers==='active'&&a.payouts_enabled===true}
}
async function connect(e,hub,c){
 check(hub!=='house')
 let a=await seller(e,hub,c)
 if(!a){
  const account=await stripe(e,'accounts',{country:'US','controller[fees][payer]':'application','controller[losses][payments]':'application','controller[stripe_dashboard][type]':'express','controller[requirement_collection]':'stripe','capabilities[transfers][requested]':'true','metadata[hub]':hub,'metadata[owner]':c.applicant},'seller-'+hub+'-'+c.applicant)
  check(/^acct_\w+$/.test(account.id))
  await query(e,'INSERT OR IGNORE INTO mm_sellers VALUES(?,?,?,?)',mode(e),hub,c.applicant,account.id).run()
  a=await seller(e,hub,c)
 }
 check(a)
 if(a.enabled)return {enabled:true}
 const link=await stripe(e,'account_links',{account:a.account,type:'account_onboarding',refresh_url:site+'?setup=retry',return_url:site+'?setup=return'},crypto.randomUUID())
 check(/^https:\/\/connect\.stripe\.com\//.test(link.url))
 return {url:link.url}
}
const product=(e,id)=>print(e,'products/'+id)
async function publish(e,b,preview=false){
 const d=await query(e,"SELECT * FROM merch_drops WHERE id=? AND phase='vote'",b.drop).first()
 check(d&&(preview||b.confirm===true)&&typeof b.holders==='boolean'&&b.revision===d.revision,'Review this design again.')
 const c=await owner(e,d.hub)
 check(!b.holders||d.hub==='house'||/^solana:[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(c.asset),'Holder verification is currently available on Solana.')
 if(d.hub!=='house')check((await seller(e,d.hub,c))?.enabled,'Finish community payout setup first.')
 let p
 if(live(e)){
  check(e.MERCH_PUBLISH==='yes'&&idOk(b.product))
  const shops=await remote('https://api.printify.com/v1/shops.json',{Authorization:'Bearer '+e.MERCH_PRINTIFY_TOKEN,'User-Agent':'MaxiFriends/1.0'})
  check(shops.some(x=>String(x.id)===e.MERCH_SHOP&&x.sales_channel==='custom_integration'),'Use a Printify custom API shop for MAXI Merch.')
  p=await product(e,b.product)
  check(p.id===b.product&&!p.visible&&!p.is_locked&&!p.external?.id&&p.tags?.includes('maxi-'+d.id),'Use an unpublished Printify draft tagged maxi-'+d.id+'.')
 }else p={id:'sample-'+d.id,title:JSON.parse(d.details).title,variants:[{id:1,title:'Sample · M',price:3500,cost:1500,is_enabled:true,is_available:true}]}
 const info=describe(p)
 const bytes=new TextEncoder().encode(JSON.stringify([mode(e),e.MERCH_SHOP,d.id,d.revision,b.holders,p.id,p.updated_at,p.print_areas,info.title,info.variants,p.variants.map(v=>v.cost)]))
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('')
 if(preview)return {info,digest,asset:c.asset,shop:live(e)?e.MERCH_SHOP:'Sandbox'}
 if(live(e))check(digest===b.digest,'The product changed. Preview the latest version before publishing.')
 const change=await query(e,"INSERT OR IGNORE INTO mm_items SELECT ?,id,?,hub,?,?,?,'publishing',?,? FROM merch_drops WHERE id=? AND revision=? AND phase='vote'",mode(e),c.applicant,c.asset,+b.holders,p.id,JSON.stringify(info),String(e.MERCH_SHOP||''),d.id,d.revision).run()
 check(change.meta.changes,'Already submitted. Review before retrying.')
 if(live(e)){
  await print(e,'products/'+p.id+'/publish',{title:true,description:true,images:true,variants:true,tags:true,keyFeatures:true,shipping_template:true})
  await print(e,'products/'+p.id+'/publishing_succeeded',{external:{id:'maxi-'+d.id,handle:site+'?drop='+d.id}})
 }
 await query(e,"UPDATE mm_items SET state='listed' WHERE mode=? AND drop_id=? AND state='publishing'",mode(e),d.id).run()
 return {listed:true}
}
function samples(e){
 if(live(e))return []
 return [0,1].map(gate=>({drop_id:900000001+gate,hub:'house',owner:0,shop:String(e.MERCH_SHOP||''),asset:'house',gate,product:'sample-private-'+gate,info:JSON.stringify({title:gate?'Sandbox · NFT holder tee':'Sandbox · Classic tee',variants:[{id:1,label:'Sample M',price:3500}]})}))
}
const item=(e,id)=>samples(e).find(i=>i.drop_id===id)||query(e,"SELECT i.* FROM mm_items i JOIN merch_drops d ON i.drop_id=d.id WHERE i.mode=? AND i.drop_id=? AND i.state='listed' AND d.phase='vote'",mode(e),id).first()
async function active(e,row){
 check(row&&row.shop===String(e.MERCH_SHOP||''),'Drop unavailable.')
 const c=await owner(e,row.hub)
 check(c.asset===row.asset&&c.applicant===row.owner,'Community ownership changed.')
 return c
}
async function start(e,b,user,h){
 const r=await item(e,b.drop),c=await active(e,r)
 await eligible(e,r,user,h)
 const a=r.hub==='house'?null:await seller(e,r.hub,c)
 check(!r.owner||a?.enabled,'Community payouts are paused.')
 const info=JSON.parse(r.info),v=info.variants.find(x=>x.id===b.variant)
 check(v,'Choose a variant.')
 if(live(e)){
  const p=await product(e,r.product)
  check(p.id===r.product&&p.external?.id==='maxi-'+r.drop_id&&describe(p).variants.some(x=>x.id===v.id&&x.price===v.price),'Stock or pricing changed.')
 }
 const shipping=Number(e.MERCH_US_SHIPPING)
 check(money(shipping)&&shipping<=5000,'Shipping is not configured.')
 const id=crypto.randomUUID(),now=Date.now()
 const made=await query(e,"INSERT OR IGNORE INTO mm_sales(id,mode,buyer,drop_id,variant,price,shipping,product,account,state,created,due) VALUES(?,?,?,?,?,?,?,?,?,'starting',?,?)",id,mode(e),user.employee_id,b.drop,v.id,v.price,shipping,r.product,a?.account||'',now,now+3600000).run()
 const o=await query(e,"SELECT * FROM mm_sales WHERE mode=? AND drop_id=? AND buyer=? AND state IN ('starting','open')",mode(e),b.drop,user.employee_id).first()
 check(o&&o.variant===v.id&&o.price===v.price&&o.shipping===shipping&&o.account===(a?.account||''),'Another checkout is pending. Wait for it to expire.')
 if(!made.meta.changes)check(o.session,'Checkout is being prepared. Check your orders before retrying.')
 const cs=o.session?await stripe(e,'checkout/sessions/'+o.session):await stripe(e,'checkout/sessions',{
  mode:'payment',ui_mode:'embedded_page',return_url:site+'?order='+id,client_reference_id:id,
  'allowed_payment_method_types[0]':'card','automatic_tax[enabled]':String(live(e)),
  'shipping_address_collection[allowed_countries][0]':'US','phone_number_collection[enabled]':'true',
  'shipping_options[0][shipping_rate_data][type]':'fixed_amount',
  'shipping_options[0][shipping_rate_data][fixed_amount][amount]':shipping,
  'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'usd',
  'shipping_options[0][shipping_rate_data][display_name]':'US standard',
  'shipping_options[0][shipping_rate_data][tax_behavior]':'exclusive',
  'line_items[0][price_data][currency]':'usd','line_items[0][price_data][tax_behavior]':'exclusive',
  'line_items[0][price_data][product_data][name]':(info.title+' / '+v.label).slice(0,200),
  'line_items[0][price_data][product_data][tax_code]':live(e)?e.MERCH_TAX_CODE:'txcd_99999999',
  'line_items[0][price_data][unit_amount]':v.price,'line_items[0][quantity]':1,
  'metadata[merch]':id,'payment_intent_data[metadata][merch]':id,'payment_intent_data[transfer_group]':id,expires_at:Math.floor(now/1000)+2100
 },id)
 check(cs.livemode===live(e)&&cs.client_reference_id===o.id&&cs.status==='open'&&cs.client_secret&&idOk(cs.id),'Check your order status.')
 if(!o.session)check((await query(e,"UPDATE mm_sales SET state='open',session=?,due=? WHERE id=? AND state='starting'",cs.id,now+60000,id).run()).meta.changes)
 return {order:o.id,clientSecret:cs.client_secret,key:e.MERCH_PUBLIC}
}
export function netShare(o,order,fee){
 const lines=order.line_items
 check(lines?.length===1&&lines[0].quantity===1&&Number(lines[0].variant_id)===o.variant&&lines[0].product_id===o.product)
 const cost=lines[0].cost
 check([o.price,o.shipping,fee,cost,order.total_shipping,order.total_tax].every(money)&&cost>0)
 const net=o.price+o.shipping-fee-cost-order.total_shipping-order.total_tax
 return Math.floor(Math.max(0,net)*80/100)
}
function address(cs){
 const ship=cs.collected_information?.shipping_details
 const a=ship?.address,u=cs.customer_details,n=ship?.name?.trim().split(/\s+/)
 check(a?.country==='US'&&a.line1&&a.city&&a.state&&a.postal_code&&n?.length>1&&u?.email,'Check the shipping address.')
 return {first_name:n.shift(),last_name:n.join(' '),address1:a.line1,address2:a.line2||'',country:'US',region:a.state,city:a.city,zip:a.postal_code,email:u.email,phone:u.phone||''}
}
// A provider timeout after a non-idempotent print submission must never trigger a second print.
export async function advance(e,o,now=Date.now()){
 if(!o||o.mode!==mode(e)||!ready(e))return
 const t=crypto.randomUUID()
 const sql=(s,...a)=>query(e,s,...a)
 if(!(await sql('UPDATE mm_sales SET token=?,lease=? WHERE id=? AND lease<? AND state=? AND flag=?',t,now+180000,o.id,now,o.state,o.flag).run()).meta.changes)return
 const save=async(state,wait,fields={})=>{
  const keys=Object.keys(fields)
  check((await sql("UPDATE mm_sales SET state=?,due=CASE WHEN flag=1 AND ?='sent' THEN 0 ELSE ? END,lease=0,token=NULL"+keys.map(k=>','+k+'=?').join('')+' WHERE id=? AND token=?',state,state,wait===null?null:now+wait,...Object.values(fields),o.id,t).run()).meta.changes)
 }
 try{
  if(['starting','printing','sending'].includes(o.state))return await save('review',null)
  if(!o.session||['expired','review','reversed','held'].includes(o.state))return
  const cs=await stripe(e,'checkout/sessions/'+o.session)
  check(cs.id===o.session&&cs.livemode===live(e)&&cs.client_reference_id===o.id&&cs.metadata?.merch===o.id&&cs.mode==='payment')
  if(cs.status==='expired'&&o.state==='open')return await save('expired',null)
  if(cs.status==='open'&&o.state==='open')return await save('open',300000)
  const total=o.price+o.shipping+cs.total_details?.amount_tax
  check(cs.status==='complete'&&cs.payment_status==='paid'&&cs.currency==='usd'&&money(cs.total_details?.amount_tax)&&cs.amount_total===total&&cs.amount_subtotal===o.price&&cs.total_details.amount_shipping===o.shipping&&idOk(cs.payment_intent)&&(!live(e)||cs.automatic_tax?.status==='complete'))
  const pi=await stripe(e,'payment_intents/'+cs.payment_intent+'?expand[]=latest_charge.balance_transaction')
  const charge=pi.latest_charge
  check(pi.id===cs.payment_intent&&pi.metadata?.merch===o.id&&pi.status==='succeeded'&&pi.currency==='usd'&&pi.amount_received===total&&charge?.paid&&charge.captured&&charge.amount===total&&charge.currency==='usd'&&charge.livemode===live(e)&&idOk(charge.id))
  if(o.flag||charge.disputed||charge.refunded||charge.amount_refunded!==0){
   if(o.transfer&&o.state==='sent'){
    const reversal=await stripe(e,'transfers/'+o.transfer+'/reversals',{amount:o.share},'reverse-'+o.id)
    check(reversal.id&&reversal.amount===o.share)
    return await save('reversed',null)
   }
   return await save('held',null,{intent:pi.id})
  }
  if(o.state==='sent')return await save('sent',null)
  if(o.state==='open'){
   const r=await item(e,o.drop_id)
   await active(e,r)
   check(r.product===o.product)
   if(live(e)){
    const fresh=await product(e,o.product)
    check(fresh.external?.id==='maxi-'+o.drop_id&&describe(fresh).variants.some(v=>v.id===o.variant&&v.price===o.price))
   }
   if(!live(e))return await save('test_paid',null,{intent:pi.id})
   const body={external_id:o.id,line_items:[{product_id:o.product,variant_id:o.variant,quantity:1}],shipping_method:1,send_shipping_notification:true,address_to:address(cs)}
   check((await sql("UPDATE mm_sales SET state='printing',intent=? WHERE id=? AND token=? AND flag=0 AND state='open'",pi.id,o.id,t).run()).meta.changes)
   const order=await print(e,'orders',body)
   check(idOk(order.id))
   return await save('submitted',600000,{printer:order.id})
  }
  if(!live(e)||!o.printer)return await save('review',null)
  const source=await sql('SELECT shop FROM mm_items WHERE mode=? AND drop_id=?',mode(e),o.drop_id).first()
  check(source?.shop===e.MERCH_SHOP)
  const order=await print(e,'orders/'+o.printer)
  check(order.id===o.printer&&(order.external_id||order.metadata?.shop_order_id)===o.id&&o.intent===pi.id)
  if(['canceled','cancelled','has-issues'].includes(order.status)||order.status==='on-hold'&&now-o.created>2*86400000)return await save('review',null)
  const times=order.shipments?.map(s=>Date.parse(s.delivered_at||''))||[]
  if(order.status!=='fulfilled'||!times.length||times.some(v=>!Number.isFinite(v)||v<o.created||v>now))return await save('submitted',3600000)
  if(!o.account)return await save('delivered',null)
  const due=Math.max(...times)+14*86400000
  if(now<due)return await save('delivered',due-now)
  if(e.MERCH_PAYOUTS!=='yes')return await save('delivered',3600000)
  const r=await sql('SELECT * FROM mm_items WHERE mode=? AND drop_id=?',mode(e),o.drop_id).first()
  const a=await seller(e,r.hub,await active(e,r))
  check(a?.enabled&&a.account===o.account&&charge.balance_transaction?.currency==='usd')
  const share=netShare(o,order,charge.balance_transaction.fee)
  if(!share)return await save('no_margin',null)
  check((await sql("UPDATE mm_sales SET state='sending',share=? WHERE id=? AND token=? AND flag=0",share,o.id,t).run()).meta.changes)
  const tr=await stripe(e,'transfers',{destination:o.account,amount:share,currency:'usd',source_transaction:charge.id,transfer_group:o.id,'metadata[merch]':o.id},'pay-'+o.id)
  check(idOk(tr.id)&&tr.amount===share&&tr.destination===o.account)
  await save('sent',null,{transfer:tr.id,share})
 }catch{
  await save('review',null)
 }finally{
  await sql('UPDATE mm_sales SET lease=0,token=NULL WHERE id=? AND token=?',o.id,t).run()
 }
}
export async function processMerch(e){
 if(!ready(e))return
 await schema(e)
 const rows=await query(e,'SELECT * FROM mm_sales WHERE mode=? AND due<=? AND lease<? ORDER BY due LIMIT 4',mode(e),Date.now(),Date.now()).all()
 for(const o of rows.results)await advance(e,o)
}
export const allowed=(e,id)=>ready(e)&&(live(e)||!!id&&String(e.MERCH_TESTERS||'').split(',').includes(String(id)))
const enabled=e=>e.MERCH_CHECKOUT==='yes'&&/^\d{1,4}$/.test(e.MERCH_US_SHIPPING||'')&&money(Number(e.MERCH_US_SHIPPING))&&(!live(e)||/^txcd_\d{8}$/.test(e.MERCH_TAX_CODE||''))
export async function merchApi(request,url,e,cors,h){
 const q=(sql,...a)=>query(e,sql,...a)
 const ok=data=>h.json({success:true,...data},200,cors)
 const action=url.pathname.slice('/merch-api/'.length)
 const get=request.method==='GET'
 if(action==='list'&&!ready(e))return ok({items:[]})
 check(ready(e),'Merch payments are off.',404)
 if(action==='events'){
  check(request.method==='POST','POST required.',405)
  const event=await verifyEvent(request,e.MERCH_HOOK,live(e)),obj=event.data.object
  await schema(e)
  if(['charge.dispute.created','charge.dispute.updated','charge.refunded','refund.created','refund.updated'].includes(event.type)&&idOk(obj.payment_intent)){
   await q("UPDATE mm_sales SET flag=1,due=? WHERE mode=? AND intent=? AND state NOT IN ('held','review','reversed','test_paid')",Date.now(),mode(e),obj.payment_intent).run()
  }
  if(['checkout.session.completed','checkout.session.expired'].includes(event.type)&&idOk(obj.id)){
   await q("UPDATE mm_sales SET due=? WHERE mode=? AND session=? AND state='open'",Date.now(),mode(e),obj.id).run()
   const row=await q("SELECT * FROM mm_sales WHERE mode=? AND session=? AND state='open'",mode(e),obj.id).first()
   if(row)await advance(e,row)
  }
  return ok({})
 }
 check(get||request.method==='POST','Unsupported method.',405)
 await h.securityRateLimit(request,e,'merch-flow-'+(get?'read':'write'),get?120:24,600)
 const user=await (action==='list'?h.optionalSession:h.requireSession)(request,e)
 const uid=user?.employee_id
 if(action==='list'&&!allowed(e,uid))return ok({items:[]})
 check(allowed(e,uid),'Checkout unavailable.',403)
 await schema(e)
 const manager=()=>h.requireManager(request,e)
 if(action==='list'&&get){
  const rows=await q("SELECT i.* FROM mm_items i JOIN merch_drops d ON i.drop_id=d.id WHERE i.mode=? AND i.state='listed' AND d.phase='vote' AND (?='' OR i.drop_id=?) ORDER BY d.id DESC LIMIT 30",mode(e),url.searchParams.get('drop')||'',Number(url.searchParams.get('drop'))||0).all()
  const items=[]
  for(const r of [...samples(e).filter(i=>!url.searchParams.has("drop")||i.drop_id===Number(url.searchParams.get("drop"))),...rows.results]){
   try{await active(e,r)}catch{continue}
   items.push({...JSON.parse(r.info),drop:r.drop_id,gate:r.gate,asset:r.asset})
  }
  return ok({items,mode:mode(e),checkout:enabled(e),shipping:Number(e.MERCH_US_SHIPPING)||0})
 }
 if(action==='orders'&&get){
  return ok({orders:(await q("SELECT id,drop_id,state,created FROM mm_sales WHERE mode=? AND buyer=? ORDER BY created DESC LIMIT 30",mode(e),uid).all()).results})
 }
 if(action==='review'&&get){
  await manager()
  const drops=await q("SELECT d.id,d.hub,d.details,d.revision,i.state,i.product FROM merch_drops d LEFT JOIN mm_items i ON d.id=i.drop_id AND i.mode=? WHERE d.phase='vote' ORDER BY d.id DESC LIMIT 40",mode(e)).all()
  const orders=await q("SELECT id,drop_id,state,share,printer,transfer,flag FROM mm_sales WHERE mode=? ORDER BY created DESC LIMIT 50",mode(e)).all()
  return ok({drops:drops.results.map(d=>({...d,details:JSON.parse(d.details).title})),orders:orders.results})
 }
 check(!get,'POST required.',405)
 const b=await h.readJson(request,4096)
 if(action==='connect'||action==='earnings'){
  check(/^\d+$/.test(b.hub))
  const hub=String(b.hub),c=await access(e,hub,user,manager)
  if(action==='connect')return ok(await connect(e,hub,c))
  return ok({enabled:!!(await seller(e,hub,c))?.enabled,rows:(await q("SELECT s.drop_id,s.state,s.share FROM mm_sales s JOIN mm_items i ON i.drop_id=s.drop_id AND i.mode=s.mode WHERE i.mode=? AND i.hub=? AND i.owner=? ORDER BY s.created DESC LIMIT 50",mode(e),hub,uid).all()).results})
 }
 check(Number.isSafeInteger(b.drop)&&b.drop>0,'Invalid design.',400)
 if(action==='publish'||action==='preview'){
  await manager()
  return ok(await publish(e,b,action==='preview'))
 }
 if(action==='pause'){
  await manager()
  await q("UPDATE mm_items SET state='paused' WHERE mode=? AND drop_id=? AND state='listed'",mode(e),b.drop).run()
  return ok({})
 }
 if(action==='buy'){
  check(enabled(e),'Checkout paused.')
  return ok(await start(e,b,user,h))
 }
 check(false,'Unknown step.',404)
}
