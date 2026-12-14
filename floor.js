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
 r.bar.innerHTML=Object.keys(icons).map(k=>{
  const a=active(k),label=icons[k][0]
  return '<button title="'+label+'" aria-label="'+label+' · '+(a?.total||0)+'" aria-pressed="'+!!a?.mine+'" data-choice="'+k+'">'+icon(k)+(a?.total||'')+'</button>'
 }).join('')
 if(r.poll){
  const n=rows.reduce((v,x)=>v+(x.kind==='vote'?x.total:0),0)
  r.poll.innerHTML='<div><b>Next 24h · $'+r.symbol+'</b><small>'+n+' vote'+(n===1?'':'s')+'</small></div><div>'+Object.keys(polls).map(k=>{
   const a=active(k),pct=n?Math.round(100*(a?.total||0)/n):0
   return '<button style="--pct:'+pct+'%" aria-pressed="'+!!a?.mine+'" data-choice="'+k+'">'+polls[k]+(n?'<strong>'+pct+'%</strong>':'')+'</button>'
  }).join('')+'</div><a href="/markets/?tool=radar&coin='+r.symbol+'">Compare with trader positions →</a>'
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
 const btn=card.querySelector('[data-choice="'+k+'"]')
 btn.focus({preventScroll:true})
 if(choice&&!matchMedia('(prefers-reduced-motion: reduce)').matches)btn.animate([{transform:'scale(.92)'},{transform:'translateY(-5px) rotate(-7deg) scale(1.17)'},{transform:'none'}],{duration:350})
 try{
  const result=await api('/gather/reactions',{post:+card.dataset.post,kind,choice})
  const refocus=document.activeElement===btn
  draw(card,result.items)
  if(refocus)card.querySelector('[data-choice="'+k+'"]').focus({preventScroll:true})
 }catch(err){draw(card,before);toast(err.message)}finally{r.busy=false}
}
function composer(box){
 const input=box.querySelector('textarea')
 if(!input)return
 if(box.querySelector('.floor-studio')){
  if(input.value!==box.lastDraft)box.syncDraft?.()
  return
 }
 const strip=add(box,'floor-studio','<div><button data-format="update">Update</button><button data-format="poll">Market poll</button><button data-format="collab">Collab</button><button data-format="win">Win</button></div><select hidden aria-label="Poll ticker">'+major.filter(k=>!['USDT','USDC'].includes(k)).map(k=>'<option>'+k+'</option>').join('')+'</select><small></small>')
 input.before(strip)
 const select=strip.querySelector('select')
 const prefix=/^(Market check · \$[A-Z]+|Looking for collaborators|Small win)\n/
 const update=()=>{
  box.lastDraft=input.value
  const m=input.value.match(prefix)?.[1]||''
  const type=m.startsWith('Market')?'poll':m.startsWith('Looking')?'collab':m?'win':'update'
  select.hidden=type!=='poll'
  if(!select.hidden)select.value=m.split('$')[1]
  for(const b of strip.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.format===type))
  const hint={update:'',poll:'Next 24 hours · Bullish, neutral or bearish? Add your take.',collab:'Who do you need and what will you build?',win:'What went right? Tag someone who helped.'}[type]
  strip.querySelector('small').textContent=hint
  input.placeholder='What’s happening on the Floor?'
 }
 const format=type=>{
  const header={update:'',poll:'Market check · $'+(select.value||'BTC')+'\n',collab:'Looking for collaborators\n',win:'Small win\n'}[type]
  const value=header+input.value.replace(prefix,'')
  if(value.length>800)return toast('Shorten your post to fit the heading.')
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,value)
  input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();update()
 }
 strip.onclick=ev=>{if(ev.target.dataset.format)format(ev.target.dataset.format)}
 select.onchange=()=>format('poll')
 box.syncDraft=update;input.addEventListener('input',update);update()
 box.addEventListener('click',ev=>{
  if(ev.target.closest('footer .primary')&&/^(Market check · \$[A-Z]+|Looking for collaborators|Small win)$/.test(input.value.trim())){
   ev.preventDefault();ev.stopPropagation();toast('Add a message under the heading first.')
  }
 },true)
 const preview=add(box,'preview-wrap','<button type="button">Preview</button>')
 box.querySelector('footer')?.before(preview)
 preview.querySelector('button').onclick=()=>{
  const d=document.createElement('dialog')
  d.className='floor-preview'
  const src=box.querySelector('.floor-image-preview img')?.src
  d.innerHTML='<small>PUBLIC POST · PREVIEW</small><p>'+esc(input.value)+'</p>'+(!select.hidden?'<b>Bullish · Neutral · Bearish</b>':'')+'<button>Keep editing</button>'
  if(src){const img=new Image();img.src=src;d.querySelector('button').before(img)}
  document.body.append(d);d.onclose=()=>d.remove();d.querySelector('button').onclick=()=>d.close();d.showModal()
 }
}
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
  c.style.order=mode==='hot'?-value:0
 }
 const tip=feed.querySelector('.floor-sort small')
 const text=!count?'No matching posts here. Try Latest.':mode==='hot'?'Most interactions on loaded posts':''
 if(tip.textContent!==text)tip.textContent=text
}
function mount(){
 const box=$('.floor-main .floor-composer')
 if(box)composer(box)
 const feed=$('.floor-main .feed')
 if(!feed)return
 if(!feed.querySelector('.floor-sort')){
  const nav=add(feed,'floor-sort','<div>'+['Latest','Hot','Markets','Media'].map((k,i)=>'<button data-mode="'+k.toLowerCase()+'" aria-pressed="'+!i+'">'+k+'</button>').join('')+'</div><small></small>')
  feed.prepend(nav)
  nav.onclick=ev=>{
   if(!ev.target.dataset.mode)return
   feed.dataset.show=ev.target.dataset.mode
   for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===ev.target))
   sortFeed(feed)
  }
  feed.addEventListener('click',ev=>{const b=ev.target.closest('[data-choice]');if(b)pick(b)})
 }
 const fresh=[]
 for(const c of feed.querySelectorAll('.floor-post[data-post]')){
  if(records.has(c))continue
  const p=c.querySelector('p'),actions=c.querySelector('.post-actions')
  if(!p||!actions)continue
  const body=p.textContent,symbol=/^Market check · \$([A-Z]+)\r?\n/.exec(body)?.[1]
  const bar=add(c,'floor-feels','')
  actions.before(bar)
  let poll
  if(major.includes(symbol)){poll=add(c,'floor-poll','');p.after(poll);c.classList.add('has-poll')}
  if(/^(Looking for collaborators|Small win)\n/.test(body))c.dataset.kind=body.startsWith('Small')?'win':'collab'
  records.set(c,{bar,poll,symbol,market:/\$[a-z0-9]{2,20}\b/i.test(body)})
  fresh.push(c)
 }
 if(!fresh.length)return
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
let queued=false
new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;mount()})}}).observe(document.body,{childList:true,subtree:true})
mount()
