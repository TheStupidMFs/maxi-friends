const storageKey = 'maxi.markets.layout.v1'
const sections = {map:'Market heatmap',wire:'Market updates',board:'Price table',social:'Movers, Maxi Watch & news'}
const presets = {
  default: Object.keys(sections),
  simple: ['map','wire'],
  advanced: ['board','map','wire','social'],
  social: ['social','map','wire','board']
}
export function layout(value) {
  const valid = values => Array.isArray(values) ? values.filter(k=>typeof k==='string' && Object.hasOwn(sections,k)) : []
  const order = [...new Set([...valid(value?.order),...presets.default])]
  const hidden = [...new Set(valid(value?.hidden))]
  return {order,hidden:hidden.length===order.length?[]:hidden}
}

function customize(toast) {
  const dialog = document.querySelector('#layout-settings')
  const rows = dialog.querySelector('#layout-rows')
  const parent = document.querySelector('#spot-sections')
  const nodes = new Map(Array.from(parent.children,n=>[n.dataset.section,n]))
  let current = layout(), draft
  try {current = layout(JSON.parse(localStorage.getItem(storageKey)))} catch {}
  function apply() {
    for(const key of current.order){
      const section=nodes.get(key)
      section.classList.toggle('omit',current.hidden.includes(key))
      parent.append(section)
    }
  }
  function draw(){
    rows.innerHTML=draft.order.map((k,i)=>`<div>
      <label><input type="checkbox" value="${k}" ${draft.hidden.includes(k)?'':'checked'}> ${sections[k]}</label>
      <button type="button" data-move="-1" aria-label="Move ${sections[k]} up" ${i?'':'disabled'}><i class="mi mi-up" aria-hidden="true"></i></button>
      <button type="button" data-move="1" aria-label="Move ${sections[k]} down" ${i===draft.order.length-1?'disabled':''}><i class="mi mi-down" aria-hidden="true"></i></button></div>`).join('')
    dialog.querySelector('[value=save]').disabled=draft.hidden.length===draft.order.length
  }
  document.querySelector('#customize').onclick=()=>{
    draft=layout(current)
    draw()
    dialog.returnValue=''
    dialog.showModal()
  }
  rows.onchange=()=>{
    draft.hidden=Array.from(rows.querySelectorAll('input:not(:checked)'),n=>n.value)
    dialog.querySelector('[value=save]').disabled=draft.hidden.length===draft.order.length
  }
  dialog.onclick=ev=>{
    const {move,layout:choice}=ev.target.dataset
    if(choice){
      const order=presets[choice]
      draft=layout({order,hidden:presets.default.filter(k=>!order.includes(k))})
      draw()
    }
    if(move){
      const input=ev.target.parentElement.querySelector('input')
      const from=draft.order.indexOf(input.value), to=from+Number(move)
      draft.order.splice(to,0,...draft.order.splice(from,1))
      draw()
      const target=rows.children[to].querySelector(`[data-move="${move}"]`)
      ;(target.disabled?rows.children[to].querySelector('input'):target).focus()
    }
  }
  dialog.onsubmit=event=>{
    if(event.submitter?.value!=='save')return
    current=layout(draft)
    apply()
    try{localStorage.setItem(storageKey,JSON.stringify(current))}
    catch{toast('Layout applied for this visit only.')}
  }
  apply()
}

const known = value => (typeof value==='number'||typeof value==='string'&&value.trim()!=='') && Number.isFinite(Number(value))
export function directorySnapshot(data, now=Date.now()) {
  const assets=(Array.isArray(data?.assets)?data.assets:[]).filter(a=>a?.id && a.symbol && known(a.priceUsd) && Number(a.priceUsd)>0)
    .map(a=>({...a,rank:data.source!=='Coinbase Exchange' && Number.isInteger(a.rank) && a.rank>0?a.rank:null}))
  const time=Date.parse(data?.updatedAt)
  return {assets,assetsUpdatedAt:data?.updatedAt,assetsSource:data?.source||'Unknown provider',
    assetsStale:!!data?.stale || !Number.isFinite(time) || now-time>600000}
}

