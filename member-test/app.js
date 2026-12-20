
'use strict'
const $=q=>document.querySelector(q),page=$('#page'),tier=$('#tier'),modal=$('dialog')
const session=()=>localStorage.getItem('maxi.employee.session.v1'),identity=session()
const escapeText=x=>String(x??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]))
const tiers={guest:'Guest',free:'Free · verified email',plus:'MAXI+',nft1:'NFT holder · 1–2',nft3:'NFT holder · 3–4',nft5:'NFT holder · 5–9',nft10:'NFT holder · 10+'}
const icons={Floor:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',Markets:'M3 19V5m0 14h18M6 14l5-6 4 3 6-7',Network:'M3 20v-2a6 6 0 0 1 12 0v2M9 4a3 3 0 1 0 .1 0M16 5a3 3 0 0 1 0 6m1 2q5 0 5 7',Rewards:'M3 10h18v11H3zM2 6h20v4H2zM12 6v15m0-15q-9-9-8 0m8 0q9-9 8 0',Profile:'M5 21v-2a7 7 0 0 1 14 0v2M12 3a4 4 0 1 0 .01 0'}
let d,s,tab='Floor',busy=false,timer,coin='SOL',guest,paid,scheduledTimer
const btn=(action,label,id='',cls='')=>`<button type="button" data-action="${action}" data-id="${escapeText(id)}" class="${cls}">${label}</button>`
const select=(id,items,value)=>`<select id="${id}" aria-label="${id}">${Object.entries(items).map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${escapeText(v)}</option>`).join('')}</select>`
const flag=(key,on,off)=>btn('toggle',s.flags.includes(key)?on:off,key,s.flags.includes(key)?'primary':'')
const submit=label=>`<button class="primary">${label}</button>`
const money=v=>v.toLocaleString('en-US',{style:'currency',currency:'USD'})
const style=()=>!paid?'':s.profile.style==='Sunrise'?'sun':s.profile.style==='After hours'?'night':''
const user=()=>`<div class="row"><span class="avatar ${style()}">${escapeText(Array.from(s.profile.name)[0])}</span><strong>${escapeText(s.profile.name)}</strong>${paid?`<small>${s.tier==='plus'?'MAXI+':'NFT holder'}</small>`:''}</div>`
function toast(text){
 clearTimeout(timer);$('#notice').textContent=text
 timer=setTimeout(()=>$('#notice').textContent='',4300)
}
function stop(msg){
 if(modal.open)modal.close()
 d=s=null;tier.innerHTML='';$('nav').hidden=true
 page.innerHTML=`<section><h2>Private membership test</h2><p>${escapeText(msg)}</p><a href="/">Back to Maxi Friends</a> ${btn('reload','Retry')}</section>`
}
function promptBox(html){
 modal.innerHTML=html+`<div class="rule">${btn('close','Close','','action')}</div>`
 if(!modal.open)modal.showModal()
}
function upgrade(){
 promptBox(guest?`<h2>Join the conversation</h2><p>Browse freely. Sign in with email to post, reply and follow people.</p>${btn('tier','Try verified email','free','primary')}`:
 `<h2>Start earning MAXI Bucks</h2><p>Unlock daily rewards, premium tools and profile styles. You keep the Bucks you’ve earned if you switch back to Free.</p><div class="row">${btn('tier','Try MAXI+ · 50 daily','plus','primary')}${btn('tier','Try NFT access','nft1')}</div><p>MAXI+ is $4.99/month or $49.99/year. A qualifying NFT unlocks 50–100 daily.</p><small>Test only. No charges or wallet connection.</small>`)
}
async function request(payload,notice){
 if(busy)return
 if(!identity||session()!==identity)return stop('Sign in on the main website with your verified tester email, then reopen this page.')
 busy=true
 if($('#experience'))$('#experience').disabled=true
 try{
 const res=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/shift/member-test',{method:payload?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+identity,...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify({...payload,revision:d.revision}):undefined})
 if(session()!==identity)return stop('Your session changed. Refresh to continue.')
 const data=await res.json()
 if(!res.ok||!data.success){
 if(res.status===401||data.error==='This test is private.'||!s)return stop(data.error||'Sign in with the test account and retry.')
 throw Error(data.error||'Refresh and retry.')
 }
 if(session()!==identity)return stop('Your session changed.')
 if(modal.open)modal.close()
 d=data;s=data.state;guest=s.tier==='guest';paid=d.rate>0
 render()
 if(notice)toast(notice)
 }catch(err){
 if(!s)stop('Unable to load the private test. Refresh and retry.')
 else {if(modal.open)modal.close();toast(err.message);$('#experience').value=s.tier}
 }finally{busy=false;if($('#experience'))$('#experience').disabled=false}
}
function composer(){
 if(guest)return `<section><h2>See what people are building</h2><p>Explore the Floor. Sign in to join the conversation.</p>${btn('upgrade','Try email sign-in','','primary')}<details><summary>Browse the public site</summary><small>These links leave the simulation. Your real account stays signed in.</small><div class="row"><a href="/live/">Live</a><a href="/community/">Communities</a><a href="/district/">People</a></div></details></section>`
 return `<section>${user()}<form id="composer"><label><textarea rows="3" name="body" placeholder="What’s happening?" maxlength="800" aria-label="Post text"></textarea></label>
 <div class="row">${btn('photo','Photo')}${btn('poll','Poll')}${btn(paid?'schedule':'upgrade','Schedule')}${submit('Post privately')}</div>
 <input name="file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
 <div id="attachment"></div><div id="poll" hidden><label>Option 1<input maxlength="60" name="one"></label><label>Option 2<input maxlength="60" name="two"></label></div>
 <label id="schedule" hidden>Publish in this test only<input type="datetime-local" name="when"></label></form>
 <small>${d.now-s.started<86400000?Math.max(0,5-s.count)+' of 5 original posts left in your first 24 hours. Links unlock after that.':'Your first-day limits have ended.'}</small></section>`
}
function post(p){
 const pending=p.time>d.now
 return `<article><div class="line">${p.author?'<b>Studio · sample account</b>':user()}<small>${pending?'Scheduled · ':''}${p.time?new Date(p.time).toLocaleString():''}</small></div>
 <div class="post">${escapeText(p.body)}</div>${p.image?`<img alt="Private upload" class="photo" src="${escapeText(p.image)}">`:''}
 ${p.poll?p.poll.map((v,i)=>btn('vote',escapeText(v)+(p.vote===i?' · Your vote':''),p.id+'|'+i,'poll '+(p.vote===i?'primary':''))).join(''):''}
 ${pending?'':`<div class="row">${btn('like',p.like?'Liked':'Like',p.id)}${btn('reply','Reply',p.id)}${btn('repost',p.repost?'Reposted':'Repost',p.id)}</div>
 ${p.replies.map(v=>`<aside><b>You</b> ${escapeText(v)}</aside>`).join('')}
 <form hidden id="reply-${p.id}" data-post="${p.id}"><label>Your reply<input name="text" maxlength="320" required></label>${submit('Reply privately')}</form>`}
 ${p.author?`<details><summary>Moderation</summary>${btn('report',p.reported?'Reported privately':'Report',p.id)} ${btn('block','Block Studio',p.id)}</details>`:
 `<div class="line">${paid?`<small>${p.replies.length} replies · ${Number(!!p.like)} likes · ${Number(!!p.repost)} reposts</small>`:''}${btn('delete','Delete',p.id,'action')}</div>`}</article>`
}
function floor(){
 const posts=s.posts.filter(p=>!(p.author&&s.flags.includes('blocked'))&&(!guest||p.time<=d.now||p.author))
 return composer()+(s.flags.includes('blocked')&&!guest?flag('blocked','Unblock Studio','Block Studio'):'')+
 posts.filter(p=>p.repost).map(p=>`<small>You reposted</small>`+post(p)).join('')+
 posts.filter(p=>!p.repost).map(post).join('')+`<small>Only your tester account sees these posts. Test reports stay here.</small>`
}
function rewards(){
 return `<section class="hero"><small>${guest?'GUEST':'TEST BALANCE'}</small><b>${guest?0:s.balance} MAXI Bucks</b>
 <p>${paid?`${d.rate} Bucks per day · Resets at midnight Pacific`:'Upgrade to start earning MAXI Bucks.'}</p>
 ${paid&&s.paid===d.day?'<button disabled>Collected today</button>':btn(paid?'punch':'upgrade',paid?'Clock in · +'+d.rate:guest?'Sign in to continue':'Start earning')}</section>
 <section><h2>Daily rewards</h2>${[['Guest or Free',0],['MAXI+ or 1–2 NFTs',50],['3–4 NFTs',65],['5–9 NFTs',80],['10+ NFTs',100]].map(([k,v])=>`<div class="line rule"><span>${k}</span><b>${v}</b></div>`).join('')}<p>One reward each day. The highest eligible rate applies.</p></section>
 <section><h2>Profile store</h2><p>Preview a style. Purchases use test Bucks only.</p>${['Classic','Sunrise','After hours'].map((k,i)=>`<div class="line rule"><button class="${['','sun','night'][i]}" type="button" data-action="style" data-id="${k}">${k}</button>${btn('style',!paid?'Unlock':s.profile.style===k?'Equipped':s.unlocks.includes(k)||!i?'Equip':'25 Bucks',k,'action')}</div>`).join('')}</section>`
}
function network(){
 return `<section><h2>Studio</h2><p>Sample community · A place to meet builders and creators.</p><div class="row">${flag('following','Following','Follow')}${flag('handshake','Handshake sent','Send handshake')}${flag('joined','Joined','Join community')}</div>
 <aside class="line"><b>Open role · Designer</b>${flag('applied','Applied','Apply')}</aside><aside class="line"><b>Creator meetup</b>${flag('rsvp','Going','RSVP')}</aside>
 ${paid?'<aside><b>Member opportunity</b><p>Join the private design session.</p>'+flag('session','Reserved','Reserve place')+'</aside>':''}</section>
 <section><h2>Boiler Room</h2><form id="idea"><label>What would you build?<textarea name="text" maxlength="240" required></textarea></label>${submit('Submit test idea')}</form>${guest?'':s.ideas.map(x=>`<aside>${escapeText(x)}</aside>`).join('')}</section>
 <section><h2>Community claiming</h2><p>Separate from membership · $49.99 once after ownership approval.</p>${s.claim&&!guest?'Practice claim recorded. No payment made.':btn('claim','Simulate an approved claim')}</section>`
}


function markets(){
 const tools={
 Watchlist:`<div class="row">${Object.keys(d.prices).map(c=>btn('watch',c+(s.watch.includes(c)&&!guest?' · Saved':''),c,s.watch.includes(c)&&!guest?'primary':'')).join('')}</div>`,
 Portfolio:editor('holding','Units',s.holdings),
 Alerts:editor('alert','Target price in USD',s.alerts)}
 function editor(action,label,values){
 return `<form id="${action}"><label>${label} · ${coin}<input type="number" step="any" min="0" name="value" required value="${guest?'':values[coin]??''}"></label>${submit('Save '+action)}</form>
 <small>Enter zero to remove.</small>${guest?'':Object.entries(values).map(([k,v])=>`<aside class="line"><b>${k}</b>${action==='holding'?v+' units · '+money(v*d.prices[k]):money(v)}</aside>`).join('')}`
 }
 const total=Object.entries(s.holdings).reduce((sum,[k,v])=>sum+v*d.prices[k],0)
 return `<section><h2>Market board</h2><p>Sample prices only. Test alerts won’t send notifications.</p>${select('market',Object.fromEntries(Object.entries(d.prices).map(([k,v])=>[k,k+' · '+money(v)])),coin)}
 ${paid?'<label class="rule">MAXI Desk · Show first'+select('desk',{Watchlist:'Watchlist',Portfolio:'Portfolio',Alerts:'Alerts'},s.desk||'Watchlist')+'</label>':'<p>Free includes three watched markets, two holdings and one price alert.</p>'}</section>`+
 Object.keys(tools).sort((a,b)=>paid?Number(b===s.desk)-Number(a===s.desk):0).map(k=>`<section><h2>${k}</h2><div class="rule">${tools[k]}</div></section>`).join('')+
 `<section><h2>Portfolio breakdown</h2>${paid?`<p>${money(total)} across your test holdings</p>${total?Object.entries(s.holdings).map(([k,v])=>`<div class="line"><b>${k}</b>${(100*v*d.prices[k]/total).toFixed(1)}%</div>`).join(''):'Add holdings to see your allocation.'}<aside>${flag('wallet','Tracking sample wallet','Track sample wallet')}${s.flags.includes('wallet')?'<p>Sample activity · Received 1 SOL</p>':''}</aside>`:btn('upgrade','Unlock analytics and wallet tracking')}</section>`
}
function profile(){
 if(guest)return `<section><h2>Make a profile</h2><p>Join to share posts, meet people and save markets.</p>${btn('upgrade','Try email sign-in')}</section>`
 const own=s.posts.filter(x=>!x.author&&x.time<=d.now)
 return `<section class="${style()}">${user()}<div class="post">${escapeText(s.profile.bio)}</div>${btn('tab','Explore styles','Rewards')}</section>
 <section><h2>Edit test profile</h2><form id="profile"><label>Name<input maxlength="32" name="name" required value="${escapeText(s.profile.name)}"></label><label>Bio<textarea maxlength="180" name="bio">${escapeText(s.profile.bio)}</textarea></label>${submit('Save private profile')}</form></section>
 <section><h2>MAXI Bot · Test summary</h2>${paid?`<p>${own.length} original posts, ${own.reduce((n,v)=>n+v.replies.length,0)} replies and ${s.watch.length} watched markets.</p>${btn('brief','What should I check next?')}`:btn('upgrade','Unlock reports')}</section>`
}
function render(){
 clearTimeout(scheduledTimer)
 tier.innerHTML=`<section class="test"><label for="experience">Test experience</label>${select('experience',tiers,s.tier)}<small>Private simulation · Changes save to your test account only. No real posts, charges or rewards.</small></section>`
 $('nav').hidden=false
 $('nav').innerHTML=Object.entries(icons).map(([k,path])=>`<button data-action="tab" data-id="${k}" aria-pressed="${tab===k}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>${k}</button>`).join('')
 page.innerHTML=`<div class="line"><h1>${tab==='Floor'?'The Floor':tab}</h1>${tab==='Rewards'?'':btn('tab',paid?s.balance+' test Bucks':'View rewards','Rewards')}</div>`+({Floor:floor,Markets:markets,Network:network,Rewards:rewards,Profile:profile})[tab]()+`<div class="line rule">${btn('reload','Refresh test','','action')}${btn('reset','Reset private test','','action')}</div>`
 const delay=Math.min(...s.posts.filter(p=>p.time>d.now).map(p=>p.time-d.now))
 if(tab==='Floor'&&delay<2147483000)scheduledTimer=setTimeout(()=>{if(![...document.querySelectorAll('form input,form textarea')].some(x=>x.value)&&!modal.open&&!busy)request();else toast('Refresh to see your scheduled post.')},delay+500)
}
async function photo(file){
 if(!file)return ''
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error('Choose a JPG, PNG or WebP up to 15 MB.')
 const el=new Image(),url=URL.createObjectURL(file)
 try{
 el.src=url;await el.decode()
 const canvas=document.createElement('canvas')
 for(const size of [1000,740,520,380]){
 const factor=Math.min(1,size/Math.max(el.naturalWidth,el.naturalHeight))
 canvas.width=Math.max(1,Math.round(el.naturalWidth*factor));canvas.height=Math.max(1,Math.round(el.naturalHeight*factor))
 canvas.getContext('2d').drawImage(el,0,0,canvas.width,canvas.height)
 const image=canvas.toDataURL('image/jpeg',.79)
 if(image.length<=140000)return image
 }
 throw Error('Choose a smaller image.')
 }finally{URL.revokeObjectURL(url)}
}
document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='experience')request({action:'tier',tier:el.value},'Test experience changed')
 if(el.id==='market'){coin=el.value;render()}
 if(el.id==='desk')request({action:'desk',item:el.value})
 if(el.name==='file'){
 $('#attachment').innerHTML=el.files.length?`<small>${escapeText(el.files[0].name)}</small> ${btn('remove','Remove')}`:''
 if(el.files.length)$('#poll').hidden=true
 }
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 if(busy)return
 if(guest)return upgrade()
 const f=e.target,v=Object.fromEntries(new FormData(f))
 if(f.id==='composer'){
 const revision=d.revision
 try{
 const image=await photo(v.file.size?v.file:null)
 if(!f.isConnected||revision!==d.revision)return
 const when=!$('#schedule').hidden&&v.when?Date.parse(v.when):0
 if(!$('#schedule').hidden&&!when)return toast('Choose your schedule time.')
 await request({action:'post',body:v.body,poll:$('#poll').hidden?null:[v.one,v.two],image,when},when?'Scheduled privately':'Posted to your test Floor')
 }catch(err){toast(err.message)}
 }else if(f.dataset.post)request({action:'reply',id:f.dataset.post,text:v.text},'Reply saved')
 else if(['alert','holding'].includes(f.id))request({action:f.id,coin,value:Number(v.value)},'Test market updated')
 else request({...v,action:f.id},'Saved privately')
})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]')
 if(!b||busy)return
 const {action:a,id}=b.dataset
 if(a==='reload')return location.reload()
 if(a==='close')return modal.close()
 if(a==='tab'){tab=id;render();scrollTo(0,0);return}
 if(a==='tier')return request({action:a,tier:id},'Changed test access only')
 if(a==='reset')return promptBox(`<h2>Reset your private test?</h2><p>Erase test posts, profile, rewards and market entries. Your real account stays unchanged.</p>${btn('confirm','Reset test data','','primary')}`)
 if(a==='confirm'){tab='Floor';return request({action:'reset'},'Reset to a new free account')}
 if(guest||a==='upgrade'||(a==='style'&&!paid))return upgrade()
 if(a==='brief')return promptBox(`<h2>MAXI Bot</h2><p>${s.paid!==d.day?'Your daily test reward is ready.':!s.watch.length?'Add a market to your watchlist.':'Check your watchlist and set an alert.'}</p>${btn('go',s.paid!==d.day?'Rewards':'Markets',s.paid!==d.day?'Rewards':'Markets')}`)
 if(a==='go'){modal.close();tab=id;render();scrollTo(0,0);return}
 if(a==='photo')return $('#composer input[type=file]').click()
 if(a==='remove'){$('#composer input[type=file]').value='';$('#attachment').innerHTML='';return}
 if(a==='poll'||a==='schedule'){
 const panel=$('#'+a);panel.hidden=!panel.hidden
 if(a==='poll'&&!panel.hidden){$('#composer input[type=file]').value='';$('#attachment').innerHTML=''}
 return
 }
 if(a==='reply'){const f=$('#reply-'+id);f.hidden=!f.hidden;if(!f.hidden)f.querySelector('input').focus();return}
 if(a==='vote')return request({action:a,id:id.split('|')[0],choice:Number(id.split('|')[1])})
 if(a==='claim')return promptBox(`<h2>Practice checkout</h2><p>Sample ownership approved · $49.99 one time. This test won’t contact Stripe or change a real community.</p>${btn('approved','Simulate payment','','primary')}`)
 if(a==='approved')return request({action:'claim'},'Test claim recorded')
 if(a==='delete'&&!confirm('Delete this private post?'))return
 request({action:a,id,item:id,coin:id},a==='punch'?'Added '+d.rate+' test Bucks':'Saved privately')
})
addEventListener('storage',()=>{if(identity!==session())location.reload()})
addEventListener('pagehide',()=>{clearTimeout(scheduledTimer);if(modal.open)modal.close();page.innerHTML='';tier.innerHTML='';$('nav').hidden=true})
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
request()

