import {origin,address,solPools,liveLine,readDay,bars} from './tks-data.js?v=1'
import {plot} from './price-plot.js?v=desk5'

const short=s=>s.slice(0,5)+'…'+s.slice(-5)
const stamp=t=>new Date(t).toISOString().slice(0,10)
const money=x=>Number(x.toPrecision(5)).toLocaleString('en-US',{maximumFractionDigits:15})
const day=86400000
const floor=t=>Math.floor(t/day)*day
const now=()=>floor(Date.now())
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC',hour12:false})
const icon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4v5m0 7v5M12 2v3m0 8v6m7-12v5m0 6v4"/><path d="M3 9h4v7H3zM10 5h4v8h-4zM17 12h4v6h-4z"/></svg>'

// EventSource can permanently close on a non-200 response. Reopen with backoff,
// acquiring a fresh snapshot and repairing the selected day after reconnect.
function listen(path,receive,offline){
  let source,retry,delay=2000,timeout
  function stop(){
    clearTimeout(retry)
    clearTimeout(timeout)
    source?.close()
  }
  function fail(){
    stop()
    offline()
    retry=setTimeout(start,delay)
    delay=Math.min(60000,delay*2)
  }
  function arm(){
    clearTimeout(timeout)
    timeout=setTimeout(fail,55000)
  }
  function start(){
    stop()
    let initial=true
    source=new EventSource(origin+path)
    arm()
    source.onerror=fail
    source.onmessage=e=>{
      try{
        receive(JSON.parse(e.data),initial)
        initial=false
        delay=2000
        arm()
      }catch{fail()}
    }
  }
  start()
  const resume=e=>{if(e.persisted)start()}
  window.addEventListener('pageshow',resume)
  window.addEventListener('pagehide',stop)
  return ()=>{
    stop()
    window.removeEventListener('pageshow',resume)
    window.removeEventListener('pagehide',stop)
  }
}

export function directory(panel){
  if(!panel.isConnected)return
  panel.innerHTML=`<div class="tk-row"><div><small>SOLANA</small><h2>TKS markets</h2></div>
    <input type="search" placeholder="Ticker or mint address" aria-label="Filter TKS markets"></div>
    <p>Explore swaps, wallets and pool fees. Coverage varies by token.</p>
    <div class="tk-list"></div><p role="status">Checking coverage…</p>`
  const input=panel.querySelector('input'),list=panel.querySelector('.tk-list'),status=panel.querySelector('[role=status]')
  const tokens=new Map()
  let connected=false
  function show(){
    const q=input.value.trim().replace(/^\$/,'').toLowerCase()
    list.replaceChildren()
    for(const [mint,name] of tokens){
      if(!(name+' '+mint).toLowerCase().includes(q))continue
      const a=document.createElement('a')
      a.href='/markets/?dex=solana%3A'+mint+'&view=tks'
      a.innerHTML=window.MF.coinImage({chainId:'solana',tokenAddress:mint,symbol:name})+'<span><strong></strong><small></small></span><b>View chart</b>'
      a.querySelector('strong').textContent=name?'$'+name:'Solana token'
      a.querySelector('small').textContent=short(mint)
      a.title=mint
      list.append(a)
    }
    status.textContent=!connected?'TKS is reconnecting. Spot markets are still available.':
      !list.childElementCount?'No matching markets.':'Powered by TKS · '+list.childElementCount+' of '+tokens.size+' markets'
  }
  input.oninput=show
  const stop=listen('',(data,initial)=>{
    if(!data.whitelist)return
    if(initial)tokens.clear()
    for(const [mint,symbol] of Object.entries(data.whitelist)){
      if(address(mint))tokens.set(mint,typeof symbol==='string'?symbol.slice(0,28):'')
    }
    connected=true
    show()
  },()=>{connected=false;show()})
  const observer=new MutationObserver(()=>{if(!panel.isConnected){stop();observer.disconnect()}})
  observer.observe(panel.parentNode,{childList:true})
}

