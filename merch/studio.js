const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pieces=['Tee','Hoodie','Tote','Cap']
const shapes={
 Tee:'M74 12 Q100 31 126 12 L181 36 199 82 158 100 150 84 153 190 Q100 196 47 190 L50 84 42 100 1 82 19 36Z',
 Hoodie:'M69 28 Q70 2 100 2 Q130 2 131 28 L170 44 199 161 169 171 151 111 154 193 46 193 49 111 31 171 1 161 30 44Z',
 Tote:'M30 52 H170 L165 191 H35Z',
 Cap:'M19 125 Q15 38 100 38 Q185 38 181 125 Q198 150 194 156 Q100 135 6 156 Q2 150 19 125Z'
}
const seams={
 Tee:'M74 12 Q100 53 126 12 M19 36 Q46 49 50 84 M181 36 Q154 49 150 84 M48 183 Q100 188 152 183 M6 75 L45 92 M194 75 L155 92',
 Hoodie:'M69 28 L100 55 131 28 M84 43 V74 M116 43 V74 M60 165 L76 137 H124 L140 165 V173 H60Z M46 182 H154',
 Tote:'M65 65 V42 A35 35 0 1 1 135 42 V65 M31 62 H169 M35 181 H165',
 Cap:'M19 125 Q100 100 181 125 M100 38 Q40 41 50 118 M100 38 Q160 41 150 118'
}
export function mock(d){
 const art=d.image?'<img alt="Design" src="'+esc(d.image)+'">':'<b>'+esc(d.title||'YOUR ART')+'</b>'
 return '<div class="mm-proof '+d.item+' '+d.color+'"><div><svg viewBox="0 0 200 200" aria-hidden="true"><path fill="currentColor" d="'+shapes[d.item]+'"/><path d="'+seams[d.item]+'" stroke="var(--stitch)" stroke-width="'+(d.item==='Tote'?6:2)+'" fill="none"/></svg><span>'+art+'</span></div></div>'
}
async function image(file){
 if(!file?.size||file.size>8000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPG or WebP under 8 MB.')
 const bmp=await createImageBitmap(file)
 try{
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  c.width=c.height=360
  ctx.fillStyle='white';ctx.fillRect(0,0,360,360)
  const scale=360/Math.max(bmp.width,bmp.height),w=bmp.width*scale,h=bmp.height*scale
  ctx.drawImage(bmp,(360-w)/2,(360-h)/2,w,h)
  for(const q of [.9,.7,.5,.3]){
   const data=c.toDataURL('image/jpeg',q)
   if(data.length<=60000)return data
  }
  throw Error('Choose a simpler image.')
 }finally{bmp.close()}
}
 function editor(node,d={},run){
  const button=(a,label)=>'<button type="button" data-do="'+a+'">'+label+'</button>'
  const status=msg=>node.querySelector('[role=status]').textContent=msg
  node.innerHTML='<form class="mm-editor"><div class="mm-preview"></div><div><small>Placement concept · Keep your print-ready original</small><label>Design title<input name="title" required minlength="2" maxlength="64" value="'+esc(d.title)+'"></label><label>Product<select name="item">'+pieces.map(x=>'<option>'+x+'</option>').join('')+'</select></label><label>Color<select name="color"><option>Cream</option><option>Ink</option></select></label><label>Artwork (optional)<input type="file" accept="image/png,image/jpeg,image/webp"></label>'+button('clear','Remove artwork')+(run?'<label>Story or design brief<textarea required minlength="4" maxlength="420" name="story">'+esc(d.story)+'</textarea></label><label>Artist credit<input maxlength="60" name="artist" value="'+esc(d.artist)+'"></label>':'')+'<div role="status"></div><button type="submit">'+(run?'Save private draft':'Reset preview')+'</button>'+(run?button('cancel','Cancel'):'')+'</div></form>'
  const f=node.querySelector('form'),file=f.querySelector('[type=file]'),save=f.querySelector('[type=submit]')
  if(!run)f.noValidate=true
  f.elements.title.placeholder="Your design name"
  f.scrollIntoView({block:'nearest'})
  let art=d.image||'',serial=0
  f.elements.item.value=d.item||'Tee';f.elements.color.value=d.color||'Cream'
  const colors=document.createElement('div')
  colors.className='two-swatches'
  for(const option of f.elements.color.options){
   const swatch=document.createElement('button')
   swatch.type='button'
   swatch.textContent=option.value
   swatch.onclick=()=>{f.elements.color.value=option.value;preview()}
   colors.append(swatch)
  }
  f.elements.color.parentElement.after(colors)
  const preview=()=>{
   for(const b of colors.children)b.setAttribute('aria-pressed',String(b.textContent===f.elements.color.value))
   f.firstElementChild.innerHTML=mock({...Object.fromEntries(new FormData(f)),image:art})
  }
  colors.setAttribute('role','group')
  colors.setAttribute('aria-label','Garment color')
  f.elements.color.parentElement.style.display='none'
  f.oninput=preview;preview()
  f.querySelector('[data-do=clear]').onclick=()=>{serial++;file.value='';art='';save.disabled=false;preview()}
  file.onchange=async()=>{
   if(!file.files.length)return
   const n=++serial;save.disabled=true
   try{const result=await image(file.files[0]);if(serial===n){art=result;preview();status('')}}
   catch(err){if(n===serial){file.value='';status(err.message)}}
   finally{if(n===serial)save.disabled=false}
  }
  f.onsubmit=ev=>{ev.preventDefault();ev.stopPropagation();if(!run){f.reset();serial++;art="";preview();status("");return}if(!save.disabled)run({action:'save',...Object.fromEntries(new FormData(f)),image:art,id:d.id,revision:d.revision})}
 }

export function demo(node){editor(node)}
export async function mount(node,send,name){
 const house=name==='The Stupid MFs'
 const link=house?'':'<a class="mm-link" href="/merch/">Shop The Stupid MFs · Collection 01</a>'
 let data,busy=false
 const button=(a,label)=>'<button type="button" data-do="'+a+'">'+label+'</button>'
 const status=msg=>{const out=node.querySelector('[role=status]');if(out)out.textContent=msg}
 const load=async()=>{data=await send();draw()}
 function card(d){
  const closed=d.ends&&d.ends<=Date.now(),draft=d.phase==='draft'
  let actions=draft?button('edit','Edit draft')+'<label>Voting deadline (optional)<input type="datetime-local" name="ends"></label><label><input type="checkbox" name="rights"> I have permission to share this artwork.</label>'+button('publish','Open voting'):
   '<strong>'+d.votes+' interested</strong> '+(closed?'Voting closed':button('vote',d.voted?'Remove my vote':'I’d wear this'))
  if(data.manage&&draft)actions+='<a class="mm-link" href="mailto:hello@maxifriends.com?subject=MAXI%20Merch%20design%20help&amp;body='+encodeURIComponent([name,d.title,d.item,d.artist,d.story].join('\n'))+'">Request design help by email</a>'
  if(data.manage)actions+=button('archive','Archive')
  return '<article class="mm-design" data-id="'+d.id+'">'+mock(d)+'<div><small>'+esc(d.item)+' / '+(draft?'Private draft':'Community concept')+'</small><h3>'+esc(d.title)+'</h3><p>'+esc(d.story)+'</p>'+(d.artist?'<p>Art by '+esc(d.artist)+'</p>':'')+(d.ends?'<p>Voting ends '+new Date(d.ends).toLocaleString()+'</p><time data-until="'+d.ends+'"></time>':'')+actions+'</div></article>'
 }
 function draw(){
  node.innerHTML=link+'<small>DESIGN BOARD</small><h3>'+(data.manage?'Community Studio · MAXI Merch':'Vote on the next drop')+'</h3><p>Votes show interest. No purchase or reservation.</p><div role="status"></div>'+
   (data.manage?'<p>'+data.drops.length+' / 12 concepts · '+data.drops.reduce((n,d)=>n+d.votes,0)+' votes</p>'+button('new','Create a design')+'<details><summary>Estimate a split</summary><label>Price ($)<input type="number" min="0" step=".01" value="35" name="price"></label><label>Total costs per piece ($)<input type="number" min="0" step=".01" value="15" name="cost"></label><output></output><p>Planning only. Include fees and shipping in costs. Actual transfers depend on delivery and eligibility.</p></details>':'')+
   (data.drops.map(card).join('')||'<p>No open designs yet.</p>')
  if(data.manage){
   const metrics=node.querySelector('[role=status]').nextElementSibling
   const drafts=data.drops.filter(d=>d.phase==='draft').length
   metrics.className='two-metrics'
   metrics.replaceChildren()
   for(const [label,count] of [['Designs',data.drops.length+' / 12'],['Drafts',drafts],['Votes',data.drops.reduce((n,d)=>n+Number(d.votes||0),0)]]){
    const stat=document.createElement('span'),value=document.createElement('strong')
    value.textContent=count
    stat.append(label,value)
    metrics.append(stat)
   }
  }
  if(data.manage&&data.commerce){const slot=document.createElement('div');node.querySelector('[role=status]').after(slot);import('/merch/commerce.js?v=two1').then(m=>m.controls(slot,data.hub)).catch(()=>{slot.textContent='Could not load shop controls.'})}
  for(const timer of node.querySelectorAll('[data-until]')){
   function tick(){
    if(!timer.isConnected)return
    const m=Math.ceil((Number(timer.dataset.until)-Date.now())/60000)
    timer.textContent=m>0?Math.floor(m/1440)+'d '+Math.floor(m%1440/60)+'h '+m%60+'m left · ':''
    if(m>0)setTimeout(tick,Math.min(60000,Number(timer.dataset.until)-Date.now()+10))
    else{
     const vote=timer.parentElement.querySelector('[data-do=vote]')
     if(vote)vote.replaceWith('Voting closed')
    }
   }
   tick()
  }
  const out=node.querySelector('output')
  if(out){
   const calc=()=>{
    const [price,cost]=[...node.querySelectorAll('input[type=number]')].map(x=>Math.round(x.valueAsNumber*100))
    const margin=price-cost,share=Math.round(margin*.8)
    out.textContent=price>=0&&cost>=0&&margin>=0?'Community 80% · $'+(share/100).toFixed(2)+' / MAXI 20% · $'+((margin-share)/100).toFixed(2):'Check your price and costs.'
   }
   out.parentElement.oninput=calc;calc()
  }
 }
 async function run(payload){
  if(busy)return
  busy=true
  try{
   if(payload)await send({...payload,hub:data.hub})
   try{await load()}catch{node.innerHTML=link+'<p>Couldn’t load designs. Refresh to check the latest state.</p>'+button('load','Refresh')}
  }catch(err){status(err.message)}
  finally{busy=false}
 }
 node.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  ev.stopPropagation()
  if(busy)return
  const a=b.dataset.do,row=b.closest('[data-id]'),d=data?.drops.find(x=>x.id===Number(row?.dataset.id))
  if(a==='load')return run()
  if(a==='new'||a==='edit')return editor(node,d,run)
  if(a==='cancel')return draw()
  if(!d)return
  if(a==='vote'&&!window.MF.token())return window.MF.login()
  if(a==='archive'&&!confirm('Archive this design and remove it from the collection?'))return
  const date=row.querySelector('[name=ends]')?.value
  run({action:a,id:d.id,revision:d.revision,value:!d.voted,rights:!!row.querySelector('[name=rights]')?.checked,ends:date?new Date(date).getTime():0})
 }
 node.innerHTML=link+'<p>Loading designs…</p>'
 await run()
}
