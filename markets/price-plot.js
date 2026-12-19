import {controls,windowFor,candleAxis} from './chart-tools.js?v=3'
import {day,ranges} from './stuck.js?v=3'

const green='#00845f',red='#ca3949',blue='#1849dc'
const stamp=(time,intraday,utc=false)=>utc?new Date(time).toISOString().slice(intraday?11:5,intraday?16:10):new Date(time).toLocaleString('en-US',intraday?
  {hour:'numeric',minute:'2-digit'}:{month:'short',day:'numeric'})
const line=(x,y,x2,y2,color,extra='')=>`<line x1="${x}" x2="${x2}" y1="${y}" y2="${y2}" stroke="${color}" ${extra}/>`

// Only candles can use compressed spacing. Trades always use elapsed time.
export function plot(node,series,markers,candles,money,onPick,picked,unit='USD'){
  const {points,range,stepMs,asOf}=series
  const svg=node.querySelector('svg'),readout=node.querySelector('output')
  const w=svg.clientWidth,h=svg.clientHeight
  if(!w||!h)return
  const left=10,right=w-92,top=15,bottom=h-66
  const original=markers
  const root=node.closest('.cp')
  const toolkit=root?controls(node,svg,unit):null
  const full=ranges[range]*day
  let duration=full,start=asOf-full
  const compact=candles&&toolkit?.compact&&points.length>0
  let axis
  const markerTime=t=>compact?Math.floor(t/stepMs)*stepMs:t
  if(toolkit){
    toolkit.candles=candles
    const id=String(compact)+':'+range+':'+stepMs+(unit==='SOL'?':'+(series.session??asOf):'')
    if(id!==toolkit.id)Object.assign(toolkit,{id,ratio:1,offset:0})
    const maxZoom=Math.max(1,Math.min(64,(compact?points.length:full/stepMs)/3))
    toolkit.ratio=Math.min(maxZoom,toolkit.ratio)
    toolkit.offset=Math.min(toolkit.offset,1-1/toolkit.ratio)
    let offset=toolkit.offset*full
    if(compact){
      axis=candleAxis(points,stepMs,toolkit.ratio,toolkit.offset)
      start=axis.timeAt(0)
      duration=axis.timeAt(1)-start
    }else{
      duration=full/toolkit.ratio
      offset=windowFor(full,duration,offset,points.map(p=>p.timestamp-start))
      start+=offset
    }
    Object.assign(toolkit,{maxZoom,offset:offset/full,width:right-left,left,top,bottom,
      render:()=>plot(node,series,original,candles,money,onPick,picked,unit)})
    if(!markers.length&&(series.individual||toolkit.wallets)&&!series.filtered)markers=(series.trades||[]).slice(-150)
    markers=markers.filter(m=>markerTime(m.time)>=start&&markerTime(m.time)<=start+duration)
  }
  const x=t=>left+(right-left)*(axis?axis.fraction(t):(t-start)/duration)
  const bars=axis?.visible??points.filter(p=>p.timestamp+stepMs>start&&p.timestamp<=start+duration)
    .map(p=>p.timestamp<start?{...p,timestamp:start}:p)
  if(!bars.length){svg.replaceChildren();readout.textContent='No activity in this range';return}
  const latest=bars.at(-1)
  const low=Math.min(...bars.map(p=>p.low),...markers.map(t=>t.price))
  const high=Math.max(...bars.map(p=>p.high),...markers.map(t=>t.price))
  const pad=Math.max((high-low)*.08,high*.0001)
  const y=p=>top+(bottom-top)*(high+pad-p)/(high-low+pad*2)
  const barW=series.individual?5:Math.min(24,Math.max(1,(right-left)*.74/(axis?axis.span:duration/stepMs)))
  const maxVol=Math.max(1e-18,...bars.map(p=>p.volume))
  const parts=[`<defs><linearGradient id="price-fill-${unit}" x2="0" y2="1"><stop stop-color="#3f74ff" stop-opacity=".24"/><stop offset="1" stop-color="#3f74ff" stop-opacity="0"/></linearGradient></defs>`]
  const closeY=y(latest.close)
  for(let i=0;i<=4;i++){
    const price=high+pad-i*(high-low+2*pad)/4
    parts.push(line(0,y(price),right,y(price),'#e8edf4','stroke-dasharray="3 4"'))
    if(Math.abs(y(price)-closeY)>18)parts.push(`<text x="${w-1}" y="${y(price)+4}" text-anchor="end">${money(price)}</text>`)
  }
  const ticks=Math.min(w<450?3:5,axis?bars.length:5)
  for(let i=0;i<ticks;i++){
    const f=ticks===1?0:i/(ticks-1)
    const t=axis?bars[Math.round(f*(bars.length-1))].timestamp:start+duration*f
    if(candles)parts.push(line(x(t),top,x(t),h-22,'#edf0f5'))

    parts.push(`<text x="${i===0?0:x(t)}" text-anchor="${!i?'start':i===ticks-1?'end':'middle'}" y="${h-5}">${stamp(t,axis?range==="1d":duration<=day,unit==='SOL')}</text>`)
  }
  parts.push(`<text x="${w-2}" y="${h-29}" text-anchor="end">Vol ${unit}</text>`)
  if(picked!=null){
    parts.push(line(x(picked),top,x(picked),h-21,blue,'opacity=".14" stroke-width="'+Math.max(8,barW+4)+'"'))
  }
  const color=candles?(latest.close>=latest.open?green:red):blue
  parts.push(line(0,closeY,right,closeY,color,'opacity=".48" stroke-dasharray="4 4"'),
    `<rect x="${right+3}" y="${closeY-11}" width="89" height="22" fill="${color}" rx="5"/>
     <text x="${right+47}" y="${closeY+4}" text-anchor="middle" style="fill:white;font-weight:700">${money(latest.close)}</text>`)
  const segments=[]
  for(const p of bars){
    const prev=segments.at(-1)?.at(-1)
    if(!prev||p.timestamp-prev.timestamp>stepMs*1.5){
      segments.push([])
      if(prev&&!candles){
        const from=x(prev.timestamp),to=x(p.timestamp),py=y(prev.close)
        parts.push(line(from,py,to,py,'#7793cd','stroke-dasharray="3 4" stroke-width="1.8"'),
          line(to,py,to,y(p.close),blue,'stroke-width="2" opacity=".65"'))
      }
    }
    segments.at(-1).push(p)
    const px=x(p.timestamp),c=p.close>=p.open?green:red
    const height=(p.volume||0)/maxVol*31
    parts.push(line(px,h-22,px,h-22-height,c,`stroke-width="${barW}" opacity=".56"`))
    if(candles){
      const bodyTop=Math.min(y(p.open),y(p.close))
      const bodyHeight=Math.abs(y(p.open)-y(p.close))
      parts.push(line(px,y(p.high),px,y(p.low),c,'stroke-width="1.2"'),
        `<rect class="price-body" x="${px-barW/2}" y="${bodyTop-Math.max(0,1.6-bodyHeight)/2}" width="${barW}" height="${Math.max(1.6,bodyHeight)}" fill="${c}"/>`)
    }
  }
  if(!candles){
    for(const bars of segments){
    if(bars.length===1){
      parts.push(`<circle cx="${x(bars[0].timestamp)}" cy="${y(bars[0].close)}" r="3" fill="${blue}"/>`)
      continue
    }
    const path=bars.map(p=>x(p.timestamp)+' '+y(p.close)).join(' L')
    parts.push(`<path d="M${path} V${bottom} H${x(bars[0].timestamp)} Z" fill="url(#price-fill-${unit})"/>
      <path d="M${path}" stroke="${blue}" fill="none" stroke-width="2.5" stroke-linejoin="round"/>`)
    }
    const last=latest
    parts.push(`<circle cx="${x(last.timestamp)}" cy="${y(last.close)}" r="8" fill="${blue}" opacity=".15"/>
      <circle cx="${x(last.timestamp)}" cy="${y(last.close)}" r="4" fill="${blue}"/>`)
  }
  for(const m of markers){
    parts.push(`<g transform="translate(${x(markerTime(m.time))} ${y(m.price)})"><title>${m.side} · ${money(m.price)} · ${stamp(m.time,true,unit==='SOL')}</title>
      <circle r="10" fill="${m.side==='Buy'?green:red}" stroke="white" stroke-width="1.6"/>
      <text text-anchor="middle" y="4" style="fill:white;font-weight:800">${m.side[0]}</text></g>`)
  }
  svg.innerHTML=parts.join('')+'<g class="probe" pointer-events="none"></g>'
  const probe=svg.querySelector('.probe')
  const items=[...bars.map(p=>({...p,time:p.timestamp})),...markers].sort((a,b)=>a.time-b.time)
  const itemX=p=>x(p.side?markerTime(p.time):p.time)
  let current=items.length-1
  function inspect(i,active=true){
    current=i
    const p=items[i],px=itemX(p),py=y(p.price)
    probe.innerHTML=active?line(px,4,px,h-20,blue,'stroke-dasharray="3 3"')+line(0,py,right,py,blue,'stroke-dasharray="3 3"')+
      `<circle cx="${px}" cy="${py}" r="${p.side?12:5}" stroke="${blue}" stroke-width="2" fill="${p.side?'none':'white'}"/>`:''
    const stats=p.side&&unit==="SOL"?p.side+" · "+money(p.volume)+" SOL at "+money(p.price)+" SOL":candles&&!p.side&&p.high===p.low?money(p.close)+' '+unit+' · Single price':p.side?`${p.side} · ${money(p.volume)} at ${money(p.price)}`:candles?
      `O ${money(p.open)}   H ${money(p.high)}   L ${money(p.low)}   C ${money(p.close)}`:
      `${money(p.price)}   Vol ${money(p.volume)}`
    readout.textContent=stamp(p.time,false,unit==='SOL')+' · '+stamp(p.time,true,unit==='SOL')+'   '+stats
  }
  svg.onpointerdown=svg.onpointermove=e=>{
    const {left,top}=svg.getBoundingClientRect()
    const dist=p=>Math.hypot(itemX(p)-e.clientX+left,y(p.price)-e.clientY+top)
    const near=p=>p.side&&dist(p)<15?dist(p)-20:Math.abs(itemX(p)-e.clientX+left)
    inspect(items.reduce((j,p,i)=>near(p)<near(items[j])?i:j,0))
  }
  const bucket=item=>Math.floor(item.time/stepMs)*stepMs
  svg.onclick=onPick?()=>onPick(bucket(items[current])):null
  svg.onkeydown=e=>{
    if(e.key==='Enter'&&onPick){e.preventDefault();onPick(bucket(items[current]));return}
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
    e.preventDefault()
    inspect(e.key==='Home'?0:e.key==='End'?items.length-1:Math.min(items.length-1,Math.max(0,current+(e.key==='ArrowLeft'?-1:1))))
  }
  svg.onpointerleave=e=>{if(e.pointerType==='mouse')inspect(items.length-1,false)}
  svg.onblur=()=>inspect(items.length-1,false)
  if(toolkit){
    toolkit.individual=series.individual
    toolkit.toValue=(px,py)=>[axis?axis.timeAt((px-left)/(right-left)):start+(px-left)*duration/(right-left),high+pad-(py-top)*(high-low+2*pad)/(bottom-top)]
    toolkit.decorate({start,end:start+duration,x,y,posts:root.chartPosts||[],markers})
  }
  const selected=items.findIndex(p=>p.time===picked)
  inspect(selected>=0?selected:current,false)
}
