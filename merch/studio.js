const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pieces=['Tee','Hoodie','Tote','Cap']
function mock(d){
 const art=d.image?'<img alt="Design" src="'+esc(d.image)+'">':'<b>'+esc(d.title||'YOUR ART')+'</b>'
 return '<div class="mm-proof '+d.item+' '+d.color+'"><div>'+art+'</div></div>'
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
  node.innerHTML=link+'<h3>'+(data.manage?'Community Studio · MAXI Merch':'Vote on the next drop')+'</h3><p>Votes show interest. No purchase or reservation.</p><div role="status"></div>'+
   (data.manage?'<p>'+data.drops.length+' / 12 concepts · '+data.drops.reduce((n,d)=>n+d.votes,0)+' votes</p>'+button('new','Create a design')+'<details><summary>Estimate a split</summary><label>Price ($)<input type="number" min="0" step=".01" value="35" name="price"></label><label>Total costs per piece ($)<input type="number" min="0" step=".01" value="15" name="cost"></label><output></output><p>Planning only. Include fees and shipping in costs. Actual transfers depend on delivery and eligibility.</p></details>':'')+
   (data.drops.map(card).join('')||'<p>No designs open yet.</p>')
  if(data.manage&&data.commerce){const slot=document.createElement('div');node.querySelector('[role=status]').after(slot);import('/merch/commerce.js?v=1').then(m=>m.controls(slot,data.hub)).catch(()=>{slot.textContent='Could not load shop controls.'})}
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
 function edit(d={}){
  node.innerHTML='<form class="mm-editor"><div class="mm-preview"></div><small>Placement concept · Keep your print-ready original</small><label>Design title<input name="title" required minlength="2" maxlength="64" value="'+esc(d.title)+'"></label><label>Product<select name="item">'+pieces.map(x=>'<option>'+x+'</option>').join('')+'</select></label><label>Color<select name="color"><option>Cream</option><option>Ink</option></select></label><label>Artwork (optional)<input type="file" accept="image/png,image/jpeg,image/webp"></label>'+button('clear','Remove artwork')+'<label>Story or design brief<textarea required minlength="4" maxlength="420" name="story">'+esc(d.story)+'</textarea></label><label>Artist credit<input maxlength="60" name="artist" value="'+esc(d.artist)+'"></label><div role="status"></div><button type="submit">Save private draft</button>'+button('cancel','Cancel')+'</form>'
  const f=node.querySelector('form'),file=f.querySelector('[type=file]'),save=f.querySelector('[type=submit]')
  let art=d.image||'',serial=0
  f.elements.item.value=d.item||'Tee';f.elements.color.value=d.color||'Cream'
  const preview=()=>{f.firstElementChild.innerHTML=mock({...Object.fromEntries(new FormData(f)),image:art})}
  f.oninput=preview;preview()
  f.querySelector('[data-do=clear]').onclick=()=>{serial++;file.value='';art='';save.disabled=false;preview()}
  file.onchange=async()=>{
   if(!file.files.length)return
   const n=++serial;save.disabled=true
   try{const result=await image(file.files[0]);if(serial===n){art=result;preview();status('')}}
   catch(err){if(n===serial){file.value='';status(err.message)}}
   finally{if(n===serial)save.disabled=false}
  }
  f.onsubmit=ev=>{ev.preventDefault();ev.stopPropagation();if(!save.disabled)run({action:'save',...Object.fromEntries(new FormData(f)),image:art,id:d.id,revision:d.revision})}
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
  if(a==='new'||a==='edit')return edit(d)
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
