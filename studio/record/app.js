import {edit,plans,when} from '/daily-plans.js?v=nav3'
import {challenge} from '/pass-mic.js?v=1'
import {crosspost} from '/crosspost.js'
import {list,persist,read,erase,connect,drive} from './files.js'
import {mix,preview,recorder} from './media.js'
const {api,esc,token,login}=window.MF
const $=id=>document.getElementById(id),root=$('app'),session=token()
const hash=new URLSearchParams(location.hash.slice(1)),endpoint='/desk/podcast'
const invite=hash.get('invite'),guest=Number(hash.get('host'))
const link=location.origin+location.pathname
const clock=s=>[Math.floor(s/60),Math.floor(s%60)].map(x=>('0'+x).slice(-2)).join(':')
const btn=(id,text,style='')=>'<button id="'+id+'" class="'+style+'">'+text+'</button>'
const drawings={
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6',
 calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M8 15h3m4 0h1',
 people:'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM2 21v-1a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v1m0-17a4 4 0 0 1 0 8m2 3a6 6 0 0 1 4 6',
 art:'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 18l5-5 4 4 5-6 4 4M7 8h.5',
 star:'m12 2 3.1 6.4 7 1-5 5 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5-5 7-1Z',
 down:'m6 9 6 6 6-6',next:'m9 6 6 6-6 6',back:'m10 5-7 7 7 7M4 12h17',
 clock:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 7v5l4 2',
 lock:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 0 1 8 0v3m-4 5v2'
}
const icon=key=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${drawings[key]}"/></svg>`
const back=`<a class="pc-back" href="/studio/record/">${icon('back')} Podcast studio</a>`
const wave=`<div class="pc-wave" aria-hidden="true">
 ${[6,14,24,10,20,44,72,95,62,38,55,30,14,8,12,42,26,10,4,12,26,44,62,54,88,104,78,40,18,32,14,6].map(h=>'<i style="height:'+h+'%"></i>').join('')}
 <span>${icon('mic')}</span></div>`
