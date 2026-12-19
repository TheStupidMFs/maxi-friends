const {api,esc}=window.MF
export async function monitor(container,enabled){
 const {channel}=await api('/stream/creator/channel')
 if(!channel)throw Error('An approved creator channel is required. Open Creator Studio to check access.')
 container.innerHTML=`<section><h2>MAXI chat</h2><div id="messages" aria-live="polite">Connecting…</div>
 <p><a href="/live/?channel=${encodeURIComponent(channel.uid)}">Open the live room</a></p></section>
 <section><h2>Twitch chat</h2><form id="chat-form"><input required aria-label="Twitch channel" placeholder="Channel name" pattern="[A-Za-z0-9_]{1,25}" name="channel"><button>Open chat</button></form><div id="twitch"></div></section>
 ${enabled?'<section><h2>Simulcast</h2><p>Connecting sends your live broadcast to that destination now and on future broadcasts until removed.</p><div id="outputs"></div><form id="relay"><select name="service" aria-label="Destination"><option>twitch</option><option>youtube</option></select><input type="password" autocomplete="off" name="key" placeholder="Destination stream key" aria-label="Destination stream key" required><button>Connect</button></form><small role="status"></small></section>':''}`
 const here=id=>container.querySelector('#'+id)
 here('chat-form').onsubmit=ev=>{
  ev.preventDefault()
  const name=ev.target.elements.channel.value
  if(!/^[a-z0-9_]{1,25}$/i.test(name))return
  here('twitch').innerHTML='<iframe title="Twitch chat" src="https://www.twitch.tv/embed/'+name+'/chat?parent='+location.hostname+'" width="100%" height="410"></iframe>'
 }
 const slot=here('messages')
 async function poll(){
  if(!slot.isConnected)return
  if(!document.hidden){
   const result=await api('/stream/chat?channel='+encodeURIComponent(channel.uid)).catch(()=>null)
   slot.innerHTML=result?result.messages.slice(-15).map(m=>'<p><b>'+esc(m.displayName)+'</b> '+esc(m.body)+'</p>').join('')||'<p>No messages yet.</p>':'<p>Chat is unavailable. Check that your channel is live.</p>'
  }
  setTimeout(poll,10000)
 }
 poll()
 if(!enabled)return
 const form=here('relay')
 async function update(body){
  const status=form.nextElementSibling
  status.textContent='Checking destinations…'
  form.querySelector('button').disabled=true
  try{
   const {outputs}=await api('/stream/creator/outputs',body)
   here('outputs').innerHTML=outputs.map(o=>'<button data-output="'+esc(o.uid)+'">Remove '+esc(o.service)+'</button>').join('')
   status.textContent=outputs.length+' connected'
  }catch(err){status.textContent=err.message}
  finally{form.querySelector('button').disabled=false}
 }
 form.onsubmit=ev=>{
  ev.preventDefault()
  const fields=Object.fromEntries(new FormData(form))
  form.reset()
  if(confirm('Start forwarding current and future broadcasts to '+fields.service+'?'))update({action:'add',...fields})
 }
 here('outputs').onclick=ev=>{if(ev.target.dataset.output)update({action:'remove',uid:ev.target.dataset.output})}
 await update()
}
