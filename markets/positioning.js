const usd=new Intl.NumberFormat('en-US',{notation:'compact',style:'currency',currency:'USD',maximumFractionDigits:1})
const quote=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6})
const size=x=>x?x.long+x.short:0
const pct=x=>size(x)?x.long/size(x)*100:null
const pts=n=>n==null?'—':Number(n.toFixed(1))+' pp'
const money=n=>usd.format(n)
const tone=n=>n===null||n===50?'':n>50?'positive':'negative'
const valid=name=>typeof name==='string'&&/^\w{1,24}$/.test(name)
function positions(group){
 return new Map((group?.items||[]).filter(i=>valid(i.coin)&&Number.isFinite(i.long)&&Number.isFinite(i.short)&&i.long>=0&&i.short>=0&&size(i)>0).map(i=>[i.coin,i]))
}
function total(map){
 const sum={long:0,short:0}
 for(const x of map.values()){sum.long+=x.long;sum.short+=x.short}
 return sum
}
export function compareGroups(data){
 const a=positions(data),b=positions(data.laggards)
 function pair(coin,left,right){
  const x=pct(left),y=pct(right)
  return {coin,left,right,x,y,volume:size(left)+size(right),gap:x===null||y===null?null:Math.abs(x-y),opposite:x!==null&&y!==null&&(x-50)*(y-50)<0}
 }
 return [pair('',total(a),total(b)),...[...new Set([...a.keys(),...b.keys()])].sort().map(c=>pair(c,a.get(c),b.get(c)))]
}
function card(title,group,value){
 const n=pct(value),dominant=n===null?'':n===50?'EVEN':n>50?'LONG':'SHORT'
 const count=group?group.accounts+' wallet'+(group.accounts===1?'':'s'):'Unavailable'
 return '<article><header><h3>'+title+'</h3><small>'+count+'</small></header>'+
  (n===null?'<p>'+(group?'No open position':'Too few responses')+'</p>':
   '<div class="bias '+tone(n)+'">'+Number(Math.max(n,100-n).toFixed(1))+'% <span>'+dominant+'</span></div>'+
   '<div class="split"><i style="width:'+n+'%"></i></div><footer><span>Long <b>'+money(value.long)+'</b></span><span>Short <b>'+money(value.short)+'</b></span></footer>')+'</article>'
}
function mini(n){
 if(n===null)return '<span>—</span>'
 return '<span class="'+tone(n)+'">'+Number(n.toFixed(1))+'%<i class="split"><i style="width:'+n+'%"></i></i></span>'
}
export function positioning(body){
 let snapshot,pairs,rows=[],coin='',mode='gap',limit=5,pending=false,failed=false,attempt=0,delayed=false
 const panel=()=>body.querySelector('#positions')
 const get=name=>rows.find(r=>r.name===name)
 const stamp=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
 function draw(){
  const el=panel()
  if(!el||body.closest('[hidden]'))return
  const focus=el.contains(document.activeElement)?document.activeElement.id:''
  const open=el.querySelector('details')?.open
  const stale=failed||snapshot?.stale||Date.now()-snapshot?.at>600000
  const status=snapshot?(stale?'Delayed · ':'')+stamp(snapshot.at):failed?'Snapshot unavailable':'Reading positions…'
  const title='<div class="pulse-caption"><b>HYPERLIQUID · PERPS</b><button id="read-again" aria-label="Refresh trader positions" '+(pending?'disabled':'')+'>'+status+' · Refresh</button></div>'
  if(!snapshot){
   el.innerHTML=title+'<h2>Trader positioning</h2>'+(pending?'<div class="pulse-loading">Comparing public wallets…</div>':'<p>Wallet data is unavailable. <button data-tool="spot">View spot prices</button></p>')
   return
  }
  const current=pairs.find(p=>p.coin===coin)||pairs[0]
  coin=current.coin
  const r=get(coin)
  const gap=current.gap
  const headline=gap==null?'No comparison available':gap<0.05?'Equal long share':'Long share gap · '+pts(gap)
  const list=pairs.slice(1).filter(p=>mode!=='opposite'||p.opposite).sort((a,b)=>(mode==='size'?0:(b.gap??-1)-(a.gap??-1))||b.volume-a.volume)
  const mark=r?(delayed?'Delayed · ':'')+r.name+' '+quote.format(r.price)+(r.change==null?'':' · '+(r.change>0?'+':'')+r.change.toFixed(2)+'% 24h'):''
  el.innerHTML=title+'<div class="pulse-head"><h2>Trader positioning</h2><select aria-label="Positioning by contract" id="pulse-contract">'+pairs.map(p=>'<option value="'+p.coin+'" '+(p.coin===coin?'selected':'')+'>'+(p.coin||'All markets')+'</option>').join('')+'</select></div>'+
   '<div class="pulse-pair">'+card('Monthly winners',snapshot,current.left)+card('Monthly losers',snapshot.laggards,current.right)+'</div>'+
   '<div class="pulse-verdict"><strong>'+(current.opposite?'Opposite sides · ':'')+headline+'</strong><span>'+money(current.volume)+' in open positions</span></div>'+
   (r?'<div class="pulse-links"><b>'+mark+'</b><button data-tool="radar" data-coin="'+coin+'">Radar</button><button data-tool="compare" data-coin="'+coin+'">Compare</button><button data-tool="alerts" data-coin="'+coin+'">Set alert</button></div>':'')+
   '<details '+(open?'open':'')+'><summary>How we compare these wallets</summary><p>From the first '+(snapshot.sample===500?500:100)+' accounts on Hyperliquid’s public leaderboard, we take up to '+(snapshot.limit===15?15:5)+' with the highest positive monthly dollar P&amp;L and positive lifetime P&amp;L, and up to '+(snapshot.limit===15?15:5)+' with the largest monthly losses. We need at least three responses per group. Wallet counts cover the whole sample. Percentages measure open position value in USD. The gap is the difference in long share, in percentage points. A gap of 10 pp means a difference of 10 percentage points. A dash means no data or no exposure. This small sample can change every five minutes and doesn’t represent the whole market.</p></details>'+
   '<div class="pulse-head"><h3>Long share by market</h3><select id="pulse-sort" aria-label="Rank markets">'+[['gap','Biggest gap'],['opposite','Opposite sides'],['size','Most exposure']].map(([k,v])=>'<option value="'+k+'" '+(mode===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
   '<div class="pulse-row labels"><span>Market</span><span>Winners</span><span>Losers</span><span>Gap</span><span>Exposure</span></div>'+
   list.slice(0,limit).map(p=>'<button class="pulse-row" data-pair="'+p.coin+'" aria-pressed="'+(coin===p.coin)+'"><b>'+p.coin+'</b>'+mini(p.x)+mini(p.y)+'<strong>'+pts(p.gap)+'</strong><span>'+money(p.volume)+'</span></button>').join('')+
   (!list.length?'<p>'+(mode==='opposite'?'No markets have opposing majorities.':'No positions reported.')+'</p>':'')+
   (list.length>limit?'<button id="pulse-more">More markets</button>':'')
  if(focus)el.querySelector('#'+focus)?.focus({preventScroll:true})
 }
 async function load(){
  if(pending||!panel()||document.hidden)return
  pending=true;attempt=Date.now();draw()
  try{
   const data=await window.MF.api('/market/radar')
   if(!Number.isFinite(data.at)||!Array.isArray(data.items)||!Number.isInteger(data.accounts))throw Error()
   pairs=compareGroups(data);snapshot=data;failed=false
  }catch{failed=true}
  finally{pending=false;draw()}
 }
 function show(prices,old){
  rows=prices;delayed=old
  if(!panel()){
   body.innerHTML='<section id="positions" aria-label="Trader positioning"></section>'
   const el=panel()
   el.onchange=ev=>{
    if(ev.target.id==='pulse-contract')coin=ev.target.value
    if(ev.target.id==='pulse-sort'){mode=ev.target.value;limit=5}
    draw()
   }
   el.onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(b.id==='read-again')load()
    if(b.id==='pulse-more'){limit+=10;draw()}
    if(b.dataset.pair){
     coin=b.dataset.pair;draw()
     el.querySelector('select').focus({preventScroll:true});el.scrollIntoView({block:'start'})
    }
   }
  }
  draw()
  if(Date.now()-attempt>(failed?55000:290000))load()
 }
 return {show}
}
