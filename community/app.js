import {renderWeek,bindWeek} from '../moments/wrapped.js?v=clear1'
import {card,receipt} from '../moments/cards.js?v=clear1'
import {coins,themes,periods} from './rules.js'
import {who,tags,identity,rate,strip} from './people.js'
import {makeCard,saveCard} from './card.js'
const {api,esc:e,token,login,coin}=window.MF
const $=s=>document.querySelector(s)
const view=$('#view'),sections=$('#sections')
const get=(path,body)=>api('/community/'+path,body)
const tape=()=>api('/market/assets').catch(()=>null)
const date=ms=>new Date(ms).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const cash=n=>Number.isFinite(n)?'$'+n.toLocaleString('en-US',{maximumSignificantDigits:12}):'—'
const delta=n=>Number.isFinite(n)?`<b class="${n<0?'down':'up'}">${n>0?'+':''}${n.toFixed(2)}%</b>`:''
const link=(url,label)=>`<a class="act" href="${e(url)}">${e(label)}</a>`
const btn=(action,label,arg='')=>`<button type="button" data-do="${action}" data-arg="${e(arg)}">${e(label)}</button>`
const list=(xs,render,empty)=>xs.map(render).join('')||'<p class="empty">'+e(empty)+'</p>'
const option=(v,label=v,selected=false)=>`<option value="${e(v)}" ${selected?'selected':''}>${e(label)}</option>`
const box=(title,html)=>`<section class="box"><h2>${e(title)}</h2>${html}</section>`
const split=(a,b)=>`<div class="columns"><div>${a}</div><div>${b}</div></div>`
const line=(title,copy,url)=>`<a class="line" href="${e(url)}"><span>${e(title)}<small>${e(copy)}</small></span><i class="mi mi-next" aria-hidden="true"></i></a>`
const grid=stats=>'<div class="stats">'+Object.entries(stats).map(([k,v])=>'<div><b>'+e(v)+'</b><small>'+e(k)+'</small></div>').join('')+'</div>'
const intro=(title,text,cta='')=>`<div class="intro"><div><h1>${e(title)}</h1><p>${e(text)}</p></div>${cta}</div>`
const pages={
 radar:['Radar','M12 12L20 4M15 3a9.5 9.5 0 1 0 6 6M12 7a5 5 0 1 0 5 5'],
 map:['Map','M3 20V8m6 12V3m6 17V12m6 8V6'],
 calls:['Convictions','M3 18l7-8 4 4 7-9m-7 0h7v7'],
 circles:['Circles','M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M8 14a7 7 0 1 0 14 0 7 7 0 1 0-14 0'],
 close:['Daily Close','M2 17h20M5 21h14M6 17a6 6 0 1 1 12 0M12 3v4M3 7l3 3m15-3-3 3'],
 rewind:['Wrapped','M12 5L2 12l10 7V5Zm10 0-10 7 10 7V5Z'],
 alerts:['Alerts','M4 17h16l-2-4V9a6 6 0 1 0-12 0v4ZM10 20q2 3 4 0'],
 profile:['Style','M4 20l1-5L17 3l4 4L9 19zM14 6l4 4']
}
sections.innerHTML=Object.entries(pages).map(([id,[label,path]])=>`<a href="#${id==='rewind'?'wrapped':id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</a>`).join('')
pages.wrapped=['Wrapped']
let tab,params,data,generation=0,timer,toastTimer,filter='All',kind='All',selected='SOL',amount=6
function notify(text){
 clearTimeout(toastTimer)
 $('#notice').textContent=text
 $('#notice').hidden=false
 toastTimer=setTimeout(()=>$('#notice').hidden=true,4200)
}
function radar(d){
 const {viewer,matches,trending}=d
 const hero=`<section class="hero"><div><b>MAXI FRIENDS &nbsp; / &nbsp; NETWORK</b><h1>MAXI Radar<span>.</span></h1>
 <p>Meet people who share your interests or need your skills.</p>
 <div class="actions">${viewer?link('#profile','Pick interests'):btn('login','Sign in for matches')}${link('/district/#people','Browse network')}</div></div>
 <div class="scope" aria-hidden="true"><i></i><i></i><i></i><i></i></div></section>`
 const cards=matches.slice(0,amount).map(p=>`<article class="person box" data-theme="${e(p.theme)}">
 ${identity(p)}<p>${e(p.headline||'')}</p><div>${tags(p.interests)}</div>
 ${p.reasons.map(r=>'<div class="reason">'+e(r)+'</div>').join('')}
 <div class="actions">${btn('peek','Preview',p.id)}<button data-shake="${p.id}"></button></div></article>`).join('')
 const total=(n,label)=>n&&n+' '+label+(n===1?'':'s')
 const rank=p=>[total(p.projects,'project'),total(p.pitches,'idea'),p.feedback&&p.feedback+' reviewed',total(p.days,'Floor day')].filter(Boolean).join(' · ')
 return hero+split(`<h2>${matches.some(p=>p.reasons.length)?'Your matches':'Discover people'}</h2>
 <div class="cards">${cards||'<p>No other public profiles yet.</p>'}</div>${amount<matches.length?btn('more','Show more'):''}`,
 box('Trending builders',`<small>LAST 7 DAYS</small>${list(trending,(p,i)=>`<div class="rank"><b>${i+1}</b><div>${identity(p)}<small>${e(rank(p))}</small></div></div>`,'Public contributions will appear here.')}
 <details><summary>How ranking works</summary>Among the latest 300 public profiles, confirmed projects started this week earn 5 points each, pitches 3, reviews of other ideas 2 and active Floor days 1. We count up to 3 projects, 3 pitches and 6 distinct reviews.</details>`)+
 box('On your radar',line('MAXI Seasons','Standings, bounties and rewards','/seasons/')+line('Social club','Friends, visitors and debates','/seasons/#social')+line('Work matches','Get alerts for your skills','#alerts')+line('Private circles','Invite friends to collaborate','#circles')))
}
const count=x=>x.watch+x.posts+x.calls
function market(d){
 const entries=[...d.map].sort((a,b)=>count(b)-count(a))
 const x=entries.find(x=>x.coin===selected)||entries[0]
 const latest=d.prices
 const price=latest?.assets?.find(a=>a.symbol===x.coin)
 const max=Math.max(1,count(entries[0]))
 return intro('Market map','Public watchlists, Floor mentions and Convictions. Select an asset to see the activity.',btn('refresh','Refresh'))+
 split(box('Community activity',`<div class="map">${entries.map(a=>`<button data-do="focus" data-arg="${a.coin}" aria-pressed="${a===x}" data-dark="${count(a)/max>=.58}" style="--heat:${count(a)/max}"><b>${a.coin}</b><span>${count(a)}</span></button>`).join('')}</div>
 <p>Darker tiles mean more activity. Each total includes current public watches plus calls and mentions in the last 24 hours, using up to 500 recent tagged posts.</p><small>Updated ${date(d.at)} · refreshes every minute</small>`),
 box('$'+x.coin,`<h2>${cash(price?.priceUsd)} ${delta(price?.change24h)}</h2><small>${price?e(latest.source)+' · '+(latest.stale?'Delayed · ':'')+date(latest.updatedAt):'Quote unavailable'}</small>
 ${grid({Watching:x.watch,Mentions:x.posts,Calls:x.calls})}
 <div class="actions">${link(coin(x.coin),'Market')}${link('#calls?coin='+x.coin,'Make a call')}</div>`)+
 box('From the Floor',list(x.recent,r=>line(r.name,r.body,who(r.id)),'No public mentions in the past day.')))
}
const stats=s=>grid({'Hit rate':rate(s),Hits:s.hits,Misses:s.decided-s.hits,Open:s.open,Unscored:s.unscored,'Avg. length':s.avg?s.avg+'d':'—'})+
 '<p>Best market · '+(s.best?e(s.best.coin)+' ('+s.best.hits+'/'+s.best.n+')':'Needs 3 scored calls in one market')+'</p>'
