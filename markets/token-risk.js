// Read-only Solana reports. The tab stores only the last comparable figures,
// never a wallet, profile, or complete report. A saved check cannot replace a lookup.
const lastSeen=new Map()
const historyKey='maxi.risk.session.v1'
try{
  const saved=JSON.parse(sessionStorage.getItem(historyKey)||'[]')
  if(Array.isArray(saved))for(const d of saved.slice(-32)){
    if(typeof d?.mint==='string'&&Number.isFinite(Date.parse(d.fetchedAt)))lastSeen.set(d.mint,d)
  }
}catch{}
function remember(d){
  const {mint,fetchedAt,score,riskCount,poolIds,liquidity,mintAuthority,freezeAuthority}=d
  lastSeen.delete(mint)
  if(lastSeen.size>=32)lastSeen.delete(lastSeen.keys().next().value)
  lastSeen.set(mint,{mint,fetchedAt,score,level:grade(d),riskCount,poolIds,liquidity,mintAuthority,freezeAuthority})
  try{sessionStorage.setItem(historyKey,JSON.stringify([...lastSeen.values()]))}catch{}
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=(v,options={})=>v==null?'Unknown':v.toLocaleString('en-US',options)
function percent(v){
  if(!Number.isFinite(v))return 'Unknown'
  if(v>0&&v<.01)return '<0.01%'
  if(v>99.99&&v<100)return '>99.99%'
  return fmt(v,{maximumFractionDigits:2})+'%'
}
const usd=v=>fmt(v,{style:'currency',currency:'USD',maximumFractionDigits:2,minimumFractionDigits:0})
const short=m=>m.slice(0,6)+'…'+m.slice(-6)
const label=v=>v===true?'Active':v===false?'Revoked':'Unknown'
const icons={
 close:'M6 6l12 12M6 18L18 6',
 shield:'M12 2l8 3v7q0 6-8 10-8-4-8-10V5z M12 8v4m0 4h.01',
 pool:'M2 8q3-4 6 0t6 0t8 0M2 14q3-4 6 0t6 0t8 0M2 20q3-4 6 0t6 0t8 0',
 group:'M15 20v-1a6 6 0 00-12 0v1M9 11a4 4 0 100-8 4 4 0 000 8M16 4a4 4 0 010 7M17 14q4 .5 4 6',
 network:'M6 14l4-6m4 0 4 6M8 18h8M12 8a3 3 0 100-6 3 3 0 000 6M5 21a3 3 0 100-6 3 3 0 000 6M19 21a3 3 0 100-6 3 3 0 000 6',
 key:'M11 13a5.5 5.5 0 11-1-1L19 3h3v4h-3v3h-4z M6 17h.1',
 jump:'M7 17L18 6M7 6h11v11',
 arrow:'M7 10l5 5 5-5',
 copy:'M8 8h12v13H8z M15 5V3H4v13h1',
 scan:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M2 12h20'
}
const icon=id=>`<svg width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="${icons[id]}"/></svg>`
const source=m=>`<a href="https://rugcheck.xyz/tokens/${encodeURIComponent(m)}" target="_blank" rel="noopener noreferrer">View on RugCheck${icon('jump')}</a>`
function row(id,name,status,body){
  return `<details class="rc-row"><summary>${icon(id)}<b>${name}</b><span>${esc(status)}</span>${icon('arrow')}</summary><div>${body}</div></details>`
}
function grade(d){
  if(!Number.isFinite(d.score)||d.score<0||d.score>100||!Number.isInteger(d.riskCount)||d.riskCount<0)return null
  if(d.risks!==undefined&&!Array.isArray(d.risks))return null
  if(d.level==='good'&&(d.score>40||d.risks?.some(f=>f?.level==='danger')))return null
  return ['good','warning','danger'].includes(d.level)?d.level:null
}
export function compareReports(d,prev){
  if(!prev||prev.mint!==d.mint||!(Date.parse(d.fetchedAt)>Date.parse(prev.fetchedAt)))return ''
  const changes=[]
  if(grade(d)&&grade(prev)&&d.score!==prev.score)changes.push('Risk score moved from '+prev.score+' to '+d.score+'.')
  const samePools=Array.isArray(d.poolIds)&&d.poolIds.length>0&&Array.isArray(prev.poolIds)&&
    d.poolIds.length===prev.poolIds.length&&d.poolIds.every((id,i)=>id===prev.poolIds[i])
  if(Number.isFinite(prev.liquidity)&&prev.liquidity>0&&Number.isFinite(d.liquidity)&&d.liquidity>=0&&samePools){
    const delta=(d.liquidity-prev.liquidity)*100/prev.liquidity
    if(Math.abs(delta)>=1)changes.push('Reported liquidity '+(delta<0?'fell ':'rose ')+percent(Math.abs(delta))+'.')
  }
  for(const [key,title] of [['freezeAuthority','Freeze authority'],['mintAuthority','Mint authority']]){
    if(typeof d[key]==='boolean'&&typeof prev[key]==='boolean'&&prev[key]!==d[key])changes.push(title+' is now '+label(d[key]).toLowerCase()+'.')
  }
  return changes.join(' ')
}
function takeaway(d,first){
  if(d.freezeAuthority)return 'The freeze authority can stop transfers from individual token accounts. That could prevent a holder from selling.'
  if(d.mintAuthority)return 'The mint authority can issue more tokens. New supply could dilute existing holders.'
  if(first)return first.description||first.name
  if(!grade(d))return 'The report lacks a consistent score and risk breakdown. Check the source before relying on it.'
  if(d.networks>0)return 'RugCheck found links between accounts. Check their transfers in the full report. Links alone don’t prove shared ownership.'
  if(!d.poolCount||d.liquidity==null)return 'Pool coverage is incomplete. There is no reliable read on how much liquidity is available.'
  return 'RugCheck listed no flags in this snapshot. Liquidity and holder activity can change after the check.'
}
export function riskLabel(d,now=Date.now()){
  const age=now-Date.parse(d.fetchedAt)
  if(!Number.isFinite(age)||age<0||age>=60000)return 'Rug check'
  const tag={good:'Lower risk',warning:'Warning',danger:'High risk'}[grade(d)]
  return tag?tag+' · '+d.score+'/100':'Rug check'
}
const restoreLabels=new WeakMap()
function clearGrade(mint){
  document.querySelectorAll('button[data-check-token]').forEach(b=>{
    if(b.dataset.checkToken===mint)restoreLabels.get(b)?.()
  })
}
function markChecked(d){
  clearGrade(d.mint)
  const label=riskLabel(d)
  if(label==='Rug check')return
  const remaining=Math.max(0,60000-(Date.now()-Date.parse(d.fetchedAt)))
  document.querySelectorAll('button[data-check-token]').forEach(b=>{
    if(b.dataset.checkToken!==d.mint||!b.isConnected)return
    const text=b.textContent,aria=b.getAttribute('aria-label')
    const restore=()=>{
      clearTimeout(timer)
      restoreLabels.delete(b)
      b.textContent=text
      if(aria===null)b.removeAttribute('aria-label')
      else b.setAttribute('aria-label',aria)
    }
    const timer=setTimeout(restore,remaining)
    restoreLabels.set(b,restore)
    b.textContent=b.classList.contains('rc-quick')?label.split(' · ')[0]:label
    b.setAttribute('aria-label',label+' — '+(aria||text))
  })
}
export function reportHTML(d,previous){
  const flags=d.risks
  const graded=grade(d)
  const tone=graded||'unknown'
  const title={danger:'High risk',warning:'Warning',good:'Lower risk',unknown:'Incomplete'}[tone]
  const change=compareReports(d,previous)
  const concentration=d.topHolderCount>0&&d.topHolderPct!=null
  const separated=concentration&&d.knownPoolPct>0&&d.topExPoolPct!=null
  const ownership=concentration?`The top ${esc(d.topHolderCount)} accounts hold ${esc(percent(d.topHolderPct))} of supply. `:''
  const known=separated?`Known pools hold ${esc(percent(d.knownPoolPct))} of supply. That leaves ${esc(percent(d.topExPoolPct))} in the remaining accounts from this group. `:''
  const total=d.poolCount
  const locks=d.pools.map((p,i)=>`<li><b>${esc(p.name||'Pool '+(i+1))}</b> · ${esc(usd(p.liquidity))} · LP locked ${esc(percent(p.lockedPct))}</li>`).join('')
  const summary=flags.concat(d.notes||[]).map(f=>`<li><b>${f.level==='info'?'Note · ':''}${esc(f.name)}</b>${f.value!=null&&f.value!==''?' · '+esc(f.value):''}<p>${esc(f.description)}</p></li>`).join('')
  const when=new Date(d.fetchedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
  return `<div class="rc-id"><div><strong>${d.symbol?'$'+esc(d.symbol):'Solana token'}</strong> <span>${esc(d.name)}</span></div>
       <button type="button" data-copy-mint aria-label="Copy mint address">Copy mint ${icon('copy')}</button></div>
    <code class="rc-mint">${esc(d.mint.slice(0,22))}<wbr>${esc(d.mint.slice(22))}</code>
    <div class="rc-grade" data-tone="${tone}">
      <div class="rc-scale">
        <div class="rc-kicker">RugCheck risk</div>
        <div class="rc-number">${graded?esc(d.score):'—'} <span>/ 100</span></div>
        <div class="rc-track">${graded?`<i style="left:${Math.max(0,Math.min(d.score,100))}%"></i>`:''}</div>
        <small>Higher means more risk</small>
      </div>
      <div class="rc-reason"><strong>${title}</strong><p>${esc(takeaway(d,flags[0]))}</p></div>
    </div>
    ${change?`<p class="rc-change"><b>Since your last check</b> ${esc(change)}</p>`:''}
    <div class="rc-data">
      ${row('shield','Risk flags',d.riskCount==null?'Unknown':d.riskCount?fmt(d.riskCount)+' flagged':'None listed',
       summary?`<ul>${summary}</ul>${d.riskCount>flags.length?'More flags are listed in the full report.':''}`:d.riskCount==null?'No reliable list of flags was returned.':'RugCheck reported no flagged risks. This cannot guarantee safety.')}
      ${row('pool','Liquidity & locks',total>0?fmt(total)+(total===1?' pool':' pools'):'Unknown',
       `<p>RugCheck total across pools · ${esc(usd(d.liquidity))}. The chart shows one pool. Reported values can be inaccurate and do not indicate how much you can trade.</p>`+(locks?`<ul>${locks}</ul>`:'No pool details available. ')+(total>d.pools.length?'More pools appear in the full report. ':'')+'Liquidity includes both sides of each pool. Locks do not guarantee an exit.')}
      ${row('group',concentration?'Top '+esc(d.topHolderCount)+(separated?' excluding known pools':' accounts'):'Holder concentration',concentration?percent(separated?d.topExPoolPct:d.topHolderPct):'Unknown',
       ownership+known+(d.holders!=null?esc(fmt(d.holders))+' total holder accounts. ':'')+'One person can own several accounts. Some pools may be unidentified.')}
      ${row('network','Linked accounts',d.networks==null?'Unknown':fmt(d.networks)+(d.networks===1?' network':' networks'),
       'RugCheck looks for related transfers and trades. Connections can have legitimate explanations. The count here covers the networks returned by the report.')}
      ${row('key','Token permissions',d.freezeAuthority||d.mintAuthority?'Active':d.freezeAuthority===false&&d.mintAuthority===false?'Both revoked':'Incomplete',
       `<p><b>Freeze authority · ${label(d.freezeAuthority)}</b> &nbsp;Can restrict transfers from individual accounts.</p><p><b>Mint authority · ${label(d.mintAuthority)}</b> &nbsp;Can create more tokens.</p>Other token extensions may affect transfers.`)}
    </div>
    <div class="rc-foot"><p>Retrieved ${esc(when)}<br>Scores cannot predict a rug pull.</p>${source(d.mint)}</div>
    <small class="rc-note">RugCheck may cache reports for 10 minutes. MAXI caches results for another minute.</small>`
}
export function openChecker({api,validMint,mint,receive,button}){
  if(document.querySelector('dialog.rc-shell'))return
  const dialog=document.createElement('dialog')
  dialog.className='rc-shell'
  dialog.setAttribute('aria-labelledby','rc-title')
  const fixed=!!(mint||receive)
  dialog.innerHTML=`<header class="rc-header"><div>${icon('scan')}<h2 id="rc-title">Rug checker</h2><span>Solana</span></div>
     <button type="button" class="rc-close" aria-label="Close token report">${icon('close')}</button></header>
    <div class="rc-body">
    ${fixed?'':`<form><label for="rc-address">Solana token address</label><div><input type="text" id="rc-address" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Paste a mint address" required autofocus><button type="submit">Check</button></div></form>`}
    <div class="rc-result"></div></div>`
  const result=dialog.querySelector('.rc-result')
  const input=dialog.querySelector('input')
  const message=t=>{result.innerHTML=`<p role="status" class="rc-notice">${esc(t)}</p>`}
  const initial='Check whether anyone can freeze transfers or issue more tokens. Review liquidity and top holders. No wallet needed.'
  let active,guard
  function stop(){
    active?.abort()
    active=null
    clearInterval(guard)
  }
  function changed(){
    stop()
    message('The swap token changed. Close this report and check the new token.')
  }
  async function check(address){
    stop()
    if(!validMint(address)){
      message(receive?'Could not confirm the receive token. Check the pair in AquaVaults.':'Enter a valid Solana mint address. A ticker or pool name won’t work.')
      return
    }
    clearGrade(address)
    const controller=active=new AbortController()
    const timer=setTimeout(()=>controller.abort(),10500)
    message('Checking '+short(address)+' with RugCheck…')
    if(receive)guard=setInterval(()=>{if(receive()!==address)changed()},350)
    try{
      const response=await fetch(api+'/market/risk?mint='+encodeURIComponent(address),{
        credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:controller.signal
      })
      if(!response.ok)throw Object.assign(Error(),{status:response.status})
      const data=await response.json()
      if(!dialog.open||active!==controller)return
      if(receive&&receive()!==address)return changed()
      if(controller.signal.aborted||data?.success!==true||data.mint!==address||!Array.isArray(data.risks)||!Array.isArray(data.pools)||!Number.isFinite(Date.parse(data.fetchedAt)))throw Error()
      result.innerHTML=reportHTML(data,lastSeen.get(address))
      const copy=result.querySelector('[data-copy-mint]')
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(address);copy.textContent='Copied'}
        catch{copy.textContent='Select mint below'}
      }
      remember(data)
      markChecked(data)
    }catch(error){
      if(!dialog.open||active!==controller)return
      message(error.status===429?'Too many requests. Try again in a minute.':'Report unavailable for '+short(address)+'. Risk is unknown.')
      result.insertAdjacentHTML('beforeend',`<div class="rc-foot"><button type="button">Try again</button>${source(address)}</div>`)
      result.querySelector('button').onclick=()=>check(receive?receive():address)
    }finally{clearTimeout(timer)}
  }
  if(input){
    input.oninput=()=>{stop();message(initial)}
    input.form.onsubmit=e=>{e.preventDefault();check(input.value.trim())}
  }
  dialog.querySelector('.rc-close').onclick=()=>dialog.close()
  dialog.onclose=()=>{stop();dialog.remove();if(button.isConnected)button.focus({preventScroll:true})}
  document.body.append(dialog)
  dialog.showModal()
  if(fixed)check(receive?receive():mint)
  else message(initial)
}
