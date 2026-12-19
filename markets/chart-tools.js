const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>0&&Math.abs(p[1])<1e12

export function aggregate(points,step){
  const rows=[]
  for(const p of points){
    const timestamp=Math.floor(p.timestamp/step)*step
    let row=rows.at(-1)
    if(row?.timestamp!==timestamp){
      row={...p,timestamp,volume:0}
      rows.push(row)
    }
    row.high=Math.max(row.high,p.high)
    row.low=Math.min(row.low,p.low)
    row.price=row.close=p.close
    row.volume+=p.volume||0
  }
  return rows
}

export function windowFor(full,span,start,points){
  const left=clamp(start,0,full-span)
  if(!points.length||points.some(t=>t>=left&&t<=left+span))return left
  // Keep at least one observed price in view when zooming across an empty interval.
  const center=left+span/2
  const near=points.reduce((a,t)=>Math.abs(a-center)<Math.abs(t-center)?a:t)
  return clamp(near-span/2,0,full-span)
}

export function postTime(raw){
  if(typeof raw==='number')return raw
  return Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw)?raw.replace(' ','T')+'Z':raw)
}

// Project timestamps onto observed bars. Keep an inverse for saved drawings.
export function candleAxis(rows,step,ratio,offset){
  const n=rows.length,span=n/ratio,first=offset*n
  const times=rows.map(r=>r.timestamp)
  function position(t){
    let lo=0,hi=n
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(times[mid]<=t)lo=mid+1
      else hi=mid
    }
    const i=lo-1
    if(i<0)return (t-times[0])/step
    return i+(t-times[i])/(i+1<n?times[i+1]-times[i]:step)
  }
  function timeAt(f){
    const index=first+span*f-.5
    const i=clamp(Math.floor(index),0,n-1)
    return times[i]+(index-i)*(i+1<n?times[i+1]-times[i]:step)
  }
  const visible=rows.slice(Math.max(0,Math.ceil(first-.5)),Math.floor(first+span-.5)+1)
  return {visible,span,timeAt,fraction:t=>(position(t)+.5-first)/span}
}