function mast(tools=''){
 return `<a class="pc-back" href="/district/">${icon('back')} Network</a>
 <div class="pc-heading"><h1>Podcast studio</h1>${tools}</div>`
}
function room(actions,notice=''){
 return `<section class="pc-card pc-room">${wave}
 <span class="pc-label">${icon('lock')} Private room</span>
 <h2>Record an episode</h2><p>Audio or video with up to 3 guests.</p>
 ${notice?'<p class="pc-notice">'+notice+'</p>':''}
 <div class="pc-actions">${actions}</div></section>`
}
function visitors(signedIn){
 const join=signedIn?'<a class="pc-start" href="/membership/">View membership options</a>':
   btn('login','Sign in','pc-start')+'<a class="pc-button" href="/membership/">View membership options</a>'
 root.innerHTML=`<div class="pc-home">${mast()}
 <div class="pc-grid">
 ${room(join,'Host with MAXI+ or a verified Stupid MFs NFT.')}
 <section class="pc-card pc-access"><h2>Hosting</h2><p>Record up to 60 minutes each month. Save to your device or Google Drive.</p>
 <h2>Joining as a guest?</h2><p>Open the invitation link from your host. No account needed.</p></section>
 <div class="pc-links">${shortcut('calendar','Plan an event','/calendar#add')}${shortcut('art','Design a post','/studio/')}</div>
 </div></div>`
 if(!signedIn)on('login',login)
}
function shortcut(key,label,url,detail=''){
 return `<a href="${url}"><span>${icon(key)}</span><div>${label}${detail?'<small>'+detail+'</small>':''}</div>${icon('next')}</a>`
}
let user,media,ctx,ws,take,parts=[],active=false,recording=false,mixer,rec,started,dead,tick,ping,inviteUrl,saveDrive=false,storageFailed=false,queue=Promise.resolve(),busy=false
let audio=false,title='',name='',objectURL,warning
const peers=new Map()
function say(msg){$('status').textContent=msg;clearTimeout(warning);warning=setTimeout(()=>$('status').textContent='',6500)}
function on(id,action){
 const b=$(id)
 b.onclick=async()=>{
  b.disabled=true
  try{await action()}catch(e){say(e.message||'Try again.')}finally{b.disabled=false;if(id==='join'&&$('test'))$('test').disabled=false}
 }
}
async function call(action,fields={}){
 if(session!==token())throw Error('Account changed. Reload Studio.')
 const r=await api(endpoint,{...fields,action})
 if(session!==token())throw Error('Account changed. Reload Studio.')
 return r
}
function release(){media?.getTracks().forEach(t=>t.stop());media=null;ctx?.close().catch(()=>{});ctx=null}
window.addEventListener('beforeunload',e=>{if(active||busy||recording||storageFailed){e.preventDefault();e.returnValue=true}})
window.addEventListener('pagehide',()=>{ws?.close();release()})
window.addEventListener('storage',()=>{if(session!==token()){ws?.close();release();location.reload()}})
function driveScript(){
 if($('gis'))return
 const s=document.createElement('script');s.id='gis';s.src='https://accounts.google.com/gsi/client';document.head.append(s)
}
async function home(){
 const page=new URLSearchParams(location.search).get('episode');if(page)return episode(page)
 if(invite){
  const r=await call('preview',{host:guest,invite})
  audio=r.audio;title=r.title
  return green(r.by)
 }
 if(!session)return visitors(false)
 user=await call('home')
 name=user.name||'Host'
 let local=[]
 try{local=await list(user.id)}catch{say('Browser recovery storage unavailable.')}
 const left=Math.ceil(user.left/60000)
 const tools=`<details class="pod-tools"><summary>Studio tools ${icon("down")}</summary><nav><a href="/studio/">Create</a><a aria-current="page" href="/studio/record/">Record</a><a href="#recent">Library</a><a href="/studio/#brand">Brand kit</a><a href="/studio/#week">Planner</a><a href="/studio/#insights">Insights</a><a href="/studio/#press">Media kit</a></nav></details>`
 const notice=user.busy?'Close your other room to start a new session.':left?'':'No recording time left. Your minutes reset on the first of the month (UTC).'
 const actions=(notice?'':btn('new',icon('mic')+'New session','pc-start'))+btn('plan-pod',icon('calendar')+'Schedule','pc-button')
 root.innerHTML=`<div class="pc-home">${mast(tools)}
 <div class="pc-grid">
 ${room(actions,notice)}
 <section class="pc-card pc-time">
 <span class="pc-label">${icon('clock')} Recording time</span>
 <strong>${left} <span>of 60 min left this month</span></strong>
 <progress aria-label="Recording time remaining" value="${user.left}" max="3600000"></progress>
 <p>Time starts when you open a room. Scheduling is free.</p>
 </section>
 <section class="pc-card pc-library">
 <div class="pc-heading"><h2>Episodes</h2><a href="/calendar">${icon('calendar')} Calendar</a></div>
 <div class="pc-tabs" id="recent" role="group" aria-label="Podcast library">${['Upcoming','Drafts','Published'].map((t,i)=>btn('podtab'+i,t)).join('')}</div>
 <div id="pod0"></div><div id="pod1" hidden><p>Drafts stay on this device. Download a copy before clearing site data.</p>
 ${local.map((t,i)=>'<div class="line"><b>'+esc(t.title)+'<small>'+new Date(t.created).toLocaleString()+' · '+(t.done?'Local draft':'Interrupted · recovery may be incomplete')+'</small></b>'+btn('read'+i,'Open')+btn('del'+i,'Delete','danger')+'</div>').join('')}
 ${local.length?'':'<article>No local drafts yet.</article>'}</div>
 <div id="pod2" hidden>${btn('publish','Link an episode')}${user.episodes.map((e,i)=>'<div class="line"><b>'+esc(e.title)+'<small>Public episode</small></b><a href="?episode='+e.id+'">View</a>'+btn('hide'+i,'Unpublish')+'</div>').join('')}
 </div>
 </section>
 <aside class="pc-card pc-connect">
 <h2>Grow your show</h2>
 <div class="pc-links">
 ${shortcut('people','Find guests','/district/#talent?q=podcast','Explore creators in Network')}
 ${shortcut('art','Make a promo','/studio/?design=podcast','Design a post for your episode')}
 ${shortcut('star','Daily mission','/shift/#missions','Record 15 min for 50 XP')}
 </div>
 </aside>
 </div>
 <section class="pc-card" id="challenge"></section></div>`
 const toggle=root.querySelector('.pod-tools')
 toggle.onkeydown=event=>{
  if(event.key==='Escape'){toggle.open=false;toggle.querySelector('summary').focus()}
 }
 toggle.onfocusout=ev=>{if(ev.relatedTarget&&!toggle.contains(ev.relatedTarget))toggle.open=false}
 root.onclick=event=>{if(toggle.open&&!toggle.contains(event.target))toggle.open=false}
 const select=(i,remember=true)=>{
  if(remember){
   const url=new URL(location.href)
   url.hash=['','recent','published'][i]
   history.replaceState(history.state,'',url)
  }
  for(let k=0;k<3;k++){
   $('podtab'+k).setAttribute('aria-pressed',i===k)
   $('pod'+k).hidden=i!==k
  }
 }
 for(let k=0;k<3;k++)on('podtab'+k,()=>select(k))
 // The same-page Library link needs to activate Drafts just like a direct visit.
 const library=root.querySelector('.pod-tools a[href="#recent"]')
 library.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return
  event.preventDefault()
  library.closest('details').open=false
  select(1)
  $('podtab1').focus({preventScroll:true})
  $('recent').scrollIntoView({block:'center'})
 })
 select(location.hash==='#recent'?1:location.hash==='#published'?2:0,false)
 if(['#recent','#published'].includes(location.hash))$('recent').scrollIntoView({block:'center'})
 if($('new'))on('new',setup)
 on('plan-pod',()=>edit(user.id,{type:'Podcast'}))
 upcoming()
 challenge($('challenge'),user,session)
 on('publish',publish)
 local.forEach((t,i)=>{
  on('read'+i,async()=>{const blobs=await read(t.id);if(!blobs.length)throw Error('No recoverable recording.');take=t;parts=blobs;handoff()})
  on('del'+i,async()=>{if(confirm('Delete this local recording and its markers?')){await erase(t.id);await home()}})
 })
 user.episodes.forEach((e,i)=>on('hide'+i,async()=>{if(confirm('Remove this public episode page?')){await call('remove',{id:e.id});await home()}}))
}
function upcoming(){
 const host=$('pod0')
 if(!host||!user||session!==token())return
 const upcoming=plans(user.id).filter(x=>x.type==='Podcast'&&x.at>Date.now()-3600000)
 host.innerHTML=upcoming.map((x,i)=>'<article class="dy-row"><div><small>'+esc(when(x))+'</small><b>'+esc(x.title)+'</b></div>'+btn('editplan'+i,'Edit')+($('new')?btn('startplan'+i,'Set up','gold'):'')+'</article>').join('')||`<div class="pc-empty">${icon('calendar')}<b>No episodes scheduled</b><button id="first-plan">Schedule an episode</button></div>`
 if($('first-plan'))on('first-plan',()=>$('plan-pod').click())
 upcoming.forEach((x,i)=>{
  on('editplan'+i,()=>edit(user.id,{original:x}))
  if($('new'))on('startplan'+i,()=>{setup();$('title').value=x.title;$('title').oninput()})
 })
}
addEventListener('mf-plans',()=>{if($('pod0')){upcoming();$('podtab0').click()}})
addEventListener('storage',upcoming)
function setup(){
 driveScript()
 saveDrive=false
 root.innerHTML=back+`<h1>New session</h1><div class="grid pc-setup"><article class="pc-card">
 <label>Episode title<input id="title" placeholder="Sunday Sessions" maxlength="80"></label>
 <label>Format<select id="mode"><option>Video</option><option>Audio only</option></select></label>
 <h3>Save recording to</h3><div class="row">${btn('local','✓ This device')}${btn('drive','Connect Google Drive')}</div>
 <p id="target">This browser keeps a recovery copy. Save the original after recording.</p>
 <p>Up to 4 people · ${Math.ceil(user.left/60000)} min available. Time begins when you open the room and resets on the first of each month at 00:00 UTC.</p>
 ${btn('check','Check my setup','primary wide')}</article>
 <div class="pc-cover">${wave}<span class="pc-label">Episode preview</span><h2 id="cover">Sunday Sessions</h2><p>with ${esc(name)}</p></div></div>`
 const destination=drive=>{
  saveDrive=drive
  $('local').setAttribute('aria-pressed',!drive)
  $('drive').setAttribute('aria-pressed',drive)
 }
 destination(false)
 $('title').oninput=()=>$('cover').textContent=$('title').value.trim()||'Sunday Sessions'
 on('local',()=>{destination(false);$('drive').textContent='Connect Google Drive';$('local').textContent='✓ This device';$('target').textContent='Save the original after recording.'})
 on('drive',async()=>{await connect(user.client);destination(true);$('local').textContent='This device';$('drive').textContent='✓ Google Drive';$('target').textContent='Confirm the Drive upload after recording. A local recovery copy stays in this browser.'})
 on('check',()=>{title=$('title').value.trim();audio=$('mode').selectedIndex===1;if(!title)throw Error('Name your episode first.');green()})
}
function green(by){
 root.innerHTML=(invite?'':back)+'<h1>Green room</h1><h2>'+esc(title)+'</h2><div class="grid"><div class="console"><figure><video id="self" muted autoplay playsinline></video><figcaption id="checkmsg">Preview only</figcaption></figure><meter id="level" min="0" max="100"></meter><div id="devices"></div>'+btn('test',audio?'Enable microphone':'Enable camera & mic','gold')+'</div><article><h3>'+esc(invite?'Invitation from '+by:'Ready, '+name+'?')+'</h3>'+(invite?'<label>Guest name<input id="name" maxlength="32"></label>':'')+'<p>Private peer-to-peer room. Join only with people you trust. Participants may see your network address. The host can record and save the conversation.</p><p>Use headphones. Keep this tab visible and your screen unlocked.</p><label><input id="consent" type="checkbox"> I agree to be recorded</label>'+btn('join',invite?'Request to join':'Open room & get invite','primary wide')+'<small>'+(invite?'No account needed.':'The room clock starts on entry.')+'</small></article></div>'
 const choices={}
 async function enable(){
  release()
  if(!navigator.mediaDevices||!window.RTCPeerConnection||(!invite&&!window.MediaRecorder))throw Error('Try a current browser with media support.')
  ctx=new AudioContext();await ctx.resume()
  media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,...choices.audio},video:audio?false:{...choices.video,width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24}}})
  $('self').srcObject=media;$('checkmsg').textContent=audio?'Mic enabled':'Camera and mic enabled'
  $('test').textContent='Test again'
  const meter=ctx.createAnalyser(),data=new Uint8Array(256)
  ctx.createMediaStreamSource(media).connect(meter)
  const current=media
  function level(){if(media!==current||!$('level'))return;meter.getByteTimeDomainData(data);$('level').value=Math.max(...data)-128;requestAnimationFrame(level)}
  level()
  const devices=await navigator.mediaDevices.enumerateDevices()
  $('devices').replaceChildren()
  for(const t of media.getTracks()){
   const label=document.createElement('label'),sel=document.createElement('select')
   label.textContent=t.kind==='audio'?'Microphone':'Camera'
   for(const d of devices.filter(d=>d.kind===t.kind+'input'&&d.deviceId))sel.add(new Option(d.label||label.textContent,d.deviceId,false,d.deviceId===t.getSettings().deviceId))
   if(sel.length>1){
    label.append(sel);$('devices').append(label)
    sel.onchange=()=>{choices[t.kind]={deviceId:{exact:sel.value}};$('test').click()}
   }
  }
 }
 on('test',async()=>{try{await enable()}catch(e){release();$('checkmsg').textContent='Check device permissions';throw e}})
 on('join',async()=>{
  if(!media?.active||!ctx||media.getTracks().some(t=>t.readyState!=='live'))throw Error('Enable your microphone first.')
  if(invite)name=$('name').value.trim()
  if(!name||!$('consent').checked)throw Error('Check your name and recording consent.')
  $('test').disabled=true
  await ctx.resume()
  const r=await call(invite?'join':'open',{host:guest,invite,title,name,consent:true,audio})
  openRoom(r)
 })
}
function send(type,fields={}){if(ws?.readyState===1)ws.send(JSON.stringify({type,...fields}))}
function openRoom(r){
 active=true
 root.innerHTML=`<div class="row"><h2>${esc(title)}</h2>${invite?'':btn('copy','Invite guest')}</div>
 <div class="console"><div class="row"><b id="live">${invite?'Waiting for admission':'Opening…'}</b><span id="time"></span></div>${invite?'':'<small class="v-storage">'+(saveDrive?'Google Drive selected · Confirm upload after recording':'This device · Download after recording')+'</small>'}
 <div class="feeds" id="feeds"></div><div class="row">${btn('mute','Mute')}${audio?'':btn('cam','Camera off')}${invite?'':btn('start','● Record','gold')+btn('mark','Mark clip','gold')}${btn('end',invite?'Leave':'End session')}</div><div id="wait"></div></div><div id="fallback"></div><div id="markers"></div>`
 tile('me',name,media,true)
 if(!invite){
  try{mixer=mix(audio,ctx);recorder(mixer.stream)}catch{active=false;mixer?.close();release();green();throw Error('This device cannot record this format. Try audio only or another browser.')}
  mixer.add('me',$('vme'),name)
  $('mark').hidden=true;$('start').disabled=true
  on('start',start)
  on('mark',()=>{if(take.markers.length>=24)throw Error('24 markers saved.');take.markers.push({time:Math.floor((Date.now()-started)/1000),label:'Moment '+(take.markers.length+1)});markers();cache()})
  on('copy',async()=>{if(!inviteUrl)throw Error('Wait for the room to open.');try{await navigator.clipboard.writeText(inviteUrl);say('Private invite copied.')}catch{$('fallback').innerHTML='<label>Copy invitation<input readonly value="'+esc(inviteUrl)+'"></label>'}})
 }
 for(const [id,kind] of [['mute','audio'],['cam','video']])if($(id))on(id,()=>{
  const t=media.getTracks().find(t=>t.kind===kind);t.enabled=!t.enabled
  $(id).textContent=id==='mute'?(t.enabled?'Mute':'Unmute'):(t.enabled?'Camera off':'Camera on')
 })
 on('end',()=>{if(!invite)send('end');finish()})
 ws=new WebSocket('wss://maxi-friends-beta.foolyonsol.workers.dev/desk/podcast/socket?host='+r.host,['studio',r.ticket])
 ws.onclose=()=>{if(active){if(!invite)say('Room closed. Check any saved recording.');finish()}}
 ws.onmessage=e=>message(JSON.parse(e.data)).catch(err=>say(err.message))
 ping=setInterval(()=>send('ping'),10000)
}
function tile(id,label,stream,self=false){
 $('feeds').insertAdjacentHTML('beforeend','<figure id="f'+id+'"><video playsinline autoplay '+(self?'muted':'')+' id="v'+id+'"></video><span>'+(audio?'Audio':'')+'</span><figcaption>'+esc(label)+' <small style="color:white" id="s'+id+'">'+(self?'You':'Connecting…')+'</small></figcaption></figure>')
 const v=$('v'+id);v.srcObject=stream
 if(!self)v.onclick=()=>v.play()
}
async function message(m){
 if(!active)return
 const {id,type}=m
 if(type==='ready'){
  dead=Date.now()+m.left
  if(!invite){inviteUrl=link+'#host='+user.id+'&invite='+m.invite;$('live').textContent='Private · Not recording';$('start').disabled=false}
  tick=setInterval(()=>{
   const now=Date.now()
   if(now>=dead)return finish()
   $('time').textContent=(recording?clock((now-started)/1000)+' · ':'')+clock((dead-now)/1000)+' left'
  },250)
 }
 if(type==='waiting'){
  $('wait').insertAdjacentHTML('beforeend','<div class="line" id="w'+id+'"><b>'+esc(m.name)+'</b>'+btn('a'+id,'Admit')+btn('r'+id,'Decline')+'</div>')
  on('a'+id,()=>{send('admit',{to:id});$('w'+id).remove()})
  on('r'+id,()=>send('remove',{to:id}))
 }
 if(type==='leave'){
  $('w'+id)?.remove();$('f'+id)?.remove();$('kick'+id)?.remove()
  mixer?.remove(id);peers.get(id)?.pc.close();peers.delete(id)
 }
 if(type==='record')$('live').dataset.rec='yes'
 if(type==='record')$('live').textContent='REC · Recording'+(invite?'':' · This device')
 if(type==='peer'){
  if(invite&&!$('live').textContent.includes('REC'))$('live').textContent='Private room'
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
  const stream=new MediaStream(),p={pc,stream,pending:[]}
  peers.set(id,p);tile(id,m.name,stream)
  if(!invite){
   $('wait').insertAdjacentHTML('beforeend',btn('kick'+id,'Remove '+esc(m.name)))
   on('kick'+id,()=>send('remove',{to:id}))
  }
  media.getTracks().forEach(t=>pc.addTrack(t,media))
  const relay=data=>send('rtc',{to:id,data})
  pc.onicecandidate=e=>{if(e.candidate)relay({ice:e.candidate})}
  pc.ontrack=e=>{
   if(!peers.has(id))return
   stream.addTrack(e.track);const v=$('v'+id);v.srcObject=stream;v.play().catch(e=>{if(e.name==='NotAllowedError')say('Tap to play guest audio.')})
   mixer?.add(id,v,m.name)
  }
  pc.onconnectionstatechange=()=>{
   if($('s'+id))$('s'+id).textContent=pc.connectionState==='failed'?'Connection failed · try another network':pc.connectionState
  }
  if(m.offer){await pc.setLocalDescription(await pc.createOffer());relay({desc:pc.localDescription})}
 }
 if(type==='rtc'){
  const p=peers.get(id)
  if(!p)return
  const {pc,pending}=p,{desc,ice}=m.data
  if(ice){if(pc.remoteDescription)await pc.addIceCandidate(ice);else pending.push(ice)}
  if(desc){
   await pc.setRemoteDescription(desc)
   for(const candidate of pending.splice(0))await pc.addIceCandidate(candidate)
   if(desc.type==='offer'){await pc.setLocalDescription(await pc.createAnswer());send('rtc',{to:id,data:{desc:pc.localDescription}})}
  }
 }
}
function cache(blob){
 const t=structuredClone(take)
 queue=queue.then(()=>persist(t,blob)).catch(()=>{storageFailed=true;say('Browser storage full. Download before leaving.')})
}
function markers(){
 $('markers').innerHTML='<h3>Clip markers</h3>'+take.markers.map((m,i)=>'<label class="line">'+clock(m.time)+'<input maxlength="55" id="m'+i+'" value="'+esc(m.label)+'"></label>').join('')
 take.markers.forEach((m,i)=>$('m'+i).onchange=e=>{m.label=e.target.value;cache()})
}
async function start(){
 if([...peers.values()].some(p=>p.pc.connectionState!=='connected'))throw Error('Wait for guests to connect or remove disconnected guests.')
 if(recording)return
 await ctx.resume()
 rec=recorder(mixer.stream)
 started=Date.now()
 take={owner:user.id,id:crypto.randomUUID(),title,audio,created:started,count:0,markers:[],mime:rec.mimeType}
 rec.ondataavailable=e=>{if(e.data.size){parts.push(e.data);take.count++;take.mime=e.data.type||take.mime;cache(e.data)}}
 rec.onstop=async()=>{
  if(active)finish()
  take.done=true;cache();await queue
  if(parts.length)handoff()
  else root.innerHTML=back+'<p>No media was captured. Please retry on another device.</p>'
 }
 rec.onerror=()=>say('Recording interrupted. Check the file before leaving.')
 rec.start(3000);recording=true;send('record')
 $('start').hidden=true;$('mark').hidden=false;$('end').textContent='End recording'
 markers()
}
function finish(){
 if(!active)return
 active=false;clearInterval(tick);clearInterval(ping)
 if(recording){
  take.duration=(Date.now()-started)/1000
  if(rec.state!=='inactive')rec.stop()
  root.innerHTML='<h2>Finishing recording…</h2>'
 }else root.innerHTML='<h1>Session ended</h1>'+(invite?'<a href="/">Explore MAXI Friends</a>':back)
 ws?.close();for(const {pc} of peers.values())pc.close()
 mixer?.close();release()
}
function file(blob,label){
 const ext=blob.type.includes('mp4')?(blob.type.includes('audio')?'m4a':'mp4'):'webm'
 return label.replace(/[^a-zA-Z0-9 _-]/g,'_').slice(0,88)+'.'+ext
}
function handoff(){
 recording=false;driveScript()
 window.dispatchEvent(new Event('mf-recording-finished'))
 const blob=new Blob(parts,{type:take.mime}),filename=file(blob,take.title)
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL=URL.createObjectURL(blob)
 const tag=take.audio?'audio':'video'
 root.innerHTML=back+'<h1>Save your recording</h1><div class="grid"><div><'+tag+' id="play" controls playsinline src="'+objectURL+'"></'+tag+'><p>'+esc(filename)+' · '+(blob.size/1e6).toFixed(1)+' MB · Private</p></div><article><h3>'+esc(take.title)+'</h3><p class="warn" id="saved">'+(storageFailed?'Browser recovery failed. Download now.':'Keep this tab open until you have saved a copy.')+'</p><a id="download" class="primary wide" href="'+objectURL+'" download="'+esc(filename)+'">Download recording</a>'+btn('upload',saveDrive?'Confirm Google Drive upload':'Save to Google Drive',saveDrive?'gold wide':'wide')+'<div class="row">'+btn('edit','Edit clips')+btn('public','Link an episode')+'</div></article></div><div id="markers"></div>'
 const next=document.createElement('button')
 next.textContent='Schedule the next episode'
 next.onclick=()=>edit(user.id,{type:'Podcast',title:take.title})
 $('markers').before(next)
 markers()
 $('download').onclick=()=>$('saved').textContent='Check your downloads before leaving.'
 on('upload',async()=>{
  busy=true;$('edit').disabled=$('public').disabled=true
  const info=$('saved');info.textContent='Connecting…'
  try{
   await drive(blob,filename,user.client,n=>info.textContent='Uploading · '+n+'%')
   info.textContent='Saved to your Google Drive.';$('upload').hidden=true
  }catch(e){info.textContent='Save unconfirmed. Check Drive, retry or download locally.';throw e}
  finally{busy=false;$('edit').disabled=$('public').disabled=false}
 })
 on('edit',editor);on('public',publish)
}
function editor(){
 const duration=Math.max(.1,take.duration||($('play')?.duration<Infinity?$('play').duration:0)||1)
 root.innerHTML=btn('back','‹ Recording')+'<h1>Edit highlights</h1><div class="grid"><div class="console"><canvas id="cut" '+(take.audio?'hidden':'')+'></canvas><video playsinline controls id="v" src="'+objectURL+'" style="'+(take.audio?'height:60px':'height:56px')+'"></video><div id="label"></div><label>Start<input type="range" id="from" min="0" max="'+duration+'" step=".1" value="0"></label><label>End<input type="range" id="to" min="0" max="'+duration+'" step=".1" value="'+Math.min(30,duration)+'"></label></div><article><h3>Marked moments</h3>'+take.markers.map((m,i)=>btn('pick'+i,clock(m.time)+' '+esc(m.label))).join(' ')+'<div '+(take.audio?'hidden':'')+'><label>Caption<input id="caption" maxlength="65"></label><label>Format<select id="format"><option>Wide · 16×9</option><option>Vertical · Center</option><option>Vertical · Left speaker</option><option>Vertical · Right speaker</option></select></label></div>'+btn('export','Export clip','gold wide')+'<p id="note">Exports play in real time. Keep this tab visible.</p><div id="result"></div></article></div>'
 const v=$('v'),canvas=$('cut'),from=$('from'),to=$('to')
 const paint=()=>{if(!take.audio)preview(canvas,v,$('format').selectedIndex>0,$('caption').value,[.5,.5,.25,.75][$('format').selectedIndex])}
 const adjust=()=>{$('label').textContent=clock(+from.value)+' – '+clock(+to.value);v.currentTime=+from.value}
 from.oninput=to.oninput=adjust;v.onseeked=v.onloadeddata=$('caption').oninput=$('format').onchange=paint
 v.onloadedmetadata=adjust
 const timer=setInterval(()=>{if(!v.paused)paint()},40)
 let graph,src,url
 on('back',()=>{clearInterval(timer);v.pause();graph?.close();if(url)URL.revokeObjectURL(url);handoff()})
 take.markers.forEach((m,i)=>on('pick'+i,()=>{from.value=Math.max(0,m.time-10);to.value=Math.min(duration,m.time+20);adjust()}))
 on('export',async()=>{
  if(+to.value<=+from.value)throw Error('End must be after start.')
  if(!graph){graph=new AudioContext();src=graph.createMediaElementSource(v);src.connect(graph.destination)}
  await graph.resume()
  const sound=graph.createMediaStreamDestination();src.connect(sound)
  const output=take.audio?new MediaStream():canvas.captureStream(24)
  output.addTrack(sound.stream.getAudioTracks()[0])
  const writer=recorder(output),chunks=[]
  writer.ondataavailable=e=>chunks.push(e.data)
  const done=new Promise((ok,no)=>{writer.onstop=ok;writer.onerror=no})
  busy=true;v.controls=false
  const controls=[...root.querySelectorAll('button,input,select')]
  controls.forEach(b=>b.disabled=true)
  try{
   v.pause();adjust();await v.play();paint();writer.start()
   $('note').textContent='Exporting…'
   await new Promise((ok,no)=>{
    const end=Date.now()+1000*(+to.value-from.value)+15000
    const t=setInterval(()=>{
     if(v.ended||v.currentTime>=+to.value){clearInterval(t);ok()}
     else if(Date.now()>end){clearInterval(t);no(Error('Playback stalled. Retry.'))}
    },40)
   })
   writer.stop();await done
   const blob=new Blob(chunks,{type:chunks[0]?.type||writer.mimeType})
   if(!blob.size)throw Error('No clip captured.')
   if(url)URL.revokeObjectURL(url)
   url=URL.createObjectURL(blob)
   $('result').innerHTML='<a class="primary wide" download="'+file(blob,take.title+' clip')+'" href="'+url+'">Download clip</a>'
  }finally{
   if(writer.state==='recording')writer.stop()
   v.pause();src.disconnect(sound);output.getTracks().forEach(t=>t.stop());v.controls=true;busy=false
   controls.forEach(b=>b.disabled=false);$('note').textContent='Review the clip before sharing.'
  }
 })
}
function publish(){
 $('play')?.pause()
 root.innerHTML=(take?btn('back','‹ Recording'):back)+'<h1>Share episode</h1><article><p>Upload your edited episode to YouTube first. Only the link, credits, title and markers become public. Your original stays private.</p><label>Title<input id="title" maxlength="80" value="'+esc(take?.title||'')+'"></label><label>YouTube link<input id="video" type="url" placeholder="https://youtu.be/…"></label><label>Guest credits<input id="credits" maxlength="100"></label><label><input id="public" type="checkbox"> Everyone agreed to publish this episode and credits.</label><label><input type="checkbox" id="shareFloor"> Also post the title and episode link publicly on my Floor profile</label><label><input type="checkbox" id="chapters"> Include my marked moments as public chapters</label>'+btn('publish','Publish episode page','primary wide')+'</article>'
 if(take)on('back',handoff)
 on('publish',async()=>{
  const u=new URL($('video').value)
  const video=u.hostname==='youtu.be'?u.pathname.slice(1):['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)?u.searchParams.get('v'):''
  if(!$('public').checked||!video)throw Error('Check the YouTube link and publishing consent.')
  const share=$('shareFloor').checked,heading=$('title').value
  const r=await call('publish',{title:heading,credits:$('credits').value,public:true,markers:$('chapters').checked?take?.markers:[],video})
  if(share)try{
   await crosspost(api,{kind:'Podcast',id:r.id,title:heading},session,token)
  }catch{
   root.innerHTML=back+'<h1>Episode published</h1><p>Could not confirm the Floor post. Check your profile before sharing again.</p><a href="?episode='+encodeURIComponent(r.id)+'">View episode</a>'
   return
  }
  location.assign(link+'?episode='+r.id)
 })
}
async function episode(id){
 const e=await call('view',{id})
 root.innerHTML='<a href="/">‹ The Floor</a><h1>'+esc(e.title)+'</h1><iframe id="watch" title="Episode player" allowfullscreen src="https://www.youtube-nocookie.com/embed/'+e.video+'"></iframe><div class="row"><h2>With <a style="font:inherit" href="/people/'+e.owner+'/">'+esc(e.by)+'</a>'+esc(e.credits?' & '+e.credits:'')+'</h2>'+btn('share','Share episode','gold')+'</div>'+e.markers.map((m,i)=>'<div class="line">'+btn('seek'+i,clock(m.time))+'<b>'+esc(m.label)+'</b></div>').join('')
 e.markers.forEach((m,i)=>on('seek'+i,()=>$('watch').src='https://www.youtube-nocookie.com/embed/'+e.video+'?start='+m.time+'&autoplay=1'))
 on('share',async()=>{if(navigator.share)return navigator.share({title:e.title,url:location.href});await navigator.clipboard.writeText(location.href);say('Episode link copied.')})
}
home().catch(e=>{
 if(!invite&&!new URLSearchParams(location.search).has('episode')&&e.message==='Host with MAXI+ or a verified Stupid MFs NFT.'){
  return visitors(true)
 }
 root.innerHTML=back+'<h1>Podcast</h1><p>'+esc(e instanceof TypeError?'We couldn’t load the studio. Check your connection and try again.':e.message)+'</p>'+btn('retry','Try again','primary')+' <a href="/membership/">My membership</a>'
 on('retry',()=>location.reload())
})