export function heatRows(assets,period,order) {
  const rows=assets.map(asset=>{
    const change=known(asset[period])?Number(asset[period]):null
    const band=change===null?'unknown':change===0?'flat':(change>0?'rise':'fall')+(Math.abs(change)>=5?3:Math.abs(change)>=2?2:1)
    return {asset,change,band}
  })
  const score=({asset,change})=>order==='volume'?asset.volume24hUsd??-1:change===null?-1:Math.abs(change)
  return rows.sort((a,b)=>(order==='symbol'?0:score(b)-score(a))||a.asset.symbol.localeCompare(b.asset.symbol))
}

export function overview({state,assetHref,assetKey,escapeHtml:e,percent,money,relative,logo,toast,loadWeeks}) {
  customize(toast)
  const root=document.querySelector('#heatmap')
  root.hidden=false
  const tiles=root.querySelector('#heat-tiles')
  const controls=root.querySelectorAll('[data-window]')
  const stars=root.querySelector('#heat-stars')
  const sort=root.querySelector('#heat-sort')
  let period='change24h',watch=false,loading=false
  function draw(){
    const all=state.assets.filter(a=>!watch||state.watchlist.has(assetKey(a)))
    controls[1].disabled=!all.length
    for(const button of controls)button.setAttribute('aria-pressed',String(period===button.dataset.window))
    const rows=heatRows(all,period,sort.value)
    const rising=rows.filter(r=>r.change>0).length, falling=rows.filter(r=>r.change<0).length
    const flat=rows.filter(r=>r.change===0).length,missing=rows.length-rising-falling-flat
    root.querySelector('#heat-summary').textContent=loading&&period==='change7d'?'Checking weekly history…':rows.length?
      [rising+' rising',falling+' falling',flat&&flat+' flat',missing&&missing+' unavailable'].filter(Boolean).join('  ·  '):''
    const focused=tiles.contains(document.activeElement)?document.activeElement.href:null
    tiles.dataset.size=rows.length
    tiles.innerHTML=rows.map(({asset:a,change,band})=>`<a href="${assetHref(a)}" class="${band}" aria-label="${e(a.name)}, ${money(a.priceUsd)}, ${change===null?'change unavailable':percent(change)} over ${period==='change24h'?'24 hours':'7 days'}">
      <b>${logo(a)}${e(a.symbol)}</b><strong>${percent(change)}</strong><small>${money(a.priceUsd)}</small></a>`).join('')
    if(focused)Array.from(tiles.children).find(n=>n.href===focused)?.focus({preventScroll:true})
    if(!rows.length)tiles.innerHTML=watch?'<p>No starred coins from this board. <a href="/markets/?watchlist=1">Open full watchlist</a></p>':'<p>Prices unavailable. <a href="/markets/">Try again</a></p>'
    root.querySelector('#heat-meta').textContent=rows.length?
      [state.assetsStale?'Delayed':'',state.assetsSource,relative(state.assetsUpdatedAt),
       period==='change7d'&&all.some(a=>a.weekSource)?'7D includes chart history':'',watch?'Starred board assets only':''].filter(Boolean).join(' · '):''
  }
  for(const button of controls)button.onclick=async()=>{
    period=button.dataset.window
    const assets=state.assets.filter(a=>!watch||state.watchlist.has(assetKey(a)))
    if(period==='change7d'&&!loading&&assets.some(a=>!known(a.change7d))){
      loading=true
      draw()
      try{await loadWeeks(assets)}finally{loading=false}
    }
    draw()
  }
  stars.onclick=()=>{
    watch=!watch
    stars.setAttribute('aria-pressed',String(watch))
    stars.textContent=watch?'Watching':'Watchlist'
    draw()
  }
  sort.onchange=draw
  return draw
}