const instances=new WeakMap()
export function controls(node,svg,unit){
  if(instances.has(node))return instances.get(node)
  const key='mf.draw.1.'+node.closest('[data-asset-key]').dataset.assetKey+'.'+unit
  const bar=document.createElement('div')
  bar.className='chart-kit'
  bar.innerHTML=`<div class="kit-buttons">
    <button data-act="in" aria-label="Zoom in">+</button><button data-act="out" aria-label="Zoom out">−</button>
    <button data-act="reset">Fit</button>
    <button data-act="spacing" aria-pressed="true" title="Skip intervals without candles">Compact</button>
    <button data-act="tools" aria-expanded="false">Draw</button>
    <button data-act="level" aria-pressed="false">Level</button>
    <button data-act="trend" aria-pressed="false">Trend</button>
    <button data-act="undo">Undo</button>
    <button data-act="posts" aria-pressed="true">Posts</button>
    <button data-act="wallets" aria-pressed="false">Trades</button>
  </div><div class="kit-help" role="status"></div>`
  node.append(bar)
  const pins=document.createElement('div'),detail=document.createElement('div')
  pins.className='kit-pins'
  detail.className='kit-detail'
  bar.before(pins,detail)
  const button=name=>bar.querySelector('[data-act="'+name+'"]')
  const toggles=['level','trend','undo']
  const setTools=open=>{
    button('tools').setAttribute('aria-expanded',String(open))
    for(const a of toggles)button(a).hidden=!open
  }
  setTools(false)
  const touches=new Map()
  let lines=[],mode='',anchor=null,drag=null,skip=false,popup=null
  try{lines=JSON.parse(localStorage.getItem(key)||'[]').filter(r=>Array.isArray(r)&&[1,2].includes(r.length)&&r.every(valid)).slice(-40)}catch{}
  function save(){
    lines=lines.slice(-40)
    try{localStorage.setItem(key,JSON.stringify(lines))}catch{}
  }
  const s={compact:true,ratio:1,offset:0,posts:true,wallets:false}
  instances.set(node,s)
  function zoom(ratio,pivot=.5,shift=0){
    const next=clamp(ratio,1,s.maxZoom)
    s.offset=clamp(s.offset+pivot*(1/s.ratio-1/next)-shift/next,0,1-1/next)
    s.ratio=next
    s.render()
  }
  bar.onclick=e=>{
    const a=e.target.dataset.act
    if(!a)return
    if(a==='in'||a==='out'||a==='reset')return zoom(a==='reset'?1:s.ratio*(a==='in'?2:.5))
    if(a==='spacing')s.compact=!s.compact
    if(a==='tools'){setTools(button(a).getAttribute('aria-expanded')!=='true');mode='';anchor=null}
    if(a==='level'||a==='trend'){mode=mode===a?'':a;anchor=null}
    if(a==='undo'){if(!anchor){lines.pop();save()}mode='';anchor=null}
    if(a==='posts'||a==='wallets'){
      s[a]=!s[a]
      popup=null
      if(a==='wallets'&&s.wallets)node.dispatchEvent(new CustomEvent('chart-trades',{bubbles:true}))
    }
    s.render()
  }
  function point(e){
    const r=svg.getBoundingClientRect()
    return {x:e.clientX-r.left,y:e.clientY-r.top}
  }
  function center(){
    const [a,b]=touches.values()
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,d:1}
  }
  svg.addEventListener('pointerdown',e=>{
    if(e.button!==0||touches.size>1)return
    touches.set(e.pointerId,point(e))
    svg.setPointerCapture(e.pointerId)
    drag=center()
    skip=touches.size>1
  })
  svg.addEventListener('pointermove',e=>{
    if(!touches.has(e.pointerId))return
    touches.set(e.pointerId,point(e))
    const c=center(),dx=c.x-drag.x
    if(!skip&&Math.hypot(dx,c.y-drag.y)<5)return
    skip=true
    zoom(s.ratio*c.d/drag.d,clamp((drag.x-s.left)/s.width,0,1),dx/s.width)
    drag=c
  })
  function release(e){
    touches.delete(e.pointerId)
    if(touches.size)drag=center()
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(ev,release)
  svg.addEventListener('wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey)return
    e.preventDefault()
    zoom(s.ratio*Math.exp(-e.deltaY*.008),clamp((point(e).x-s.left)/s.width,0,1))
  },{passive:false})
  svg.addEventListener('click',e=>{
    if(!skip&&!mode)return
    e.stopImmediatePropagation()
    if(skip)return
    const p=point(e)
    if(!s.toValue||p.y<s.top||p.y>s.bottom||p.x>s.left+s.width)return
    const value=s.toValue(p.x,p.y)
    if(mode==='trend'&&!anchor)anchor=value
    else{
      lines.push(anchor?[anchor,value]:[value])
      save()
      mode=''
      anchor=null
    }
    s.render()
  },true)
  svg.addEventListener('keydown',e=>{
    if(e.key==='Escape'){anchor=null;mode='';s.render()}
    if(e.key==='+'||e.key==='-')zoom(s.ratio*(e.key==='+'?2:.5))
    if(e.shiftKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation()
      zoom(s.ratio,.5,e.key==='ArrowLeft'?.2:-.2)
    }
  },true)
  s.decorate=({start,end,x,y,posts,markers})=>{
    button('undo').disabled=!lines.length&&!anchor
    button('out').disabled=button('reset').disabled=s.ratio<=1
    button('in').disabled=s.ratio>=s.maxZoom
    for(const n of ['level','trend','posts','wallets'])button(n).setAttribute('aria-pressed',String(mode===n||!!s[n]))
    button('spacing').hidden=!s.candles
    button('spacing').setAttribute('aria-pressed',String(s.compact))
    const help=bar.querySelector('.kit-help')
    help.textContent=mode?(anchor?'Choose the trend endpoint.':mode==='level'?'Tap a price to draw a horizontal level.':'Tap two points to draw a trend line.')+' Saved on this device.':
      s.ratio>1?s.ratio.toFixed(1)+'× · Drag to pan. Fit restores the full range.':'Pinch or use + to zoom. Drag when zoomed.'
    if(s.candles&&!mode)help.textContent=(s.compact?'Compact skips intervals without candles. ':'Full timeline shows gaps. ')+help.textContent
    if(s.wallets&&!s.individual)help.textContent+=' '+markers.length+' trade markers in view.'
    const clipId='drawing-'+unit
    const art=lines.map(([a,b])=>b?
      `<line x1="${x(a[0])}" y1="${y(a[1])}" x2="${x(b[0])}" y2="${y(b[1])}"/>`:
      `<line x1="${s.left}" x2="${s.left+s.width}" y1="${y(a[1])}" y2="${y(a[1])}" stroke-dasharray="7 3"/>`).join('')
    svg.insertAdjacentHTML('beforeend',`<defs><clipPath id="${clipId}"><rect x="${s.left}" y="${s.top}" width="${s.width}" height="${s.bottom-s.top}"/></clipPath></defs>
      <g pointer-events="none" stroke="#8b45db" stroke-width="2.2" clip-path="url(#${clipId})">${art}${anchor?`<circle cx="${x(anchor[0])}" cy="${y(anchor[1])}" r="5" fill="white"/>`:''}</g>`)
    const groups=[]
    const shown=posts.filter(p=>p.time>=start&&p.time<=end).sort((a,b)=>a.time-b.time)
    button('wallets').hidden=!!s.individual
    button('posts').hidden=!posts.length
    button('posts').textContent='Posts · '+shown.length
    pins.replaceChildren()
    detail.replaceChildren()
    pins.hidden=!s.posts||!shown.length
    if(pins.hidden)return
    for(const post of shown){
      const prev=groups.at(-1)
      if(!prev||x(post.time)-x(prev[0].time)>36)groups.push([post])
      else prev.push(post)
    }
    for(const group of groups){
      const b=document.createElement('button')
      b.type='button'
      b.style.left=x(group[0].time)+'px'
      b.textContent=group.length>1?String(group.length):'P'
      b.setAttribute('aria-label','View Floor posts near '+new Date(group[0].time).toLocaleString())
      b.onclick=()=>{popup=popup===group[0].id?null:group[0].id;s.render()}
      pins.append(b)
      if(popup!==group[0].id)continue
      const note=document.createElement('small')
      note.textContent='Floor mentions · Tickers can refer to different tokens.'
      detail.append(note)
      for(const post of group){
        const link=document.createElement('a')
        link.href='/?post='+post.id+'&thread=1'
        link.textContent=post.author+' · '+new Date(post.time).toLocaleString()+' — '+post.body
        detail.append(link)
      }
    }
  }
  return s
}
