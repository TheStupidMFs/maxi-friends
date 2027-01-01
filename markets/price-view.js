import {shareButton} from './share-token.js?v=card2'
// The directory and the chart are spot data. Never substitute a futures mark
// when a quote or history series is missing.
const coins=[
 {id:'solana',symbol:'SOL',name:'Solana'},
 {id:'bitcoin',symbol:'BTC',name:'Bitcoin'},
 {id:'ethereum',symbol:'ETH',name:'Ethereum'}
]
const ranges={'1d':'1D','7d':'1W','30d':'1M','1y':'1Y'}
const amount=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const stamp=(t,range)=>new Date(t).toLocaleString([],range==='1d'?
 {hour:'numeric',minute:'2-digit'}:{month:'short',day:'numeric',...(range==='1y'?{year:'2-digit'}:{})})
const tone=v=>v>0?'mx-rise-text':v<0?'mx-fall-text':''
const expand='<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"><path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/></svg>'

// These local marks are used only for the three fixed directory IDs above.
const mark=coin=>'<svg aria-hidden="true" class="mx-mark" viewBox="0 0 40 40">'+({
 SOL:'<circle cx="20" cy="20" r="20" fill="#11131b"/><path fill="#37f0b3" d="M12 11h20l-4 5H8z"/><path fill="#6aaae7" d="M8 18h20l4 5H12z"/><path fill="#ab69ff" d="M12 25h20l-4 5H8z"/>',
 BTC:'<circle cx="20" cy="20" r="20" fill="#f8951b"/><g fill="white" transform="rotate(14 20 20)"><path d="M16 7h2v5h-2zm5 0h2v5h-2zm-5 21h2v5h-2zm5 0h2v5h-2z"/><path fill-rule="evenodd" d="M11 11h10q7 0 7 5 0 3-3 4 4 1 4 4 0 5-8 5H11v-3h3V14h-3zm7 3v5h2q4 0 4-2.5T20 14zm0 7.5V26h3q4 0 4-2.25T21 21.5z"/></g>',
 ETH:'<circle cx="20" cy="20" r="20" fill="#617de9"/><path fill="white" d="M20 5 11 20l9 5zm0 22-9-5 9 13z"/><path fill="#c9d5ff" d="M20 5l9 15-9 5zm0 22 9-5-9 13z"/>'
})[coin.symbol]+'</svg>'

export function priceGeometry(points){
 if(!Array.isArray(points)||points.length<2||points.length>5000||
    points.some((p,i)=>!Number.isFinite(p?.price)||p.price<=0||!Number.isSafeInteger(p.timestamp)||
      p.timestamp<=0||i&&p.timestamp<=points[i-1].timestamp))return null
 const prices=points.map(p=>p.price),min=Math.min(...prices),max=Math.max(...prices)
 const pad=Math.max((max-min)*.085,max*.000025,.01)
 const top=max+pad,bottom=min-pad,start=points[0].timestamp,end=points.at(-1).timestamp
 const x=p=>100*(p.timestamp-start)/(end-start),y=p=>100*(top-p.price)/(top-bottom)
 const line=points.map(p=>x(p).toFixed(3)+','+y(p).toFixed(3)).join(' ')
 return {points,x,y,line,top,bottom,start,end}
}

