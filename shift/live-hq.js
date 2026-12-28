const {api,esc:e}=window.MF
const endpoint='/admin/stream/hq'
const money=n=>'$'+n.toFixed(2)
const duration=n=>Math.floor(n/60)+'h '+Math.floor(n%60)+'m'
const stamp=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const metric=(name,value,detail)=>'<div><small>'+name+'</small><strong>'+value+'</strong><span>'+detail+'</span></div>'
function toggle(owner,hold){
 return '<button data-owner="'+owner+'" data-action="'+(hold?'release':'pause')+'">'+(hold?'Release':'Pause')+(owner?'':' all')+'</button>'
}
function draw(panel,d){
 const {now,storage:s,channels,total}=d
 const fresh=c=>c.at&&now-c.at<240000
 const valid=fresh(s||{}),free=valid?Math.max(0,s.cap-s.used):0
 const live=channels.filter(c=>fresh(c)&&c.started!==null)
 const unknown=channels.filter(c=>!fresh(c)).length
 const viewers=live.reduce((n,c)=>n+(c.viewers||0),0)
 const date=new Date(now),start=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1)
 const month=Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)-start
 const since=Math.max(start,s?.since||now),elapsed=now-since
 const base=valid?5*Math.ceil(s.cap/1000):0
 const delivery=(total.delivered||0)/1000
 const forecast=valid&&!unknown&&elapsed>=86400000?money(base+delivery*month/elapsed):'Pending'
 const level=valid?Math.round(1000*s.used/s.cap)/10:null
 panel.innerHTML=`<header><div><small>Owner only · Cloudflare Stream</small><h2>Live controls</h2></div><button data-refresh>Refresh</button></header>
 <section class="lh-hero"><small>Recording storage</small>
 <h3>${valid?Math.floor(free).toLocaleString()+' min free':'Reading unavailable'}</h3>
 ${valid?`<progress max="${s.cap}" value="${s.used}" aria-label="Used minutes"></progress><div>${level}% used · ${Math.ceil(s.used)} of ${s.cap} min · ${stamp(s.at)}</div>`:''}
 <div class="lh-stats">
 ${metric('Live now',live.length+(live.length===1?' channel':' channels'),viewers+' viewers'+(live.some(c=>c.viewers===null)||unknown?' · partial count':''))}
 ${metric('Time left',valid&&!unknown?duration(free/Math.max(1,live.length)):'Unknown',live.length?'At current stream count':'With one stream')}
 ${metric('Monthly estimate',forecast,valid?money(base)+' storage + projected delivery':'Waiting for storage')}
 </div></section>
 ${s?.band&&valid?'<p class="lh-alert">Storage crossed '+s.band+'%. Check ongoing broadcasts before adding more.</p>':''}
 <p>${unknown?unknown+' channels awaiting current data. ':''}Checked every minute in batches of 12 channels. Remaining time assumes no new clips, streams or cleanup. Owner alerts at 70%, 80% and 90% appear in Notifications.</p>
 ${d.shield?shieldPanel(d.shield):''}
 <header><h3>Creators</h3>${toggle(0,d.global?.hold)}</header>
 ${d.global?.hold?'<p class="lh-alert">All broadcasts paused. Individual holds stay in place after release.</p>':''}
 <p>Set a maximum per broadcast in whole minutes. Zero means unlimited. At the next check after the limit, the channel pauses until you release it. Creators must reopen Creator Studio to reconnect.</p>
 ${channels.map(c=>{
  const active=fresh(c)&&c.started!==null
  const status=!fresh(c)?'Awaiting update':active?'Live · '+(c.viewers??'Unknown')+' viewers · '+(c.started?duration(Math.max(0,now-c.started)/60000):'Start unknown'):'Offline'
  return `<article><div><b>${e(c.handle?'@'+c.handle:c.name)}</b><span>${status} · ${money((c.delivered||0)/1000)} delivery${c.missing?' (partial)':''}</span>
  <span>${e(c.protection||"Pending")} · ${c.hold==='limit'?'Limit reached · ':c.hold?'Paused · ':''}${(c.hold||d.global?.hold)&&!['blocked','disabled'].includes(c.status)?'Pause pending':e(c.status)} · ${c.at?stamp(c.at):'No reading'}</span></div>
  <form data-owner="${c.owner}"><label>Minutes<input required type="number" min="0" max="1440" value="${c.minutes||0}"></label><button>Save</button></form>${toggle(c.owner,c.hold)}</article>`
 }).join('')||'<p>No channels yet.</p>'}
 <details><summary>How costs are estimated</summary><p>Tracking since ${stamp(since)}. Sampled Live delivery this UTC month is ${money(delivery)} for ${total.delivered||0} viewer-minutes. ${total.missing||0} live readings lacked viewer counts. Each snapshot counts as one minute. Missed intervals, clips, buffering and simulcast delivery can change your bill. Monthly projection starts after 24 hours and assumes the same daily pace. Storage costs $5 per 1,000 minutes and delivery costs $1 per 1,000 viewer-minutes. No automatic upgrades.</p></details>`
}
export function openLive(root,current){
 root.innerHTML='<div id="liveOwner"><div role="status"></div><div id="lh-panel">Loading Live controls…</div></div>'
 const panel=root.querySelector('#lh-panel'),notice=panel.previousElementSibling
 let data,busy=false,dirty=false
 const valid=()=>current()&&panel.isConnected
 async function refresh(body){
  if(!valid()||busy)return
  busy=true
  panel.inert=true
  notice.textContent=body?'Saving…':'Refreshing…'
  try{
   const result=body?await api(endpoint,body):null
   if(!valid())return
   const next=await api(endpoint)
   if(!valid())return
   data=next
   draw(panel,data)
   dirty=false
   notice.textContent=result?.pending?'Pause queued. Check again after the next minute.':result?'Settings saved.':''
  }catch(err){
   if(!valid())return
   notice.textContent=err.message+' Refresh to check the latest status.'
   data=null
   panel.innerHTML='<button data-refresh>Retry</button>'
  }finally{busy=false;panel.inert=false}
 }
 function save(owner,action,minutes){
  const row=owner?data.channels.find(c=>c.owner===owner):data.global
  const who=owner?row.name:'all creators'
  const message=action==='limit'?(minutes?'Pause '+who+' at '+minutes+' minutes per broadcast? This includes the current broadcast.':'Remove the time limit for '+who+'?'):action==='pause'?'Pause '+who+' now? This can interrupt an active broadcast and prevent reconnects.':'Release the hold for '+who+'? Existing access checks still apply.'
  if(confirm(message))refresh({owner,action,minutes,revision:row?.revision||0,confirm:true})
 }
 panel.oninput=()=>{dirty=true}
 panel.onsubmit=ev=>{ev.preventDefault()
  if(ev.target.hasAttribute('data-shield')){
   const f=new FormData(ev.target)
   if(confirm('Apply these playback rules to new viewers and renewals across MAXI Friends?'))refresh({action:'shield',owner:0,confirm:true,revision:data.shield.config.revision,mode:f.get('mode'),hour:Number(f.get('hour')),month:Number(f.get('month'))})
   return
  }
  save(+ev.target.dataset.owner,'limit',ev.target.querySelector('input').valueAsNumber)}
 panel.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  ev.stopPropagation()
  if(b.hasAttribute('data-refresh'))refresh()
  if(b.dataset.action)save(+b.dataset.owner,b.dataset.action)
 }
 const timer=setInterval(()=>{
  if(!valid())return clearInterval(timer)
  if(!document.hidden&&!dirty&&!panel.contains(document.activeElement)&&!panel.querySelector('details[open]'))refresh()
 },60000)
 refresh()
}

function shieldPanel({config,usage,level,challenge}){
 const labels=['Open','Monitoring',challenge?'Checking guests':'Sign-in required','Sign-in required','Playback locked']
 return `<h3>Stream Shield · ${labels[level]}</h3>
 <p>Estimated delivery · ${money(usage.hour)} last hour · ${money(usage.month)} this month (UTC). Viewer samples may miss traffic. These limits cannot cap your bill.</p>
 <p>${challenge?'Guest verification configured.':'Guest verification off. High traffic requires sign-in.'} Only signed channels enforce direct link protection. A lock stops new playback and renewals. Existing grants last up to five minutes.</p>
 <form data-shield style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">
 <label>Access <select name="mode">${[['auto','Automatic'],['members','Signed in'],['lock','Lock playback']].map(([v,l])=>'<option value="'+v+'" '+(config.mode===v?'selected':'')+'>'+l+'</option>').join('')}</select></label>
 ${['hour','month'].map(k=>'<label>$/'+k+' <input name="'+k+'" required type="number" min="1" max="10000" value="'+config[k]+'"></label>').join('')}
 <button>Save protection</button></form>`
}