export function connect(node,mint){
  if(!address(mint))return
  let requested=new URLSearchParams(location.search).get('view')
  let active=false,listed=false,panel,nav,button,open,disconnect,available=false,symbol=''
  const activate=(yes,remember=false)=>{
    if(node.updateTape){
      node.querySelector('[data-view=overview]').setAttribute('aria-pressed',String(!yes&&!node.classList.contains('advanced')))
      active=yes
      panel.hidden=!yes
      button.setAttribute('aria-pressed',String(yes))
      if(yes)open()
      else node.updateTape(null)
      if(remember){
        const url=new URL(location.href)
        url.searchParams.set('view',yes?'tks':'overview')
        history.replaceState(null,'',url)
      }
      return
    }
    active=yes
    node.classList.toggle('tk-active',yes)
    panel.hidden=!yes

    button.setAttribute('aria-pressed',String(yes))
    if(yes){
      nav.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed','false'))
      open()
    }else if(node.classList.contains('cp')){
      nav.querySelector('[data-view="'+(node.classList.contains('advanced')?'advanced':'overview')+'"]')?.setAttribute('aria-pressed','true')
    }
    if(node.classList.contains('cp')){
      node.querySelector('[data-view=overview]').setAttribute('aria-pressed',String(!yes&&!node.classList.contains('advanced')))
      node.querySelector('[data-view=advanced]').setAttribute('aria-pressed',String(!yes&&node.classList.contains('advanced')))
    }
    if(remember){
      requested=yes?'tks':node.classList.contains('advanced')?'advanced':'overview'
      const url=new URL(location.href)
      url.searchParams.set('view',requested)
      history.replaceState(null,'',url)
    }
  }
  function attach(){
    if(!listed||panel?.isConnected)return
    const anchor=node.querySelector('.cp-nav,.asset-detail-header,.asset-panel')
    if(!anchor)return
    if(!panel){
      panel=document.createElement('section')
      panel.className='tk-panel'
      panel.hidden=true
      button=document.createElement('button')
      button.textContent='TKS'
      button.className='tk-toggle'
      button.onclick=()=>{button.textContent=node.classList.contains('cp')?'TKS trades':'TKS';activate(true,true)}
      const desk=workspace(panel,mint,()=>activate(false,true),()=>{
        if(active&&node.querySelector('.premium-chart-panel')){
          activate(false)
          button.textContent='Retry TKS'
        }
      },node.updateTape?node:null)
      open=desk.open
      disconnect=desk.disconnect
    }
    if(node.updateTape){
      nav=anchor
      button.textContent='TKS trades'
      nav.insertBefore(button,nav.querySelector('a'))
      node.querySelector('.premium-chart-panel').after(panel)
      button.onclick=()=>{
        if(!active&&node.classList.contains('advanced'))nav.querySelector('[data-view=overview]').click()
        activate(!active,true)
      }
      nav.addEventListener('click',e=>{
        if(e.target.closest('[data-view]')&&active)activate(false)
      })
    }else{
      nav=document.createElement('div')
      nav.className='tk-row tk-bar'
      nav.innerHTML='<span></span>'
      nav.firstChild.textContent=(symbol?'$'+symbol+' · ':'')+short(mint)
      button.textContent='TKS chart'
      nav.append(button)
      anchor.after(nav)
      nav.after(panel)
    }
    const choice=new URLSearchParams(location.search).get('view')||requested
    activate(available?active:choice==='tks'||(!choice&&!node.dataset.exploring&&!node.classList.contains('advanced')))
    available=true
  }
  new MutationObserver(attach).observe(node,{childList:true})
  listen('',(data,initial)=>{
    if(!data.whitelist)return
    if(!Object.hasOwn(data.whitelist,mint)){
      if(initial){
        if(listed){
          listed=false
          if(panel){activate(false);disconnect();panel.remove();button.remove();if(nav.matches('.tk-bar'))nav.remove();panel=null;available=false}
        }
      }
      return
    }
    symbol=String(data.whitelist[mint]||'').slice(0,28)
    listed=true
    attach()
  },()=>{})
}