function draw(node,plot,range){
 const {points,x,y,top,bottom,start,end,line}=plot
 const last=points.at(-1)
 const labels=Array.from({length:5},(_,i)=>`<span style="top:${25*i}%" data-label="${amount.format(top-(top-bottom)*i/4)}"></span>`)
 const dates=Array.from({length:5},(_,i)=>`<span>${stamp(start+(end-start)*i/4,range)}</span>`)
 node.innerHTML=`<div class="mx-plot">
   <div class="mx-grid">${labels.join('')}</div>
   <svg class="mx-trace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="mx-area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>
    <polygon points="0,100 ${line} 100,100" fill="url(#mx-area)"/>
    <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
   </svg>
   <i class="mx-point" style="top:${y(last)}%"></i>
   <span class="mx-cursor" hidden><i class="mx-point"></i></span>
   <output hidden aria-live="off"></output>
   <input type="range" min="0" max="${points.length-1}" value="${points.length-1}" aria-label="Inspect USD spot price history">
   <div class="mx-dates">${dates.join('')}</div>
  </div>`
 const track=node.firstChild,input=track.querySelector('input'),cursor=track.querySelector('.mx-cursor'),label=track.querySelector('output')
 const title=p=>amount.format(p.price)+' · '+new Date(p.timestamp).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 input.setAttribute('aria-valuetext',title(last))
 function inspect(i){
  const p=points[i],left=x(p)
  input.value=i
  cursor.hidden=label.hidden=false
  label.textContent=title(p)
  input.setAttribute('aria-valuetext',label.textContent)
  cursor.style.left=left+'%'
  cursor.firstChild.style.top=y(p)+'%'
  label.style.left=`clamp(0px, calc(${left}% - ${label.offsetWidth/2}px), 100% - ${label.offsetWidth}px)`
  label.style.top=y(p)<32?'68%':'3%'
 }
 input.onfocus=input.oninput=()=>inspect(+input.value)
 input.onpointermove=input.onpointerdown=ev=>{
  const rect=track.getBoundingClientRect()
  const t=start+(ev.clientX-rect.left)/rect.width*(end-start)
  let i=points.findIndex(p=>p.timestamp>=t)
  if(i<0)i=points.length-1
  if(i>0&&t-points[i-1].timestamp<points[i].timestamp-t)i--
  inspect(i)
 }
 input.onpointerleave=input.onblur=()=>{cursor.hidden=label.hidden=true}
 input.onkeydown=ev=>{if(ev.key==='Escape')cursor.hidden=label.hidden=true}
}

