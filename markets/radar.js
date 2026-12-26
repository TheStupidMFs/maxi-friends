const {api,esc}=window.MF
const percent=v=>Math.round(100*v)+'%'
const usd=n=>new Intl.NumberFormat('en-US',{notation:'compact',style:'currency',currency:'USD',maximumFractionDigits:1}).format(n)
const valid=s=>/^0x[0-9a-f]{40}$/i.test(s)
const savedKey='mf.walletRadar.1'
function saved(){
 try{return JSON.parse(localStorage.getItem(savedKey)).filter(valid).slice(0,8)}catch{return []}
}
function wallet(el,info){
 let address='',request=0
 el.innerHTML='<h3>Watch a public wallet</h3><small>Hyperliquid perps only. Lookups go directly to Hyperliquid. Save up to eight addresses in this browser. Never enter private keys.</small><form><input placeholder="Public 0x address" aria-label="Public Hyperliquid address" maxlength="42" autocomplete="off" required pattern="0x[a-fA-F0-9]{40}"><button>Look up</button></form><div class="saved-wallets"></div><div class="holdings" role="status"></div>'
 const list=el.querySelector('.saved-wallets'),view=el.querySelector('.holdings'),input=el.querySelector('input')
 function draw(){
  list.innerHTML=saved().map(a=>'<div><button data-address="'+a+'">'+a.slice(0,6)+'…'+a.slice(-4)+'</button><button aria-label="Forget '+a+'" data-forget="'+a+'">×</button></div>').join('')
 }
 draw()
 function save(a){
  try{localStorage.setItem(savedKey,JSON.stringify(a));draw()}catch{view.textContent='Unable to save on this device.'}
 }
 async function inspect(user){
  if(!valid(user))return
  address=user.toLowerCase();input.value=address
  const id=++request
  view.textContent='Checking open contracts…'
  try{
   const d=await info('clearinghouseState',{user:address})
   if(id!==request)return
   if(!Array.isArray(d.assetPositions)||!(Math.abs(Date.now()-d.time)<600000))throw Error()
   const rows=d.assetPositions.map(p=>p.position).filter(p=>+p.positionValue>0&&Math.abs(+p.szi)>0).sort((a,b)=>b.positionValue-a.positionValue)
   view.innerHTML='<small>'+address.slice(0,8)+'…'+address.slice(-6)+' · '+new Date(d.time).toLocaleTimeString()+'</small>'+(!saved().includes(address)?'<button data-save-wallet>Save on device</button>':'')+(rows.map(p=>'<div><b>'+esc(p.coin)+'</b> '+(+p.szi>0?'Long':'Short')+' · '+usd(+p.positionValue)+'<small>Estimated liquidation · '+(+p.liquidationPx>0?'$'+Number(p.liquidationPx):'Unavailable')+'</small></div>').join('')||'<p>No open positions reported on the main perpetual exchange.</p>')
  }catch{if(id===request)view.textContent='No current snapshot. Try again.'}
 }
 el.querySelector('form').onsubmit=ev=>{ev.preventDefault();inspect(input.value.trim())}
 el.onclick=ev=>{
  const btn=ev.target.closest('button')
  if(!btn)return
  if(btn.dataset.address)inspect(btn.dataset.address)
  if(btn.dataset.forget){
   save(saved().filter(a=>a!==btn.dataset.forget))
   if(address===btn.dataset.forget){++request;view.textContent='';input.value=''}
  }
  if(btn.hasAttribute('data-save-wallet')){
   const a=saved()
   if(a.length>=8)return view.textContent='Remove one saved wallet first.'
   btn.remove();save([...new Set([...a,address])])
  }
 }
}
export function heat(levels,mark){
 const bins=[0,0,0,0,0,0]
 for(const l of levels){
  const v=l.price/mark
  bins[v<.8?0:v<.95?1:v<1?2:v<=1.05?3:v<=1.2?4:5]+=l.value
 }
 return bins
}
function map(levels,mark){
 if(!Array.isArray(levels)||!levels.length)return '<p>No liquidation prices reported for this sample.</p>'
 const bins=heat(levels,mark)
 return '<div class="levels-map">'+['−20% or lower','−20 to −5%','−5 to 0%','0 to +5%','+5 to +20%','+20% or higher'].map((label,i)=>'<div style="--size:'+percent(bins[i]/Math.max(...bins,1))+'"><span>'+label+'</span><b>'+usd(bins[i])+'</b></div>').join('')+'</div><small>Open position value grouped by estimated liquidation distance from the mark. Estimates can move. These are not executed liquidations.</small>'
}
function moves(rows){
 const active=rows.filter(r=>r.volume>=1000000&&r.change!==null).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
 const large=active.slice(0,Math.floor(active.length/10)).slice(0,4)
 return large.length?'<h3>Unusual moves</h3><small>Top tenth by absolute 24h move among contracts trading $1M+ today. Up to four shown.</small><div class="surges">'+large.map(r=>'<button data-tool="compare" data-coin="'+r.name+'">'+r.name+' <b class="'+(r.change>0?'gain':'loss')+'">'+(r.change>0?'+':'')+r.change.toFixed(1)+'%</b></button>').join('')+'</div>':''
}
export function radar(el,rows,coin,info){
 el.innerHTML='<h2>Market radar</h2><div class="radar-grid"><div><label>Contract<select id="radar-coin">'+rows.map(r=>'<option '+(r.name===coin?'selected':'')+'>'+r.name+'</option>').join('')+'</select></label><div class="signal"></div></div><div><div class="moves"></div><section class="wallet-reader"></section></div></div>'
 const box=el.querySelector('.signal'),select=el.querySelector('select')
 wallet(el.querySelector('.wallet-reader'),info)
 let snapshot,opinion,loading=true,failed=false,pending=false,last=0
 function render(){
  const r=rows.find(x=>x.name===select.value)
  if(!r){box.textContent='Market unavailable.';return}
  const x=snapshot?.items.find(m=>m.coin===r.name),v=opinion?.items.find(m=>m.asset===r.name)
  const ratio=x?x.long/(x.long+x.short):0
  box.innerHTML='<h3>Floor outlook · 24h</h3>'+(v?'<div class="moodline"><b>'+percent(v.rising/v.total)+' bullish</b><b>'+percent(v.flat/v.total)+' neutral</b><b>'+percent(v.falling/v.total)+' bearish</b></div><small>'+v.total+' members · most recent vote per account in 24h</small>':'<small>'+(loading?'Checking polls…':opinion?'Waiting for 3 distinct member votes on this ticker.':'Poll data unavailable.')+'</small>')+
   '<h3>Trader positions</h3>'+(snapshot?'<small>'+(snapshot.stale||failed?'Delayed · ':'')+snapshot.accounts+' accounts checked · '+new Date(snapshot.at).toLocaleString()+'</small>':loading?'<p>Checking public positions…</p>':'<p>Sample unavailable. Retry with the refresh button.</p>')+
   (x?'<div class="composition"><b>'+percent(ratio)+' long</b><b>'+percent(1-ratio)+' short</b></div><div class="position-bar" style="--ratio:'+percent(ratio)+'"></div><small>'+usd(x.long)+' long · '+usd(x.short)+' short by open position value</small><h3>Liquidation map · '+r.name+'</h3><small>Mark $'+r.price+'</small>'+map(x.levels,r.price):snapshot?'<p>No '+r.name+' positions in the sample.</p>':'')+
   (snapshot?'<details><summary>How the sample works</summary><p>From the first '+(snapshot.sample===500?500:100)+' public Hyperliquid leaderboard entries, take up to '+(snapshot.limit===15?15:5)+' with positive monthly and lifetime P&amp;L, ranked by monthly dollar P&amp;L. '+snapshot.accounts+' of '+snapshot.selected+' returned current data at capture. This small sample can change and does not represent all traders. Floor votes count people. Positions measure dollars.</p></details><div class="exposures">'+snapshot.items.filter(z=>rows.some(y=>y.name===z.coin)).slice(0,6).map(z=>'<button data-market="'+esc(z.coin)+'">'+esc(z.coin)+'</button>').join('')+'</div>':'')
 }
 function choose(){
  const url=new URL(location.href)
  url.searchParams.set('coin',select.value);history.replaceState(null,'',url)
  render()
 }
 select.onchange=choose
 box.onclick=ev=>{if(ev.target.dataset.market){select.value=ev.target.dataset.market;choose()}}
 async function update(values,force=false){
  rows=values
  el.querySelector('.moves').innerHTML=moves(rows)
  render()
  if(pending||(!force&&Date.now()-last<180000))return
  pending=true
  const [a,b]=await Promise.allSettled([api('/market/radar'),api('/gather/outlook')])
  pending=false;loading=false;last=Date.now()
  failed=!Array.isArray(a.value?.items)||!Number.isInteger(a.value.accounts)||!Number.isFinite(new Date(a.value.at).getTime())
  if(!failed)snapshot=a.value
  opinion=Array.isArray(b.value?.items)?b.value:null
  render()
 }
 update(rows)
 return update
}