function workspace(panel,mint,close,fallback,bridge){
  panel.innerHTML=`<div class="tk-row"><strong class="tk-brand">${icon} Powered by TKS</strong>
    <button class="tk-close">Standard chart</button></div>
    <p class="tk-intro">TKS shows who bought and sold in SOL. For USD, select Price.</p>
    <div class="tk-row tk-tools"><div><button data-mode="swaps" aria-pressed="false">Trades</button><button data-mode="line" aria-pressed="true">Line</button><button data-mode="candles" aria-pressed="false">Candles</button></div>
    <select aria-label="Candle interval"><option value="1">1 min</option><option value="5">5 min</option><option value="15" selected>15 min</option><option value="30">30 min</option><option value="60">1 hour</option><option value="240">4 hours</option></select>
    <input aria-label="Trading day UTC" type="date"><button class="tk-today">Today</button></div>
    <div class="tk-row"><strong class="tk-count"></strong><span class="tk-status" role="status"></span></div>
    <p class="tk-guide"></p><div class="tk-chart"><output></output><svg tabindex="0" role="img" aria-label="Swap chart in SOL. Use arrow keys to inspect each interval and Enter to filter trades."></svg></div>
    <div class="tk-selection" hidden></div><p class="tk-empty"></p>
    <div class="tk-row tk-foot"><span class="tk-range"></span><button class="tk-first" hidden>Earliest day</button><button class="tk-retry" hidden>Retry</button></div>
    <div class="tk-row tk-section"><h3>Transactions</h3><input type="search" aria-label="Filter wallet" placeholder="Filter by wallet address"></div>
    <div class="tk-row tk-filter"><div><button data-kind="trades" aria-pressed="true">Trades</button><button data-kind="fees" aria-pressed="false">Pool fees</button></div>
    <button class="tk-clear" hidden>Clear filters</button></div>
    <p class="tk-flow" hidden></p><p class="tk-stats"></p><div class="tk-records"></div><button class="tk-more" hidden>Show more</button>
    <div class="tk-row tk-section"><button class="tk-expand" aria-expanded="false">Holder distribution</button>
    <a href="${origin+mint}" target="_blank" rel="noopener noreferrer">Full TKS terminal</a></div><div class="tk-holders" hidden role="status"></div>`
  const $=s=>panel.querySelector(s),date=$('[type=date]'),filter=$('[type=search]'),chart=$('.tk-chart')
  let pools=new Map(),decimals,first,online=false,stop,loading=false,failed=false,request=0,paintTimer
  let syncing=false,dayTimer,fallbackTimer,auto=true
  let current=now(),follow=true,kind='trades',candles=false,pick=null,limit=10
  const records=new Map()
  const pilot=mint==='E3jahqz3Gk3Tc5wzwjzNxGUw2Rs3ZyVkXLwaCtsepump'
  let selectionStep=1
  if(bridge){
    $('.tk-chart').remove()
    $('.tk-close').textContent='Hide trades'
    $('.tk-brand').textContent='TKS · On-chain trades'
    $('.tk-intro').textContent='Tap a marker to see swaps in that candle. Choose a wallet to filter its trades. Historical dates use SOL.'
    $('.tk-tools div').hidden=true
    $('.tk-guide').hidden=true
    panel.prepend($('.tk-selection'))
  }
  let premium=false
  if(window.MF?.token?.())window.MF.api('/desk/access').then(res=>{
    if(res.active&&panel.isConnected){premium=true;paint()}
  }).catch(()=>{})
  let swaps=pilot
  function modes(){
    $('select').hidden=swaps
    for(const b of panel.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===(swaps?'swaps':candles?'candles':'line')))
  }
  modes()
  const rolling=()=>pilot&&follow
  if(pilot)$('.tk-today').textContent='Last 24h'
  function setDay(t,live=false,automatic=false){
    auto=automatic
    syncing=automatic
    current=t
    follow=live
    date.max=stamp(now())
    date.value=stamp(t)
    records.clear()
    pick=null
    limit=10
    clearTimeout(dayTimer)
    request++
    if(automatic){loading=true;dayTimer=setTimeout(load,600)}
    else load()
  }
  async function load(){
    const id=++request
    async function fetchDay(dateKey){
      const res=await fetch(origin+mint+'?day='+dateKey/1000,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)})
      if(!res.ok)throw Error()
      const bytes=await res.arrayBuffer()
      if(id!==request)return
      if(bytes.byteLength>16000000)throw Error()
      for(const row of readDay(bytes,pools)){
        if(floor(row.time)===dateKey&&!records.has(row.id))records.set(row.id,row)
      }
      if(records.size)paint()
    }
    loading=true
    failed=false
    paint()
    try{
      const dates=[current]
      if(rolling()&&first&&floor(first)<current&&pools.size)dates.push(current-day)
      const results=await Promise.allSettled(dates.map(fetchDay))
      if(id!==request)return
      failed=results.some(r=>r.status==='rejected')
      if(!pilot&&auto&&follow&&!records.size&&first&&floor(first)<current&&pools.size){
        setDay(current-day,false,true)
        paint()
        return
      }
    }catch{if(id===request)failed=true}
    if(id===request){
      loading=false
      if(failed&&!records.size)fallback()
      paint()
    }
  }
  function event(data,initial){
    const changed=initial||!online||!!data.pools
    online=true
    clearTimeout(fallbackTimer)
    fallbackTimer=null
    if(initial)pools.clear()
    for(const [id,index] of solPools(data.pools,mint))pools.set(id,index)
    if(Number.isInteger(data.decimals)&&data.decimals>=0&&data.decimals<=20)decimals=data.decimals
    if(Number.isInteger(data.first)&&data.first>0&&data.first*1000<=Date.now())first=data.first*1000
    if(changed)load()
    if(follow&&current!==now())setDay(now(),true,auto)
    // Follow a new listing's chronological backfill until a viewer picks a date.
    if(auto&&!initial&&first&&data.first&&!records.size&&floor(first)<current)setDay(floor(first),false,true)
    let dirty=!!data.first
    for(const [key,lines] of Object.entries(data)){
      if(!pools.has(key)||!Array.isArray(lines))continue
      for(const encoded of lines){
        const row=liveLine(encoded,pools.get(key))
        if(!row)continue
        const bucket=floor(row.time)
        if(rolling()&&bucket===current-day&&row.time>=Date.now()-day){
          records.set(row.id,row)
          dirty=true
          continue
        }
        if(auto&&bucket<=now()&&((!records.size&&bucket<current)||(syncing&&bucket>current))){
          setDay(bucket,bucket===now(),true)
        }
        if(floor(row.time)!==current)continue
        records.set(row.id,row)
        dirty=true
      }
    }
    if(dirty&&!paintTimer)paintTimer=setTimeout(()=>{paintTimer=null;paint()},250)
  }
  function paint(){
    if(panel.hidden)return
    const asOf=rolling()?Date.now():current+day
    if(document.activeElement!==date)date.value=rolling()?'':stamp(current)
    $('.tk-today').setAttribute('aria-pressed',String(follow))
    const rows=[...records.values()].filter(r=>r.time>=asOf-day&&r.time<=asOf).sort((a,b)=>a.time-b.time||a.slot-b.slot||a.pos-b.pos||a.ix-b.ix)
    const trades=rows.filter(r=>r.side)
    const q=filter.value.trim()
    const match=r=>!q||r.from.includes(q)||r.to.includes(q)
    const step=bridge?selectionStep:swaps?1:Number($('select').value)*60000
    const hits=trades.filter(match)
    const shown=(kind==='trades'?hits:rows.filter(r=>r.fee&&match))
      .filter(r=>pick===null||Math.floor(r.time/step)*step===pick).reverse()
    const buys=trades.filter(r=>r.side==='Buy').length
    $('.tk-count').textContent=trades.length?buys+' buy'+(buys===1?'':'s')+' · '+(trades.length-buys)+' sell'+(trades.length-buys===1?'':'s')+' · '+new Set(trades.map(r=>r.from)).size+(new Set(trades.map(r=>r.from)).size===1?' wallet':' wallets'):''
    $('.tk-guide').textContent=!trades.length?'':swaps?'Tap a buy (B) or sell (S) to see who traded. Dotted spans show gaps between trades.':
      candles?'Tap a candle to see its trades. A flat bar means a single price.':'Tap a price point to see trades in that interval.'
    const selection=$('.tk-selection')
    selection.hidden=pick===null
    if(pick!==null){
      selection.replaceChildren()
      const label=document.createElement('b')
      label.textContent=clock(pick)+' UTC · '+shown.length+' matching '+(shown.length===1?'record':'records')
      const see=document.createElement('button')
      see.textContent='View details'
      see.onclick=()=>$('.tk-filter').scrollIntoView({block:'center'})
      const clear=document.createElement('button')
      clear.textContent='Clear'
      clear.onclick=()=>{pick=null;paint()}
      selection.append(label)
      if(shown.length===1&&shown[0].side){
        const r=shown[0],account=document.createElement('button')
        label.textContent=clock(r.time)+' UTC · '+r.side+' · '+money(r.volume)+' SOL at '+money(r.price)+' SOL per token'
        account.dataset.account=r.from
        account.textContent='Filter '+short(r.from)
        selection.append(account)
      }
      selection.append(see,clear)
    }
    $('.tk-status').textContent=!online?'Connecting to TKS…':loading?'Loading day…':failed?'Partial history':rolling()?'Last 24h · UTC':'Connected · UTC'
    $('.tk-retry').hidden=!failed
    $('.tk-range').textContent=(auto&&current<now()?'Showing '+stamp(current)+' · ':'')+'Source: TKS · SOL pools · UTC'+(first?' · First record '+stamp(first):'')
    $('.tk-first').hidden=!first||floor(first)===current
    $('.tk-empty').hidden=!!trades.length
    $('.tk-empty').textContent=failed?'Try another day or use the standard chart.':loading||!online?'Checking available trades…':'No direct SOL swaps for this day yet. Try another date or the full terminal.'
    chart.hidden=!trades.length
    if(bridge){
      if(selectionStep!==1&&pick!==null&&!shown.length)selection.querySelector('b').textContent=stamp(pick)+' · '+clock(pick)+' UTC · No matching records in this TKS window'
      bridge.updateTape({trades,hits,period:rolling()?'Last 24h':stamp(current),historical:!rolling(),
        today:()=>setDay(now(),true),
        select:(t,size)=>{
          pick=pick===t&&selectionStep===size?null:t
          selectionStep=size
          kind='trades';limit=10;paint()
          if(pick!=null)selection.scrollIntoView({block:'center'})
        }})
    }else if(trades.length){
      plot(chart,{individual:swaps,points:bars(trades,step),range:'1d',stepMs:step,asOf,session:current+(rolling()?1:0),trades,filtered:!!q},
        q?hits.slice(-300):[],candles,money,t=>{pick=pick===t?null:t;kind='trades';limit=10;paint();if(pick!==null)selection.scrollIntoView({block:'nearest'})},pick,'SOL')
    }
    modes()
    for(const b of panel.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
    $('.tk-clear').hidden=!q&&pick===null
    $('.tk-stats').textContent=(pick!==null?clock(pick)+' UTC · ':'')+shown.length+
      (kind==='trades'?(shown.length===1?' trade':' trades')+' · Wallets '+new Set(shown.map(r=>r.from)).size:shown.length===1?' pool fee event':' pool fee events')+
      (q&&hits.length>300?' · Latest 300 markers':'')
    const flow=$('.tk-flow')
    flow.hidden=!premium||kind!=='trades'||!shown.length
    if(!flow.hidden){
      let buy=0,sell=0,largest=0
      for(const r of shown){
        if(r.side==='Buy')buy+=r.volume
        else sell+=r.volume
        largest=Math.max(largest,r.volume)
      }
      flow.textContent='MAXI+ · Filtered swaps in SOL · Bought '+money(buy)+' · Sold '+money(sell)+' · Net '+money(buy-sell)+' · Largest '+money(largest)
    }
    $('.tk-records').innerHTML=shown.slice(0,limit).map(r=>{
      const units=bridge&&r.side?'Price '+money(r.price)+' SOL':r.raw?(decimals==null?r.raw+' raw units':money(r.raw/10**decimals)+' tokens'):''
      const amount=[r.volume?money(r.volume)+' SOL':'',units].filter(Boolean).join(bridge&&r.side?' · ':' + ')||'0 SOL'
      const wallet=r.fee?r.to:r.from
      return `<div><b class="${r.side||''}">${r.side||r.fee}</b><button data-account="${wallet}" title="${wallet}">${short(wallet)}</button>
        <span>${amount}</span><a href="https://solscan.io/tx/${r.signature}" target="_blank" rel="noopener noreferrer" aria-label="View transaction at ${clock(r.time)} UTC">${clock(r.time)}</a></div>`
    }).join('')
    $('.tk-more').hidden=shown.length<=limit
  }
  date.onchange=()=>{const t=date.valueAsNumber;if(Number.isFinite(t)&&t>=Date.UTC(2020,0,1)&&t<=now())setDay(t);else date.value=stamp(current)}
  date.min='2020-01-01'
  $('.tk-first').onclick=()=>setDay(floor(first))
  $('.tk-today').onclick=()=>setDay(now(),true)
  $('.tk-retry').onclick=load
  $('.tk-close').onclick=close
  $('select').onchange=()=>{pick=null;paint()}
  filter.oninput=()=>{pick=null;limit=10;paint()}
  $('.tk-more').onclick=()=>{limit+=25;paint()}
  $('.tk-clear').onclick=()=>{filter.value='';pick=null;limit=10;paint()}
  panel.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    const {account,mode,kind:next}=b.dataset
    if(account){filter.value=account;pick=null;limit=10;(bridge?.querySelector('.tv-host')||chart).scrollIntoView({block:'center'})}
    else if(mode){swaps=mode==='swaps';candles=mode==='candles';pick=null}
    else if(next){kind=next;pick=null;limit=10}
    else return
    for(const control of panel.querySelectorAll('[data-kind]')){
      control.setAttribute('aria-pressed',String(control.dataset.mode?control.dataset.mode===(candles?'candles':'line'):control.dataset.kind===kind))
    }
    paint()
  })
  let holderState=0
  $('.tk-expand').onclick=async e=>{
    const box=$('.tk-holders')
    box.hidden=!box.hidden
    e.currentTarget.setAttribute('aria-expanded',String(!box.hidden))
    if(box.hidden||holderState>Date.now())return
    box.textContent='Checking GeckoTerminal…'
    holderState=Infinity
    try{
      const res=await fetch('https://api.geckoterminal.com/api/v2/networks/solana/tokens/'+mint+'/info',{
        credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)
      })
      if(!res.ok)throw Error()
      const data=(await res.json()).data.attributes
      const {count,distribution_percentage:split,last_updated:asOf}=data.holders
      if(data.address!==mint||!Number.isSafeInteger(count)||count<0||!Number.isFinite(Date.parse(asOf)))throw Error()
      const parts=['top_10','11_20','21_40','rest'].map(k=>parseFloat(split[k]))
      if(parts.some(x=>!Number.isFinite(x)||x<0||x>100)||Math.abs(parts.reduce((a,b)=>a+b)-100)>0.2)throw Error()
      box.innerHTML='<h3>'+count.toLocaleString()+' holders</h3><p>Share of supply by holder rank</p>'+
        ['Top 10','11–20','21–40','Others'].map((label,i)=>
          '<div><b>'+label+'</b><meter min="0" max="100" aria-label="'+label+'" value="'+parts[i]+'"></meter><span>'+parts[i].toFixed(2)+'%</span></div>').join('')+
        '<p>GeckoTerminal · '+new Date(asOf).toLocaleString()+' · May include pools and exchanges.</p>'
      holderState=Date.now()+300000
    }catch{
      holderState=0
      box.textContent='GeckoTerminal holder data is unavailable. Reopen to retry.'
    }
  }
  panel.addEventListener('floor-update',paint)
  const resize=new ResizeObserver(paint)
  resize.observe(panel)
  return {
    open(){
      if(!online){
        clearTimeout(fallbackTimer)
        fallbackTimer=setTimeout(fallback,25000)
      }else if(failed)load()
      if(!stop){
        date.max=date.value=stamp(current)
        stop=listen(mint,event,()=>{
          online=false
          if(!fallbackTimer)fallbackTimer=setTimeout(fallback,6000)
          paint()
        })
      }
      paint()
    },
    disconnect(){stop?.();resize.disconnect();request++;clearTimeout(paintTimer);clearTimeout(dayTimer);clearTimeout(fallbackTimer)}
  }
}
