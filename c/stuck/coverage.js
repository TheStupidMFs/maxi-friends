import {stuck} from '/markets/stuck.js?v=3'
import {origin} from '/markets/tks-data.js?v=1'

const mint=stuck.tokenAddress
let state='checking',source,retry,watchdog,delay=3000
function update(next){
  if(next===state)return
  state=next
  for(const el of document.querySelectorAll('maxi-coverage'))el.render()
}
function stop(){
  source?.close()
  clearTimeout(retry)
  clearTimeout(watchdog)
}
function start(){
  stop()
  if(!document.querySelector('maxi-coverage'))return
  const stream=source=new EventSource(origin)
  const offline=()=>{
    if(stream!==source)return
    stop()
    update('offline')
    retry=setTimeout(start,delay)
    delay=Math.min(60000,delay*2)
  }
  let initial=true
  function arm(){clearTimeout(watchdog);watchdog=setTimeout(offline,55000)}
  arm()
  stream.onerror=offline
  stream.onmessage=event=>{
    if(source!==stream)return
    try{
      const {whitelist}=JSON.parse(event.data)
      arm()
      if(!whitelist||typeof whitelist!=='object'||Array.isArray(whitelist))return
      delay=3000
      if(Object.hasOwn(whitelist,mint))update('listed')
      else if(initial)update('missing')
      initial=false
    }catch{offline()}
  }
}
class Coverage extends HTMLElement{
  connectedCallback(){
    this.render()
    if(!source)start()
  }
  render(){
    const listed=state==='listed',manager=this.hasAttribute('handoff')
    const label={listed:'TKS enabled',missing:'Awaiting TKS listing',checking:'Checking TKS coverage…',offline:'TKS status unavailable'}[state]
    this.innerHTML='<strong>'+label+'</strong>'
    this.dataset.status=state
    const note=document.createElement('span')
    note.textContent=listed?'Wallet activity, swaps and pool fees are public. History grows as TKS indexes this mint.':
      state==='missing'?(manager?'Copy this request and send it to Konrad. The chart activates automatically when TKS lists the mint.':'The standard chart stays available. TKS listings are handled separately from claims.'):
      'Studio access is independent of market data. Coverage updates automatically.'
    this.append(note)
    if(listed){
      const link=document.createElement('a')
      link.href='/markets/?asset=stuck&view=tks'
      link.textContent='Explore TKS chart'
      this.append(link)
    }else if(manager&&state==='missing'){
      const b=document.createElement('button')
      b.type='button'
      b.className='soft'
      b.textContent='Copy listing request'
      b.onclick=async()=>{
        const message='Konrad, please review Stuck to 5M ($STUCK) for TKS coverage. The community claim is active on Maxi Friends.\nSolana mint: '+mint+'\nhttps://maxifriends.com/c/stuck/'
        try{await navigator.clipboard.writeText(message);b.textContent='Copied · Send to Konrad'}
        catch{window.prompt('Copy the listing request',message)}
      }
      this.append(b)
    }
  }
}
customElements.define('maxi-coverage',Coverage)
window.addEventListener('pagehide',stop)
window.addEventListener('pageshow',e=>{if(e.persisted)start()})
