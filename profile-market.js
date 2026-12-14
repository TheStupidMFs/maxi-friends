(() => {
  const {api,esc,coin,major,token}=window.MF
  function allocation(items){
    return '<div class="mf-buttons">'+items.map(x=>`<a class="mf-action" href="${coin(x.symbol)}">$${esc(x.symbol)} · ${Number(x.percent)}%</a>`).join('')+'</div>'
  }
  function edit(container,data) {
    container.innerHTML=`<details><summary>Customize my market profile</summary>
      <form class="mf-editor">
      <label>Default banner <input type="color" name="banner" value="${esc(data.banner||'#1544cd')}"></label>
      <b>Portfolio snapshot</b>
      <span>Enter percentages by hand. Only the coins and percentages you publish here appear on your profile. This does not read your wallet.</span>
      <div class="rows"></div>
      <button type="button" class="add">Add coin</button>
      <a href="/markets/?watchlist=1">Manage watchlist visibility →</a>
      <div class="preview" aria-live="polite"></div>
      <button type="submit">Preview changes</button>
      <button type="button" class="clear" ${data.items.length?'':'hidden'}>Remove public snapshot</button>
      </form></details>`
    const form=container.querySelector('form')
    const rows=form.querySelector('.rows'),preview=form.querySelector('.preview'),submit=form.querySelector('[type=submit]')
    const add=form.querySelector('.add'),clear=form.querySelector('.clear')
    const owner=token()
    let approved=''
    function reset(){
      approved=''
      preview.replaceChildren()
      submit.textContent='Preview changes'
      add.disabled=rows.children.length>=8
    }
    function row(item={}){
      const el=document.createElement('div')
      el.className='allocation'
      el.innerHTML=`<select aria-label="Asset">${major.map(s=>'<option '+(s===item.symbol?'selected':'')+'>'+s+'</option>').join('')}</select>
        <input type="number" min="1" max="100" step="1" required aria-label="Percentage" placeholder="%" value="${Number(item.percent)||''}">
        <button type="button" aria-label="Remove asset">×</button>`
      el.querySelector('button').onclick=()=>{el.remove();reset()}
      rows.append(el)
      reset()
    }
    form.oninput=reset
    data.items.forEach(row)
    add.onclick=()=>row()
    async function save(payload){
      if(!owner||owner!==token())return MF.login()
      submit.disabled=clear.disabled=true
      try{
        await api('/market/identity',payload)
        location.reload()
      }catch(e){reset();preview.textContent=e.message}
      finally{submit.disabled=clear.disabled=false}
    }
    clear.onclick=()=>save({banner:data.banner,publish:false,items:[]})
    form.onsubmit=e=>{
      e.preventDefault()
      const items=Array.from(rows.children,el=>({symbol:el.querySelector('select').value,percent:el.querySelector('input').valueAsNumber}))
      if(items.length && (new Set(items.map(x=>x.symbol)).size!==items.length||items.reduce((a,x)=>a+x.percent,0)!==100)){
        preview.textContent='Choose different coins with percentages totaling 100%.'
        return
      }
      const payload={banner:form.elements.banner.value,publish:!!items.length,items}
      if(approved===JSON.stringify(payload))return save(payload)
      approved=JSON.stringify(payload)
      preview.innerHTML='<b>Public preview</b><div class="mf-swatch"></div>'+(items.length?allocation(items):'No public allocation.')
      preview.querySelector('.mf-swatch').style.background=payload.banner
      submit.textContent=items.length?'Publish to my public profile':'Save banner without a snapshot'
    }
  }
  async function mount(){
    const match=location.pathname.match(/^\/people\/(\d+)\/?$/)
    const page=document.querySelector('.profile-page')
    const own=page?.classList.contains('own-profile')
    const anchor=page?.querySelector('.profile-identity')
    if(!anchor||(!match&&!own))return
    const key=own?'self':match[1]
    const old=page.querySelector('.mf-profile')
    if(old?.dataset.key===key)return
    old?.remove()
    const zone=document.createElement('section')
    zone.dataset.key=key
    zone.className='mf-profile'
    zone.innerHTML='<div class="stream"></div><div class="public-list"></div><div class="portfolio"></div><div class="personal"></div>'
    anchor.after(zone)
    const banner=page.querySelector('.default-profile-banner')
    banner?.style.removeProperty('background')
    let id=Number(match?.[1])
    try{
      const data=await api('/market/identity'+(own?'':'?id='+id))
      if(!zone.isConnected)return
      id=data.id
      if(banner&&data.banner)banner.style.background=data.banner
      const box=zone.querySelector('.portfolio')
      if(data.items.length)box.innerHTML='<h3>Portfolio snapshot</h3><time>Self-reported · '+new Date(data.updatedAt.replace(' ','T')+'Z').toLocaleDateString()+'</time>'+allocation(data.items)
      if(data.communities?.length)box.insertAdjacentHTML('beforeend','<h3>Communities I follow</h3><div class="mf-buttons">'+data.communities.map(x=>'<a href="/teams/'+Number(x.id)+'" class="mf-action">'+esc(x.name)+'</a>').join('')+'</div>')
      if(own)edit(zone.querySelector('.personal'),data)
    }catch{if(own)zone.querySelector('.personal').textContent='Market settings unavailable. Reload to retry.'}
    if(!id)return
    api('/stream/channels').then(({channels})=>{
      const channel=channels.find(x=>Number(x.employeeId)===Number(id))
      if(!channel)return
      const div=zone.querySelector('.stream')
      div.className='mf-buttons'
      if(channel.isLive||Date.parse(channel.nextShow)>Date.now()){
        div.innerHTML=`<a class="mf-action main" href="/live/?channel=${encodeURIComponent(channel.uid)}">${channel.isLive?'Watch live':'Next show · '+new Date(channel.nextShow).toLocaleString()}</a>`
      }
      if(!own){
        const button=document.createElement('button')
        button.className='mf-action'
        button.textContent='Live alerts'
        div.append(button)
        MF.alerts(button,id)
      }
    }).catch(()=>{})
    api('/market/profile-watchlist?employeeId='+id).then(({items})=>{
      if(!items?.length)return
      zone.querySelector('.public-list').innerHTML=`<section class="public-market-watchlist"><header><h2>Watching</h2><a href="/markets/">Markets →</a></header>
        <div class="profile-watch-grid">${items.map(x=>`<a href="${x.chainId?'/markets/?dex='+encodeURIComponent(x.assetKey):coin(x.symbol)}"><i>${esc(x.symbol.slice(0,2))}</i><span><b>$${esc(x.symbol)}</b><small>${esc(x.chainId||x.name)}</small></span></a>`).join('')}</div></section>`
    }).catch(()=>{})
  }
  new MutationObserver(mount).observe(document.body,{childList:true,subtree:true})
  mount()
})()
