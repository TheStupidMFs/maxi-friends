// Drafts stay in the current browser. A single transaction stores each chunk and its index.
let database
function db(){
 return database??=new Promise((resolve,reject)=>{
  const r=indexedDB.open('maxi-podcast-v1',1)
  r.onupgradeneeded=()=>{r.result.createObjectStore('takes');r.result.createObjectStore('chunks')}
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
 })
}
async function tx(fn,mode='readonly'){
 const d=await db()
 return new Promise((yes,no)=>{
  const t=d.transaction(['takes','chunks'],mode)
  const r=fn(t.objectStore('takes'),t.objectStore('chunks'))
  t.oncomplete=()=>yes(r?.result);t.onabort=()=>no(t.error)
 })
}
const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
export const list=async owner=>(await tx(a=>a.getAll())).filter(x=>x.owner===owner).sort((a,b)=>b.created-a.created)
export const read=id=>tx((a,b)=>b.getAll(range(id)))
export const erase=id=>tx((a,b)=>{a.delete(id);b.delete(range(id))},'readwrite')
export function persist(take,blob){
 const snapshot=structuredClone(take)
 return tx((a,b)=>{if(blob)b.put(blob,[take.id,snapshot.count]);a.put(snapshot,take.id)},'readwrite')
}
let auth,until=0
export function connect(client_id){
 if(auth&&Date.now()<until)return Promise.resolve(auth)
 return new Promise((yes,no)=>{
  if(!window.google?.accounts?.oauth2)return no(Error('Google Drive is loading or blocked. Retry or use Download.'))
  const scope='https://www.googleapis.com/auth/drive.file'
  const fail=()=>no(Error('Drive permission unavailable. Retry or download your copy.'))
  google.accounts.oauth2.initTokenClient({client_id,scope,include_granted_scopes:false,error_callback:fail,callback:r=>{
   if(!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,scope))return fail()
   auth=r.access_token;until=Date.now()+r.expires_in*1000-60000;yes(auth)
  }}).requestAccessToken()
 })
}
export async function drive(blob,name,client,progress){
 const token=await connect(client)
 const fail=()=>{until=0;throw Error('Drive did not confirm a save. Check Drive access and space, then retry or download.')}
 const res=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id',{
  method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Upload-Content-Type':blob.type.split(';')[0],'X-Upload-Content-Length':String(blob.size)},body:JSON.stringify({name}),signal:AbortSignal.timeout(20000)})
 const url=res.headers.get('location')
 if(!res.ok||!url||!/^https:\/\/(?:[a-z0-9-]+\.)*googleapis\.com\//i.test(url))fail()
 let pos=0,retries=0,probe=false
 while(pos<blob.size){
  const end=Math.min(pos+8388608,blob.size)
  let r
  try{
   r=await fetch(url,{method:'PUT',headers:{'Content-Range':probe?'bytes */'+blob.size:'bytes '+pos+'-'+(end-1)+'/'+blob.size},body:probe?new Blob():blob.slice(pos,end),signal:AbortSignal.timeout(120000)})
  }catch{}
  if(r?.ok){if(!(await r.json()).id)fail();return}
  if(r?.status===308){
   const next=Number(r.headers.get('Range')?.split('-')[1]??-1)+1
   if(next>pos)retries=0
   else if(++retries>4)fail()
   pos=next;probe=false;progress(Math.floor(100*pos/blob.size))
  }else{
   if((r&&r.status<500&&r.status!==429)||++retries>4)fail()
   probe=true;await new Promise(f=>setTimeout(f,500*2**retries))
  }
 }
 fail()
}