export function priceView({state,priceHistory,percent,money,swapButton,assetHref}){
 const cache=new Map(),pending=new Map()
 let active,range='1d',current=null,host
 const get=selector=>host.querySelector(selector)
 const quote=coin=>state.assets.find(a=>a.id===coin.id&&a.symbol===coin.symbol&&!a.chainId)
 function directory(){
  for(const coin of coins){
   const row=get('[data-major="'+coin.symbol+'"]')
   row.setAttribute('aria-pressed',String(coin===active))
   const a=quote(coin)
   row.querySelector('strong').textContent=a?amount.format(a.priceUsd):'—'
   const change=row.querySelector('em')
   change.className=tone(a?.change24h)
   change.textContent=percent(a?.change24h)
  }
  get('.mx-directory small').textContent=(state.assetsStale?'Delayed · ':'')+'24h'
  const a=quote(active)
  get('.mx-value').textContent=a?amount.format(a.priceUsd):current?amount.format(current.plot.points.at(-1).price):'—'
  const change=get('.mx-change')
  const spotDay=range==='1d'&&Number.isFinite(a?.change24h)
  const move=spotDay?a.change24h:current?.data.stats?.changePercent
  change.textContent=Number.isFinite(move)?percent(move)+' '+(spotDay?'24h':current.data.partial?'sample':ranges[range]):''
  change.className='mx-change '+tone(move)
  get('.mx-volume').textContent=money(a?.volume24hUsd,true)
  get('.mx-spot-note').textContent=a?((state.assetsStale?'Delayed · ':'Spot · ')+(state.assetsSource||'USD')+(Number.isFinite(Date.parse(state.assetsUpdatedAt))?' · '+stamp(Date.parse(state.assetsUpdatedAt),'1d'):'')):'Latest spot quote unavailable'
 }
 function showSeries(series){
  const {data,plot}=series
  if(current===series)return
  current=series
  for(const [name,value] of [['high',data.stats?.highUsd],['low',data.stats?.lowUsd]]){
   const field=get('.mx-'+name)
   field.textContent=Number.isFinite(value)?amount.format(value):'—'
   field.previousElementSibling.textContent=(data.hasCandles?'':'Sample ')+(name==='high'?'High':'Low')
  }
  get('.mx-chart-credit').textContent=[data.stale?'Delayed':null,data.partial?'Partial history':null,'Chart · '+stamp(plot.end,range),data.source!==state.assetsSource?data.source:''].filter(Boolean).join(' · ')
  draw(get('.mx-graph'),plot,range)
  directory()
 }
 function series(coin,period,retry=false){
  const id=coin.id+':'+period
  const saved=cache.get(id)
  if(!retry&&saved&&Date.now()-saved.at<300000)return Promise.resolve(saved)
  if(!pending.has(id)){
   const request=priceHistory(coin,period).then(data=>{
    const plot=priceGeometry(data.points)
    if(!plot)throw Error('Invalid history')
    const result={data,plot,at:Date.now()}
    cache.set(id,result)
    return result
   }).catch(error=>{
    if(saved)return {...saved,data:{...saved.data,stale:true}}
    throw error
   }).finally(()=>pending.delete(id))
   pending.set(id,request)
  }
  return pending.get(id)
 }
 function load(retry=false){
  const box=host,coin=active,period=range
  const valid=()=>box===host&&box.isConnected&&coin===active&&period===range
  if(!current){
   directory()
   get('.mx-graph').innerHTML='<span class="mx-loading" role="status">Loading '+coin.symbol+' chart…</span>'
   get('.mx-chart-credit').textContent=''
   get('.mx-high').textContent=get('.mx-low').textContent='—'
  }
  series(coin,period,retry).then(result=>{
   if(valid())showSeries(result)
  }).catch(()=>{
   if(!valid())return
   get('.mx-graph').innerHTML='<span role="status">Chart unavailable</span><button data-retry-spot>Retry chart</button>'
  })
 }
 function select(next){
  active=next
  current=null
  get('.mx-identity').innerHTML=mark(active)+`<h2>${active.name}</h2><span>${active.symbol} / USD</span>${shareButton(active)}`
  get('.mx-full').href=assetHref(active)
  get('.mx-full').setAttribute('aria-label','Open full '+active.name+' spot chart')
  get('.mx-swap').innerHTML=swapButton(active)
  load()
 }
 function mount(){
  get('.mx-chart').innerHTML=`<div class="mx-chart-head">
    <div class="mx-identity"></div>
    <div class="mx-chart-actions"><span class="mx-swap"></span><a class="mx-full" href="#">${expand}<span>Full chart</span></a></div>
   </div>
   <div class="mx-price"><strong class="mx-value"></strong><span class="mx-change"></span></div>
   <div class="mx-chart-tools"><span class="mx-spot-note"></span><div role="group" aria-label="Chart range">${Object.entries(ranges).map(([key,label])=>`<button data-span="${key}" aria-pressed="${range===key}">${label}</button>`).join('')}</div></div>
   <div class="mx-graph"></div>
   <div class="mx-bottom"><div><span>High</span><b class="mx-high"></b></div><div><span>Low</span><b class="mx-low"></b></div><div><span>24h volume</span><b class="mx-volume"></b></div><small class="mx-chart-credit"></small></div>`
  get('.mx-directory').innerHTML=`<div class="mx-between"><h3>Major coins</h3><small>24h</small></div><div class="mx-coins">${coins.map(c=>`<button data-major="${c.symbol}">${mark(c)}<span>${c.symbol}<small>${c.name}</small></span><i></i><span><strong></strong><em></em></span></button>`).join('')}</div>`
  get('.mx-chart').onclick=ev=>{
   const b=ev.target.closest('button')
   if(!b)return
   if(b.hasAttribute('data-retry-spot'))load(true)
   if(b.dataset.span&&range!==b.dataset.span){
    range=b.dataset.span
    for(const btn of get('.mx-chart').querySelectorAll('[data-span]'))btn.setAttribute('aria-pressed',String(btn===b))
    current=null
    load()
   }
  }
 }
 function refresh(panel,symbol){
  if(!panel)return
  if(host!==panel){
   host=panel
   active=null
   mount()
  }
  const next=coins.find(c=>c.symbol===symbol)
  if(active!==next)select(next)
  else{directory();load()}
  // Reuse the same 24-hour samples when switching coins or returning to 1D.
  for(const coin of coins){
   const slot=get('[data-major="'+coin.symbol+'"] i')
   if(!slot.offsetWidth)continue
   series(coin,'1d').then(({plot,data})=>{
    if(!slot.isConnected||slot.series===plot&&!data.stale)return
    slot.series=plot
    const move=plot.points.at(-1).price-plot.points[0].price
    slot.className=tone(move)
    slot.innerHTML=data.stale||data.partial?'':`<svg viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="none"><polyline points="${plot.line}" fill="none" stroke="currentColor" stroke-width="1.7" vector-effect="non-scaling-stroke"/></svg>`
   }).catch(()=>{slot.textContent=''})
  }
 }
 return {refresh,update(){if(host?.isConnected)directory()}}
}