function calls(d){
 const p=d.profile,c=coins.includes(params.get('coin'))?params.get('coin'):'SOL'
 const heading=intro('Conviction Tracker','A public record of price targets and outcomes.',`<div class="actions">${link('#calls','All calls')}${d.viewer?link('#calls?owner='+d.viewer,'My record'):''}</div>`)
 const form=`<form id="publish">
 <div class="pair"><label>Market<select name="coin">${coins.map(x=>option(x,x,x===c)).join('')}</select></label>
 <label>Deadline<select name="days">${periods.map(x=>option(x,x+'d',x===7)).join('')}</select></label></div>
 <div class="between"><small id="quote" aria-live="polite"></small>${btn('prices','Update price')}</div>
 <label>At the deadline<select name="direction"><option value="above">At or above</option><option value="below">At or below</option></select></label>
 <label>Target in USD<input type="number" inputmode="decimal" name="goal" placeholder="Enter a price" step="any" min="0" max="1000000000000" required></label>
 ${d.canPost?`<label class="check"><input type="checkbox" name="floor"> Also post on the Floor</label>
 <textarea hidden name="note" aria-label="Floor note" maxlength="300" placeholder="Explain your thinking (optional)"></textarea>`:'<small>Only verified holders can cross-post to the Floor.</small>'}
 <p>Public and permanent, even if you delete the Floor post. One open call per market and duration. Hits and misses stay on your record.</p>
 <p>We use the first fresh quote we capture at or after the deadline, checking every 10 minutes. No quote within an hour means unscored.</p>
 <button class="primary">Publish call</button></form>`
 const items=list(d.calls,a=>`<article class="box call">
 <div class="between"><a href="#calls?owner=${a.owner}">${e(a.name)}</a><b class="status ${a.result}">${a.result==='void'?'Unscored':a.result}</b></div>
 <h2>${a.coin} ${a.goal>a.opening?'≥':'≤'} ${cash(a.goal)} · ${a.days}d</h2>
 <small>Published ${date(a.created)} · Due ${date(a.due)}</small>
 <p>Opened at ${cash(a.opening)} · ${e(a.source)} · ${date(a.quoted)}</p>
 ${a.checked?'<p>Closed at '+cash(a.closing)+' · '+e(a.provider)+' · '+date(a.checked)+'</p>':''}
 ${a.body?.includes('\n')?'<blockquote>'+e(a.body.split('\n').slice(1).join('\n'))+'</blockquote>':''}
 <div class="actions">${btn('receipt','Receipt',a.id)+btn('copy','Copy link',a.id)}${link(who(a.owner),'Profile')}</div></article>`,'No calls here yet.')
 const next=new URLSearchParams(params)
 next.set('before',d.next)
 return heading+split((p?box(p.name,identity(p)+stats(p.stats)):'')+items+(d.next?link('#calls?'+next,'Older calls'):''),
 box('Make a call',d.viewer?(p||params.has('call')||params.has('post')?'<details><summary>New call</summary>'+form+'</details>':form):btn('login','Sign in to publish')))
}
function quote(){
 const a=data.prices?.assets?.find(x=>x.symbol===$('#publish select').value)
 const ok=a&&Number.isFinite(a.priceUsd)&&!data.prices.stale
 $('#publish .primary').disabled=!ok
 $('#quote').textContent=a?cash(a.priceUsd)+' · '+(data.prices.stale?'Delayed · ':'')+date(data.prices.updatedAt):'Quote unavailable. Pick another market or refresh to retry.'
}
function circles(d){
 if(!d.group)return intro('Private circles','Invite up to 24 friends you’ve connected with through Handshakes.')+split(
 box('My circles',list(d.rooms,g=>g.state==='joined'?line(g.name,g.members+' joined · Hosted by '+g.host,'#circles?room='+g.id):
 `<article><h3>${e(g.name)}</h3><p>Invitation from ${e(g.host)}</p>${btn('accept','Join',g.id)} ${btn('leave','Decline',g.id)}</article>`,'Create a circle or ask a friend for an invitation.')),
 box('Start a circle','<form id="create"><label>Circle name<input name="name" maxlength="45" required placeholder="Studio crew"></label><button class="primary">Create circle</button></form>'))
 const g=d.group,host=g.owner===d.viewer
 const people=list(d.members,m=>`<div class="between"><span>${e(m.name)}${m.id===g.owner?' · Host':m.state==='invited'?' · Invited':''}</span>${host&&m.id!==d.viewer?btn('remove','Remove',m.id):''}</div>`,'')
 const invite=host?(d.friends.length?`<form id="invite"><label>Invite a friend<select name="peer">${d.friends.map(m=>option(m.id,m.name)).join('')}</select></label><button>Send invitation</button></form>`:line('Find friends','Connect with a Handshake first','/district/')):''
 const stars=coins.map(c=>`<button aria-pressed="${d.stars.includes(c)}" data-do="star" data-arg="${c}">${c}</button>`).join('')
 const prices=d.stars.map(c=>{const a=d.prices?.assets?.find(a=>a.symbol===c);return line(c,cash(a?.priceUsd),coin(c))}).join('')
 return intro(g.name,'Invite only · '+d.members.filter(m=>m.state==='joined').length+' joined',link('#circles','All circles'))+
 split(box('Circle board',`<form id="post"><select name="kind" aria-label="Post type">${['Discussion','Research','Project'].map(x=>option(x,x,x===kind)).join('')}</select><textarea required maxlength="900" name="body" aria-label="Post to circle" placeholder="Share a question, research note or task"></textarea><button class="primary">Post to circle</button></form>`)+
 `<div class="actions">${filters(['All','Discussion','Research','Project'],kind)}${btn('refresh','Refresh')}</div><div id="thread">${notes(d)}</div>`,
 box('Shared watchlist','<p>Tap a market to add or remove it for everyone.</p><div class="actions">'+stars+'</div>'+prices+(d.stars.length&&d.prices?'<small>'+(d.prices.stale?'Delayed · ':'')+date(d.prices.updatedAt)+'</small>':''))+
 box('Members',people+invite)+btn(host?'close':'leave',host?'Delete circle':'Leave circle',g.id))
}
const filters=(labels,current)=>labels.map(x=>`<button data-do="filter" data-arg="${x}" aria-pressed="${x===current}">${x}</button>`).join('')
function notes(d){
 return list(d.notes.filter(n=>kind==='All'||n.kind===kind),n=>`<article class="box"><small>${e(n.kind)} · ${e(n.name)} · ${date(n.created)}</small>
 <p class="body">${e(n.body)}</p><div class="actions">${n.kind==='Project'?btn('done',n.done?'Done · Reopen':'Mark done',n.id):''}${d.viewer===d.group.owner||d.viewer===n.author?btn('delete','Delete',n.id):''}</div></article>`,'No notes here yet.')
}
const jobs=xs=>list(xs,j=>line(j.title,j.project+' · '+j.terms.join(', '),'/work/'+j.id),'No matching openings right now.')
function close(d){
 if(d.locked)return intro('Daily Close','Clock in to unlock today’s personal recap.',link('/shift/','Go to MAXI HQ'))
 const assets=d.stamp?d.assets:(d.prices?.assets||[]).filter(x=>coins.includes(x.symbol)).map(a=>({coin:a.symbol,price:a.priceUsd,change:a.change24h}))
 const chosen=d.watch.length?d.watch:['BTC','ETH','SOL']
 const at=d.stamp?'Market snapshot · '+date(d.stamp):'Preview · The daily snapshot is taken between 6 and 7 PM Pacific when fresh prices are available.'
 return intro('Daily Close',at,link('#rewind','Weekly Rewind'))+
 split(box(d.watch.length?'Your watchlist':'Market highlights',chosen.map(c=>{
 const a=assets.find(x=>x.coin===c)
 return `<a href="${coin(c)}" class="line">${c}<span>${cash(a?.price)} &nbsp; ${delta(a?.change)}</span></a>`}).join('')+
 (d.prices?'<small>'+(d.prices.stale?'Delayed · ':'')+date(d.prices.updatedAt)+'</small>':'')+'<p>24h change · '+(d.watch.length?'Supported markets only':'Follow markets to personalize this view')+'</p>'+link('/markets/?watchlist=1','Edit watchlist'))+
 box('Ideas updated today',list(d.news,a=>line(a.title,a.name,'/boiler/?id='+a.id),'No new public ideas in the past 24 hours.')),
 box('Your shift',line(d.tasks+' of 3 missions complete',d.today+' · Pacific','/shift/'))+box('Work matches',jobs(d.work)+link('#alerts','Edit keywords'))+
 box('On the Floor',list(d.scene,a=>line(a.coin,a.posts+' mentions · '+a.calls+' calls','#map?coin='+a.coin),'No recent mentions or calls.')))
}
function rewind(d){
 return intro('MAXI Rewind',d.start+' – '+d.end+' · Your week at MAXI Friends',link('#wrapped','Open MAXI Wrapped'))+
 split(box('Your share card',`<label>Highlight<select id="award">${option('','Weekly summary')}${d.profile.earned.map(x=>option(x,x+' badge'))}</select></label><canvas width="1200" height="675" aria-label="Share card preview"></canvas>
 <div class="actions">${btn('download','Save PNG')}${navigator.canShare?btn('share','Share card'):''}<a id="tweet" class="act" target="_blank" rel="noopener noreferrer">Draft on X</a></div><p>Save the image to attach it to your draft. Only share what you’re comfortable making public.</p>`),
 box('This week',grid({...d.totals,calls:d.calls.open+d.calls.decided+d.calls.unscored})+'<p>Shifts and missions use Pacific dates. Other activity covers the past seven days.</p>')+
 box('Earned badges',tags(d.profile.earned)+line('Showcase your work','Edit badge and featured project','#profile')))
}
function style(d){
 const p=d.profile
 return intro('Profile style','Choose what appears on your profile and in Radar.',link('/profile','My profile'))+
 split(box('Customize',`<form id="style"><label>Default banner and profile strip<select name="theme">${themes.map(x=>option(x,x,p.theme===x)).join('')}</select></label>
 <small>Your uploaded cover image stays in place.</small><fieldset><legend>Public interests · up to 5</legend><div class="actions">${coins.map(x=>`<label class="check"><input type="checkbox" name="interest" value="${x}" ${p.interests.includes(x)?'checked':''}>${x}</label>`).join('')}</div></fieldset>
 <label>Earned badge<select name="badge">${p.earned.length?p.earned.map(x=>option(x,x,p.badge===x)).join(''):option('','No badges yet')}</select></label>
 <label>Featured project<select name="feature">${option(0,'None')}${p.work.map(x=>option(x.id,x.title,p.feature?.id===x.id)).join('')}</select></label>
 <small>Only projects confirmed by both collaborators are eligible.</small><button class="primary">Save style</button></form>`),
 box('Profile preview',identity(p)+'<div id="preview">'+strip(p)+'</div>'+(p.visible?'':'<p>Your profile is private.</p>'))+
 box('Reputation',grid({'Confirmed projects':p.stats.projects,'Ideas reviewed':p.stats.feedback,'Floor days':p.stats.days,'Pitches':p.stats.pitches})+
 '<p>Earn Collaborator for a confirmed project, Critic for reviewing three different ideas, Regular for seven active Floor days, Builder for a public pitch and On record for five scored calls.</p>'+link('#rewind','Share achievements')))
}
function alerts(d){
 const n=d.notifications,unread=n.items.filter(x=>!x.readAt)
 const items=filter==='Unread'?unread:filter==='Work'?n.items.filter(x=>x.type==='opportunity'||x.type==='job'):n.items
 const dest=x=>({job:'/work/'+Number(x.targetId),circle:'#circles',employee:who(x.targetId),person:who(x.targetId),conversation:'/inbox',message:'/inbox',team:'/teams',post:'/',floor:'/',handshake:'/district/?panel=handshakes'})[x.targetType]
 return intro('Alerts',unread.length+' unread in recent activity',link('/alerts','Notification settings'))+
 split(box('Recent activity',`<div class="actions">${filters(['All','Unread','Work'],filter)}${unread.length?btn('read','Mark all read'):''}</div>`+list(items,x=>`<article class="event"><small>${!x.readAt?'New · ':''}${e(x.createdAt)} UTC</small><h3>${e(x.title)}</h3><p>${e(x.body)}</p><div class="actions">${typeof dest(x)==='string'?link(dest(x),'Open'):''}${x.readAt?'':btn('read','Mark read',x.id)}</div></article>`,'You’re up to date.')),
 box('Opportunity alerts',`<form id="jobs"><strong>${!d.enabled?'Off':n.preferences.jobs?'On':'Paused in notification settings'}</strong><label>Keywords<input name="terms" required placeholder="video, design, Solana" value="${e(d.terms.join(', '))}"></label><small>Separate up to 8 keywords with commas. Get in-app alerts for new openings that match any keyword.</small><button class="primary">${d.enabled?'Update keywords':'Enable alerts'}</button>${d.enabled?btn('disable','Turn off'):''}</form>`)+box('Matching opportunities',jobs(d.matches)))
}
const render={wrapped:renderWeek,radar,map:market,calls,circles,close,rewind,profile:style,alerts}
async function load(){
 if(tab==='wrapped')return api('/seasons/wrapped')
 const query=params.size?'?'+params:''
 if(tab==='map'||tab==='calls'||tab==='circles'&&params.has('room')){
  const [result,prices]=await Promise.all([get(tab==='map'?'activity':tab+query),tape()])
  return {...result,prices}
 }
 if(tab==='alerts'){
  const [result,notifications]=await Promise.all([get('jobs'),api('/notifications')])
  return {...result,notifications}
 }
 const result=await get(tab)
 if(tab==='close'&&!result.locked&&!result.stamp)result.prices=await tape()
 return result
}
function paint(){
 view.innerHTML=render[tab](data)
 if($('#publish'))quote()
 if($('#award'))makeCard(data)
 if(tab==='wrapped')bindWeek(data,view)
}
async function route(keep=false,posted=false){
 const draft=keep&&!posted&&$('#post textarea')?{body:$('#post textarea').value,kind:$('#post select').value}:null
 const seq=++generation,session=token()
 clearInterval(timer)
 const [key,search]=location.hash.slice(1).split('?')
 tab=Object.hasOwn(pages,key)?key:'radar'
 params=new URLSearchParams(search)
 if(!keep){
  $('#notice').hidden=true
  window.scrollTo(0,0)
  selected=params.get('coin')||'SOL'
  filter=kind='All'
  amount=6
 }
 sections.querySelectorAll('a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+tab?'page':'false'))
 document.title='MAXI '+pages[tab][0]+' · Maxi Friends'
 if(!token()&&!['map','radar','calls'].includes(tab)){
  view.innerHTML=intro(pages[tab][0],'Sign in to open your personal workspace.',btn('login','Sign in'))
  return
 }
 const before=scrollY
 if(!keep)view.innerHTML='<div class="skeleton" role="status">Loading '+pages[tab][0]+'…</div>'
 try{
  const result=await load()
  if(seq!==generation||session!==token())return
  data=result
  paint()
  if(draft&&$('#post textarea')){
   $('#post textarea').value=draft.body
   $('#post select').value=draft.kind
  }
  if(keep)window.scrollTo(0,before)
  if(tab==='map'||data.group)timer=setInterval(async()=>{
   if(document.hidden)return
   try{
    const update=await load()
    if(seq!==generation)return
    data=update
    if(tab==='map'){
     const focused=view.contains(document.activeElement)?document.activeElement.dataset.arg:null
     if(!view.contains(document.activeElement)||coins.includes(focused)){
      paint()
      if(focused)view.querySelector('[data-arg="'+focused+'"]')?.focus({preventScroll:true})
     }
    }
    else if(!view.querySelector('form:focus-within')&&!$('#post textarea').value&&!view.contains(document.activeElement)){
     const drafts=[$('#post select').value,$('#invite select')?.value]
     paint()
     $('#post select').value=drafts[0]
     if(drafts[1]&&$('#invite select')?.querySelector('option[value="'+Number(drafts[1])+'"]'))$('#invite select').value=drafts[1]
    }
    else if(!$('#thread').contains(document.activeElement))$('#thread').innerHTML=notes(data)
   }catch(err){
    if(seq===generation&&data.group&&/unavailable|sign in/i.test(err.message))route()
   }
  },60000)
 }catch(err){
  if(keep&&draft&&seq===generation&&!/unavailable|sign in/i.test(err.message)){notify(err.message);return}
  if(seq===generation)view.innerHTML=intro('Couldn’t load this view',window.MF.viewError(err),btn('refresh','Retry'))+link('#radar','Back to Radar')
 }
}
function navigate(hash){
 if(location.hash===hash)route()
 else location.hash=hash
}
async function perform(el,fn){
 const seq=generation
 el.disabled=true
 try{await fn(()=>generation===seq)}
 catch(error){if(seq===generation&&error.name!=='AbortError')notify(error.message)}
 finally{el.disabled=false}
}
view.addEventListener('change',ev=>{
 const t=ev.target
 if(t.name==='coin')quote()
 if(t.name==='floor')$('#publish textarea').hidden=!t.checked
 if(t.id==='award')makeCard(data)
 if(t.closest('#style')){
  const f=new FormData($('#style')),interests=f.getAll('interest')
  if(interests.length>5){t.checked=false;notify('Choose up to five interests.');return}
  const feature=data.profile.work.find(x=>x.id===+f.get('feature'))
  $('#preview').innerHTML=strip({...data.profile,...Object.fromEntries(f),interests,feature})
 }
})
view.addEventListener('submit',event=>{
 const form=event.target
 if(!['style','publish','jobs','create','invite','post'].includes(form.id))return
 event.preventDefault()
 const f=new FormData(form),b=Object.fromEntries(f)
 perform(form.querySelector('.primary')||form.querySelector('button'),async current=>{
  let message='Saved'
  if(form.id==='publish'){
   if(!confirm('Publish a permanent public call for '+b.coin+' at or '+b.direction+' '+cash(+b.goal)+' in '+b.days+' days'+(b.floor?' and post it on the Floor':'')+'?'))return
   const r=await get('calls',{...b,days:+b.days,goal:+b.goal,floor:!!b.floor,note:b.floor?b.note:''})
   if(current())navigate('#calls?call='+r.call)
   return
  }
  if(form.id==='style')await get('profile',{...b,interests:f.getAll('interest'),feature:+b.feature})
  else if(form.id==='jobs')await get('jobs',b)
  else{
   const result=await get('circles',{...b,action:form.id,room:data.group?.id})
   if(!current())return
   if(form.id==='create')return navigate('#circles?room='+result.room)
   if(form.id==='post'){kind=b.kind;message='Posted'}
   else message='Invitation sent'
  }
  if(current()){notify(message);await route(true,form.id==='post')}
 })
})
view.addEventListener('click',event=>{
 const el=event.target.closest('button[data-do]')
 if(!el)return
 const {do:action,arg}=el.dataset
 if(action==='peek')return
 if(action==='receipt')return card(receipt(data.calls.find(x=>x.id===+arg)))
 perform(el,async current=>{
  if(action==='login')return login()
  if(action==='refresh')return route(true)
  if(action==='prices'){
   const prices=await tape()
   if(current()){data.prices=prices;quote()}
   return
  }
  if(action==='focus'){selected=arg;paint();view.querySelector('[data-arg="'+arg+'"]').focus({preventScroll:true});return}
  if(action==='more'){amount+=6;paint();return}
  if(action==='filter'){
   if(tab==='alerts'){filter=arg;paint()}
   else{
    kind=arg
    $('#thread').innerHTML=notes(data)
    view.querySelectorAll('[data-do="filter"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.arg===kind)))
   }
   return
  }
  if(action==='copy'){
   const url=location.origin+'/community/#calls?call='+arg
   try{await navigator.clipboard.writeText(url);notify('Link copied')}catch{prompt('Copy this link',url)}
   return
  }
  if(['share','download'].includes(action))return saveCard(action)
  if(action==='read'){
   await api('/notifications/read',arg?{id:+arg}:{})
   window.dispatchEvent(new Event('mf:alerts-read'))
  }
  else if(action==='disable')await get('jobs',{enabled:false})
  else{
   const warnings={leave:'Leave or decline this circle?',close:'Permanently delete this circle and everything in it?',remove:'Remove this member or invitation?',delete:'Delete this entry?'}
   if(warnings[action]&&!confirm(warnings[action]))return
   const body={action,room:data.group?.id||+arg}
   if(action==='star')Object.assign(body,{coin:arg,add:!data.stars.includes(arg)})
   if(action==='remove')body.peer=+arg
   if(action==='delete'||action==='done')Object.assign(body,{note:+arg,done:!data.notes.find(x=>x.id===+arg)?.done})
   const result=await get('circles',body)
   if(!current())return
   if(action==='accept')return navigate('#circles?room='+result.room)
   if(result.left)return navigate('#circles')
  }
  if(current())await route(true)
 })
})
window.addEventListener('hashchange',()=>route())
window.addEventListener('pageshow',ev=>{if(ev.persisted)route()})
window.addEventListener('storage',ev=>{if(!ev.key||ev.key==='maxi.employee.session.v1')route()})
route()
