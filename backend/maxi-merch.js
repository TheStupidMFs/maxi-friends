// The house collection has no token or claim. Never infer ownership from a ticker.
const fail=(status,message)=>{throw Object.assign(Error(message),{status})}
const source='https://maxi-mart-worker.foolyonsol.workers.dev/store/catalog'
let cached,loading
export function products(data){
 if(data?.mode!=='live'||!Array.isArray(data.products))return []
 const photo=s=>typeof s==='string'&&/^https:\/\//i.test(s)&&s.length<2048?s:''
 return data.products.slice(0,100).flatMap(p=>{
  if(!p?.title||!Array.isArray(p.variants))return []
  const variants=p.variants.filter(v=>(v?.available===true||v?.available===1)&&Number.isSafeInteger(Number(v.priceCents))&&v.priceCents>0)
   .map(v=>({label:String(v.title||'Standard').slice(0,100),price:Number(v.priceCents)}))
  const images=[...new Set([p.image,...(Array.isArray(p.images)?p.images:[]).map(i=>i?.src)].map(photo).filter(Boolean))].slice(0,10)
  return variants.length?[{title:String(p.title).slice(0,160),images,variants}]:[]
 })
}
export async function catalog(store){
 if(cached?.expires>Date.now())return cached.items
 if(!loading)loading=(async()=>{
  const req=new Request(source,{redirect:'manual',signal:AbortSignal.timeout(9000)})
  const res=await (store?store.fetch(req):fetch(req))
  if(!res.ok)fail(503,'Store inventory is unavailable ('+res.status+').')
  const data=await res.json()
  if(data.mode!=='live')fail(503,'The store is not accepting live orders.')
  const items=products(data)
  if(items.length)cached={expires:Date.now()+180000,items}
  return items
 })().catch(err=>{if(err.status===503)throw err;fail(503,'Could not reach the store. Please retry shortly.')}).finally(()=>{loading=null})
 return loading
}
const field=(v,n,min=0)=>{
 if(typeof v!=='string'||v.length>n||v.trim().length<min)fail(400,'Check your title, story and artist credit.')
 return v.trim()
}
export async function merch({commerce,db,hub,asset,id,mine,post,b,ok,now}){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const house=hub==='house'
 if(!house){
  const claim=await q("SELECT c.applicant FROM token_claims c JOIN employees e ON c.applicant=e.id WHERE c.id=? AND c.asset=? AND c.state='approved' AND e.is_public=1 AND e.status='ACTIVE'",hub,asset).first()
  if(!claim)fail(403,'This collection is unavailable.')
  mine=!!id&&id===claim.applicant
 }
 await db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS merch_drops(id INTEGER PRIMARY KEY AUTOINCREMENT,hub TEXT NOT NULL,details TEXT NOT NULL,phase TEXT NOT NULL,ends INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 1)"),
  db.prepare("CREATE INDEX IF NOT EXISTS merch_by_hub ON merch_drops(hub,id)"),
  db.prepare("CREATE TABLE IF NOT EXISTS merch_votes(drop_id INTEGER,member INTEGER,PRIMARY KEY(drop_id,member))")
 ])
 if(!post){
  const rows=(await q("SELECT d.*, (SELECT COUNT(*) FROM merch_votes WHERE drop_id=d.id) votes, EXISTS(SELECT 1 FROM merch_votes WHERE drop_id=d.id AND member=?) voted FROM merch_drops d WHERE hub=? AND phase!='archived' AND (?=1 OR phase='vote') ORDER BY id DESC LIMIT 12",id||0,String(hub),+mine).all()).results
  return ok({hub,commerce:!!commerce,manage:mine,drops:rows.map(r=>({...JSON.parse(r.details),id:r.id,phase:r.phase,ends:r.ends,revision:r.revision,votes:r.votes,voted:!!r.voted}))})
 }
 if(!id||!b||String(b.hub)!==String(hub))fail(409,'Reopen this collection.')
 const changed=async stmt=>{if(!(await stmt.run()).meta.changes)fail(409,'This drop changed or closed. Refresh the collection.');return ok()}
 if(b.action==='vote'){
  if(typeof b.value!=='boolean')fail(400,'Choose a vote.')
  const active="SELECT id FROM merch_drops WHERE id=? AND hub=? AND phase='vote' AND (ends=0 OR ends>?) AND revision=?"
  const args=[b.id,String(hub),now,b.revision]
  if(b.value)await q("INSERT OR IGNORE INTO merch_votes(drop_id,member) SELECT id,? FROM ("+active+")",id,...args).run()
  else await q("DELETE FROM merch_votes WHERE member=? AND drop_id IN ("+active+")",id,...args).run()
  if(!await q(active,...args).first())fail(409,'Voting has closed or changed.')
  return ok()
 }
 if(!mine)fail(403,'Only the collection owner can manage drops.')
 if(b.action==='archive')return changed(q("UPDATE merch_drops SET phase='archived',revision=revision+1 WHERE id=? AND hub=? AND revision=? AND phase!='archived'",b.id,String(hub),b.revision))
 if(b.action==='publish'){
  if(b.rights!==true)fail(400,'Confirm permission to share this design.')
  const end=b.ends
  if(!Number.isSafeInteger(end)||end!==0&&(end<=now||end>now+366*86400000))fail(400,'Choose a future date within a year.')
  return changed(q("UPDATE merch_drops SET phase='vote',ends=?,revision=revision+1 WHERE id=? AND hub=? AND revision=? AND phase='draft'",end,b.id,String(hub),b.revision))
 }
 if(b.action!=='save'||!['Tee','Hoodie','Cap','Tote'].includes(b.item))fail(400,'Choose a product.')
 const image=b.image||''
 if(typeof image!=='string'||image.length>60000||image&&!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(image))fail(400,'Choose a smaller design.')
 const details=JSON.stringify({title:field(b.title,64,2),story:field(b.story,420,4),artist:field(b.artist||'',60),item:b.item,image,color:b.color==='Ink'?'Ink':'Cream'})
 if(b.id)return changed(q("UPDATE merch_drops SET details=?,revision=revision+1 WHERE id=? AND hub=? AND revision=? AND phase='draft'",details,b.id,String(hub),b.revision))
 return changed(q("INSERT INTO merch_drops(hub,details,phase,ends) SELECT ?,?,'draft',0 WHERE (SELECT COUNT(*) FROM merch_drops WHERE hub=? AND phase!='archived')<12",String(hub),details,String(hub)))
}
