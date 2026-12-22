import {matchPost} from './moments/discovery.js'
(()=>{
        const slug=location.pathname.match(/^\/c\/([a-z0-9][a-z0-9-]{2,31})\/?$/i)?.[1]?.toLowerCase()
        if(!slug||['stuck','token'].includes(slug))return
        fetch('https://maxi-friends-beta.foolyonsol.workers.dev/token/community/directory?view=resolve&slug='+slug,{cache:'no-store'})
          .then(r=>r.json()).then(d=>location.replace(d.success&&/^\/c\/(stuck\/|token\/\?asset=)/.test(d.url)?d.url:'/markets/'))
          .catch(()=>location.replace('/markets/'))
      })();
const {api,esc,major,login,token}=window.MF
const $=s=>document.querySelector(s)
const add=(host,cls,html)=>{const el=document.createElement('div');el.className=cls;el.innerHTML=html;host.append(el);return el}
const icons={
 fire:['Fire','#ff683c','<path d="M10 2Q21 8 20 15a8 8 0 0 1-16 0Q4 10 8 8l1 4q4-4 1-10Z"/><path fill="#ffea62" d="M9 18q-1-2 4-7 0 3 2 5a3.2 3.2 0 1 1-6 2Z"/>'],
 deal:['Respect','#62d8ac','<path d="m2 8 6-4 4 2 4-1 6 4-2 7-8 5-9-5Z"/><path fill="none" d="m12 6-5 5q1 3 6-1l6 6m-7-1 4 3m-7-1 3 3"/>'],
 eyes:['Watching','#fff','<ellipse cx="6.8" cy="12" rx="5" ry="8"/><ellipse cx="17.2" cy="12" rx="5" ry="8"/><g fill="#121421"><circle cx="5" cy="13" r="2.5"/><circle cx="15.5" cy="13" r="2.5"/></g>'],
 laugh:['LOL','#ffda34','<circle cx="12" cy="12" r="10"/><path fill="none" d="m6 7 3 2-3 1m12-3-3 2 3 1"/><path fill="#fff" d="M6 13h12q-6 11-12 0Z"/>'],
 brain:['Great idea','#c09aff','<path d="M8 16a8 8 0 1 1 8 0v2H8Z"/><path fill="none" d="M10 21h4m-2-4v-5l-3-2m3 2 3-2"/>']
}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="#181726" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="'+icons[k][1]+'">'+icons[k][2]+'</svg>'
const polls={up:'Bullish',flat:'Neutral',down:'Bearish'}
const records=new WeakMap()
function toast(text){
 const n=$('#floor-tip')||add(document.body,'floor-tip','')
 n.id='floor-tip';n.setAttribute('role','status');n.textContent=text
 clearTimeout(n.timer);n.timer=setTimeout(()=>n.remove(),3500)
}
function draw(card,rows){
 const r=records.get(card)
 r.rows=rows
 const active=k=>rows.find(x=>x.choice===k)
 const expanded=r.bar.dataset.open==='true'
 r.bar.innerHTML='<button class="feels-toggle" aria-expanded="'+expanded+'">'+(expanded?'Done':'+ React')+'</button>'+Object.keys(icons).map(k=>{
  const a=active(k),label=icons[k][0]
  return '<button class="'+(a?.total?'has-count':'')+'" title="'+label+'" aria-label="'+label+' · '+(a?.total||0)+'" aria-pressed="'+!!a?.mine+'" data-choice="'+k+'">'+icon(k)+(a?.total||'')+'</button>'
 }).join('')
 r.bar.dataset.open=String(expanded)
 const toggle=r.bar.firstElementChild
 toggle.onclick=()=>{
  const open=r.bar.dataset.open!=='true'
  r.bar.dataset.open=String(open)
  toggle.setAttribute('aria-expanded',String(open))
  toggle.textContent=open?'Done':'+ React'
 }
 if(r.poll){
  const n=rows.reduce((v,x)=>v+(x.kind==='vote'?x.total:0),0)
  r.poll.innerHTML='<div><b>Next 24h · $'+r.symbol+'</b><small>'+n+' vote'+(n===1?'':'s')+'</small></div><div>'+Object.keys(polls).map(k=>{
   const a=active(k),pct=n?Math.round(100*(a?.total||0)/n):0
   return '<button style="--pct:'+pct+'%" aria-pressed="'+!!a?.mine+'" data-choice="'+k+'">'+polls[k]+(n?'<strong>'+pct+'%</strong>':'')+'</button>'
  }).join('')+'</div><a href="/markets/?tool=radar&coin='+r.symbol+'">Compare with trader positions</a>'
 }
}
async function pick(b){
 const card=b.closest('article'),r=records.get(card),k=b.dataset.choice
 if(!token())return login()
 if(r.busy||!r.rows)return
 const before=r.rows,kind=polls[k]?'vote':'reaction',choice=before.some(x=>x.mine&&x.choice===k)?'':k
 const local=before.map(x=>x.kind!==kind?x:{...x,mine:false,total:x.total-Number(x.mine)})
 if(choice){
  const a=local.find(x=>x.choice===choice)
  if(a){a.mine=true;a.total++}else local.push({choice,kind,mine:true,total:1})
 }
 r.busy=true
 draw(card,local)
 const picked=card.querySelector('[data-choice="'+k+'"]')
 const btn=picked.getClientRects().length?picked:r.bar.firstElementChild
 btn.focus({preventScroll:true})
 if(choice&&!matchMedia('(prefers-reduced-motion: reduce)').matches)btn.animate([{transform:'scale(.92)'},{transform:'translateY(-5px) rotate(-7deg) scale(1.17)'},{transform:'none'}],{duration:350})
 try{
  const result=await api('/gather/reactions',{post:+card.dataset.post,kind,choice})
  const refocus=document.activeElement===btn
  draw(card,result.items)
  if(refocus){
   const next=card.querySelector('[data-choice="'+k+'"]')
   ;(next.getClientRects().length?next:r.bar.firstElementChild).focus({preventScroll:true})
  }
 }catch(err){draw(card,before);toast(err.message)}finally{r.busy=false}
}
function composer(box){
 const input=box.querySelector('textarea')
 if(!input)return
 if(box.querySelector('.floor-studio')){
  if(input.value!==box.lastDraft)box.syncDraft?.()
  return
 }
 const strip=add(box,'floor-studio','<select hidden aria-label="Poll ticker">'+major.filter(k=>!['USDT','USDC'].includes(k)).map(k=>'<option>'+k+'</option>').join('')+'</select><small></small>')
 input.after(strip)
 const footer=box.querySelector('footer'),media=footer.querySelector('.composer-tool')
 const tool=(label,key,path)=>{
  const button=document.createElement('button')
  button.type='button';button.className='composer-tool floor-tool'
  button.title=label;button.setAttribute('aria-label',label);button.dataset.format=key
  button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
  media.after(button)
  return button
 }
 const preview=tool('Preview post','preview','M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')
 const chart=tool('Attach a market chart','chart','M3 4v16h18M6 15l5-6 4 3 6-8m-5 0h5v5')
 const poll=tool('Add or remove a market poll','poll','M4 6h16M4 12h9M4 18h13')
 const select=strip.querySelector('select')
 const prefix=/^Market check · \$([A-Z]+)\n/
 const update=()=>{
  box.lastDraft=input.value
  const symbol=input.value.match(prefix)?.[1]
  strip.hidden=select.hidden=!symbol
  if(symbol)select.value=symbol
  poll.setAttribute('aria-pressed',String(!!symbol))
  const hint=strip.querySelector('small')
  if(symbol&&!hint.textContent)hint.textContent='24h poll · Bullish, neutral or bearish?'
  input.placeholder='What’s happening?'
  preview.hidden=!input.value.trim()&&!box.querySelector('.floor-image-preview')
 }
 const write=value=>{
  if(value.length>800)return toast('Shorten your post first.')
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,value)
  input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();update()
 }
 const format=enabled=>write((enabled?'Market check · $'+(select.value||'BTC')+'\n':'')+input.value.replace(prefix,''))
 poll.onclick=()=>format(select.hidden)
 select.onchange=()=>format(true)
 chart.onclick=()=>{
  const d=document.createElement('dialog')
  d.className='floor-preview'
  d.innerHTML='<b>Attach a market chart</b><p>The first ticker in your post shows a market card with the latest available data.</p><div class="floor-tickers">'+major.map(k=>'<button data-ticker="'+k+'">$'+k+'</button>').join('')+'</div><button data-gs="start" data-value="">More chart post options</button><button>Cancel</button>'
  document.body.append(d);d.onclose=()=>d.remove()
  d.onclick=ev=>{
   if(!ev.target.matches('button'))return
   const symbol=ev.target.dataset.ticker
   d.close()
   if(!symbol)return
   if(!select.hidden){
    if(![...select.options].some(o=>o.value===symbol))return toast('Choose a poll ticker other than a stablecoin.')
    select.value=symbol;format(true)
   }else write('$'+symbol+' '+input.value.replace(/^\$[A-Z0-9]+\s+/,''))
  }
  d.showModal()
 }
 box.syncDraft=update;input.addEventListener('input',update);update()
 box.addEventListener('click',ev=>{
  if(ev.target.closest('footer .primary')&&/^Market check · \$[A-Z]+$/.test(input.value.trim())){
   ev.preventDefault();ev.stopPropagation();toast('Add your take under the poll first.')
  }
 },true)
 preview.onclick=()=>{
  const d=document.createElement('dialog')
  d.className='floor-preview'
  const src=box.querySelector('.floor-image-preview img')?.src
  d.innerHTML='<small>PUBLIC POST · PREVIEW</small><p>'+esc(input.value)+'</p>'+(!select.hidden?'<b>Bullish · Neutral · Bearish</b>':'')+'<button>Keep editing</button>'
  if(src){const img=new Image();img.src=src;d.querySelector('button').before(img)}
  const studio=document.createElement('a')
  studio.textContent='Open MAXI Studio'
  studio.href='/studio/'
  studio.target='_blank'
  studio.rel='noopener'
  d.append(studio)
  document.body.append(d);d.onclose=()=>d.remove();d.querySelector('button').onclick=()=>d.close();d.showModal()
 }
}
let preference=null,stars=new Set()
document.addEventListener('maxi:rank',({detail})=>{
 preference=detail.focus
 stars=new Set(detail.watched.filter(x=>!x.chainId).map(x=>x.symbol))
 const select=$('.floor-filter select')
 if(select&&!select.dataset.chosen&&(stars.size||preference)){
  select.value='personal'
  const feed=$('.floor-main .feed')
  if(feed){feed.dataset.show='personal';sortFeed(feed)}
 }
})
function sortFeed(feed){
 const mode=feed.dataset.show
 let count=0
 for(const c of feed.querySelectorAll('.floor-post')){
  const r=records.get(c)
  if(!r)continue
  const visible=mode==='markets'?r.market:mode==='media'?!!c.querySelector('.floor-post-image'):true
  c.classList.toggle('off-floor',!visible)
  if(visible)count++
  const value=[...c.querySelectorAll('.post-actions span')].reduce((n,x)=>n+(Number(x.textContent)||0),0)+(r.rows||[]).reduce((n,x)=>n+x.total,0)
  const meta=c.querySelector('.post-meta')
  const match=mode==='personal'?matchPost(c.querySelector('p')?.textContent||'',stars,preference?.role,!!c.querySelector('.floor-post-image'),r.market,!!c.querySelector('.profile-peek-actions .following')):null
  if(meta&&match?.reason)meta.dataset.mixReason=match.reason
  else if(meta)delete meta.dataset.mixReason
  c.style.order=mode==='hot'?-value:-(match?.score||0)
 }
 const tip=feed.querySelector('.floor-sort small')
 const filtered=!count&&(mode==='markets'||mode==='media')
 const text=filtered?'No '+(mode==='media'?'media':'market')+' posts in this batch.':mode==='hot'?'Most interactions on loaded posts':''
 if(tip.textContent!==text)tip.textContent=text
 const reset=tip.parentElement.querySelector('.reset-floor')
 if(filtered&&!reset){
  const button=add(tip.parentElement,'reset-floor','<button type="button">Show latest posts</button>').firstElementChild
  button.onclick=()=>{
   const filter=$('.floor-main .floor-filter select')
   if(filter){filter.value='latest';filter.dispatchEvent(new Event('change',{bubbles:true}));filter.focus({preventScroll:true})}
  }
 }else if(!filtered)reset?.remove()
}
let liveHosts=new Set()
function markLive(){
 for(const a of document.querySelectorAll('.floor-post .post-avatar')){
  const id=Number(a.pathname?.match(/^\/people\/(\d+)\/?$/)?.[1])
  const live=liveHosts.has(id)
  a.classList.toggle('floor-on-air',live)
  if(live)a.title='Live now'
  else if(a.title==='Live now')a.removeAttribute('title')
 }
}
document.addEventListener('maxi:live-hosts',ev=>{liveHosts=new Set(ev.detail);markLive()})
const updatesFor=new WeakMap()
function communityUpdates(feed){
 const key=token()||''
 if(updatesFor.get(feed)===key)return
 updatesFor.set(feed,key)
 feed.querySelector('.team-bulletins')?.remove()
 api('/token/community/directory?view=floor').then(({items})=>{
  if(!feed.isConnected||!items.length||updatesFor.get(feed)!==key)return
  const row=add(feed,'team-bulletins','')
  row.style.cssText='display:flex;overflow-x:auto;gap:10px;padding:10px 0;scroll-snap-type:x proximity;scrollbar-width:thin'
  row.setAttribute('aria-label','Community updates')
  row.innerHTML=items.map(x=>`<a href="${esc(x.url)}" style="scroll-snap-align:start;flex:0 0 min(84%,330px);background:#f0f4ff;padding:14px 16px;border-radius:15px;text-decoration:none;color:#112047;overflow-wrap:anywhere"><small style="display:block;color:#1544c9;font-weight:750;margin-bottom:6px">$${esc(x.symbol)} · ${x.following?'Following':'Team update'} · ${new Date(x.created).toLocaleDateString()}</small><strong>${esc(x.title)}</strong></a>`).join('')
  feed.prepend(row)
 }).catch(()=>{})
}
function offerNextStep(){
 const card=$('.floor-main > .state-card')
 if(!card||card.querySelector('.floor-next'))return
 const following=card.textContent==='Follow builders to create your personal Floor feed.'
 if(!following&&card.textContent!=='No Floor posts yet. Start the shift.')return
 if(!following&&!token()&&card.firstChild?.nodeType===3)card.firstChild.textContent='No posts yet. Meet people in the Network.'
 const row=add(card,'floor-next','<a href="/district/#people">Find people</a>')
 if(following){
  const btn=document.createElement('button')
  btn.type='button'
  btn.textContent='Back to For You'
  btn.onclick=()=>{
   const tab=$('.floor-main .floor-tabs button')
   tab?.click()
   tab?.focus({preventScroll:true})
  }
  row.append(btn)
 }
}
function mount(){
 offerNextStep()
 const box=$('.floor-main .floor-composer')
 if(box)composer(box)
 const feed=$('.floor-main .feed')
 if(!feed)return
 communityUpdates(feed)
 if(!feed.querySelector('.floor-sort')){
  const nav=add(feed,'floor-sort','<small></small>')
  feed.prepend(nav)
  feed.addEventListener('click',ev=>{const b=ev.target.closest('[data-choice]');if(b)pick(b)})
 }
 const tabs=$('.floor-main .floor-tabs')
 if(tabs&&!tabs.querySelector('.floor-filter')){
  const filter=add(tabs,'floor-filter','<select aria-label="Filter posts"><option value="personal">My mix</option><option value="latest">Latest</option><option value="hot">Hot</option><option value="markets">Markets</option><option value="media">Media</option></select>')
  filter.querySelector('select').value=preference||stars.size?'personal':'latest'
  filter.onchange=ev=>{
   ev.target.dataset.chosen='1'
   const list=$('.floor-main .feed')
   if(!list)return
   list.dataset.show=ev.target.value
   sortFeed(list)
  }
 }
 if(!feed.dataset.show)feed.dataset.show=tabs?.querySelector('.floor-filter select')?.value||'latest'
 const fresh=[]
 for(const c of feed.querySelectorAll('.floor-post[data-post]')){
  if(records.has(c))continue
  const p=c.querySelector('p'),actions=c.querySelector('.post-actions')
  if(!p||!actions)continue
  const body=p.textContent,symbol=/^Market check · \$([A-Z]+)\r?\n/.exec(body)?.[1]
  const bar=add(c,'floor-feels','')
  actions.before(bar)
  bar.addEventListener('keydown',ev=>{
   if(ev.key==='Escape'&&bar.dataset.open==='true'){
    bar.firstElementChild.click()
    bar.firstElementChild.focus({preventScroll:true})
   }
  })
  for(const btn of actions.querySelectorAll('[aria-label]'))btn.title=btn.getAttribute('aria-label')
  let poll
  if(major.includes(symbol)){poll=add(c,'floor-poll','');p.after(poll);c.classList.add('has-poll')}
  if(/^(Looking for collaborators|Small win)\n/.test(body))c.dataset.kind=body.startsWith('Small')?'win':'collab'
  records.set(c,{bar,poll,symbol,market:/\$[a-z0-9]{2,20}\b/i.test(body)})
  fresh.push(c)
 }
 if(!fresh.length)return
 markLive()
 sortFeed(feed)
 while(fresh.length){
  const cards=fresh.splice(0,80)
  api('/gather/reactions?ids='+cards.map(c=>Number(c.dataset.post)).join(',')).then(d=>{
   for(const c of cards)draw(c,d.items.filter(x=>x.post===+c.dataset.post))
   if(feed.isConnected)sortFeed(feed)
  }).catch(()=>{
   for(const c of cards){const r=records.get(c);r.bar.innerHTML='<button>Retry reactions</button>';r.bar.firstChild.onclick=()=>{r.bar.remove();r.poll?.remove();records.delete(c);mount()}}
  })
 }
}
// Recompute reasons when a follow changes without loading another page of posts.
let queued=false,followChanged=false
new MutationObserver(changes=>{
 if(changes.some(x=>x.target.closest?.('.profile-peek-actions')))followChanged=true
 if(!queued){queued=true;requestAnimationFrame(()=>{queued=false
  mount()
  const feed=followChanged&&$('.floor-main .feed[data-show="personal"]')
  followChanged=false
  if(feed)sortFeed(feed)
 })}}).observe(document.body,{childList:true,subtree:true})
mount()

// Keep visible totals current without replacing a focused control or an optimistic update.
document.addEventListener('maxi:refresh-reactions',async()=>{
 const who=token()
 const cards=[...document.querySelectorAll('.floor-main .floor-post[data-post]')].filter(c=>{
  const box=c.getBoundingClientRect()
  return records.get(c)?.rows&&box.height&&box.bottom>0&&box.top<innerHeight
 }).slice(0,20)
 if(!cards.length)return
 const prior=cards.map(c=>records.get(c).rows)
 try{
  const data=await api('/gather/reactions?ids='+cards.map(c=>Number(c.dataset.post)).join(','))
  if(token()!==who||document.hidden)return
  cards.forEach((c,i)=>{
   const r=records.get(c)
   if(!c.isConnected||!r||r.busy||r.rows!==prior[i]||c.matches(':focus-within,:hover'))return
   const next=data.items.filter(x=>x.post===+c.dataset.post)
   if(JSON.stringify(next)!==JSON.stringify(r.rows))draw(c,next)
  })
 }catch{}
})
