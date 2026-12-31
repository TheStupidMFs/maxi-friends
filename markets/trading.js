import {createChart,CandlestickSeries,LineSeries,HistogramSeries,CrosshairMode} from './vendor/lightweight-charts-5.4.0.mjs'
import {buckets,timeline} from './chart-data.js'
const darkTheme=()=>document.documentElement.dataset.maxiTheme==='dark'
function seriesColors(candles){
  const dark=darkTheme()
  if(!candles)return {color:dark?'#92b2ff':'#1847d5'}
  const upColor=dark?'#49dda9':'#006d52',downColor=dark?'#ff8494':'#bd2a44'
  return {upColor,downColor,wickUpColor:upColor,wickDownColor:downColor,priceLineColor:dark?'#2352b5':'#1847b8'}
}
const date=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC',hour12:false})
const number=p=>Number(p.toPrecision(6)).toLocaleString('en-US',{maximumFractionDigits:16})
export function mountChart(root){
  const area=root.querySelector('.cp-plot'),host=area.querySelector('.tv-host')
  const output=area.querySelector('output'),tools=area.querySelector('.tv-tools')
  const layer=area.querySelector('.tv-layer'),note=area.querySelector('.tv-note')
  const detail=area.querySelector('.tv-detail')
  const chart=createChart(host,{
    autoSize:true,layout:{fontSize:12,attributionLogo:true},
    crosshair:{mode:CrosshairMode.Normal},
    rightPriceScale:{borderColor:'#e6eaf0',scaleMargins:{top:.14,bottom:.26}},
    timeScale:{timeVisible:true,secondsVisible:false,borderColor:'#e6eaf0',minBarSpacing:.4,rightOffset:2},
    handleScroll:{vertTouchDrag:false,horzTouchDrag:true},handleScale:{pinch:true}
  })
  const scale=chart.timeScale()
  const volume=chart.addSeries(HistogramSeries,{priceScaleId:'volume',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false})
  volume.priceScale().applyOptions({scaleMargins:{top:.84,bottom:0}})
  let series,model,style,session,ticks=[],cursor,compact=true,posts=true,mode='',anchor,frame,lines=[],key
  function applyTheme(){
    const dark=darkTheme(),borderColor=dark?'#34465d':'#e6eaf0'
    chart.applyOptions({
      layout:{textColor:dark?'#b6c4d9':'#53627a',background:{type:'solid',color:dark?'#111c30':'#fff'}},
      grid:{vertLines:{color:dark?'#223146':'#f3f4f8'},horzLines:{color:dark?'#27374e':'#ebeff4'}},
      rightPriceScale:{borderColor},timeScale:{borderColor}
    })
    series?.applyOptions(seriesColors(style))
  }
  applyTheme()
  window.addEventListener('maxi:theme',applyTheme)
  const action=id=>tools.querySelector('[data-tv="'+id+'"]')
  function read(t){
    const p=model.byTime.get(t)
    if(!p)return
    cursor=t
    output.textContent=date(t*1000)+' UTC   '+(model.candles?
      ['open','high','low','close'].map(k=>k[0].toUpperCase()+' '+number(p[k])).join('   '):
      number(p.close)+' '+model.unit+(Number.isFinite(p.volume)?'   Vol '+number(p.volume):''))
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
  function paint(){
    frame=0
    if(!series||!ticks.length)return
    const width=scale.width(),height=host.clientHeight-scale.height()
    const frag=document.createDocumentFragment()
    function xy([t,p]){
      const sample=model.byTime.has(t/1000)?t:Math.floor(t/model.stepMs)*model.stepMs
      const x=scale.timeToCoordinate(sample/1000)
      const y=series.priceToCoordinate(p)
      return x==null||y==null?null:[x,y]
    }
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('width',width)
    svg.setAttribute('height',height)
    function draw(a,b){
      if(!a||!b)return
      const l=document.createElementNS(svg.namespaceURI,'line')
      for(const [k,v] of Object.entries({x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:'#7645c5','stroke-width':2}))l.setAttribute(k,v)
      svg.append(l)
    }
    for(const [a,b] of lines){
      if(b)draw(xy(a),xy(b))
      else{
        const y=series.priceToCoordinate(a[1])
        if(y!=null)draw([0,y],[width,y])
      }
    }
    if(anchor){const pt=xy(anchor);if(pt)draw([pt[0]-4,pt[1]],[pt[0]+4,pt[1]])}
    frag.append(svg)
    const occupied=[]
    function pin(t,rows,social){
      const x=scale.timeToCoordinate(t/1000)
      if(x==null||x<0||x>width)return
      const p=model.byTime.get(t/1000)
      if(!p)return
      const both=rows.some(r=>r.side!==rows[0].side),up=rows[0].side==='Buy'
      let y=social?16:series.priceToCoordinate(up?p.low:p.high)+(up?20:-20)
      const left=Math.max(14,Math.min(width-14,x))
      y=Math.min(height-18,Math.max(16,y))
      const overlaps=()=>occupied.some(([a,b])=>Math.abs(a-left)<27&&Math.abs(b-y)<26)
      while(overlaps()&&y<height-42)y+=26
      if(overlaps())return
      occupied.push([left,y])
      const btn=document.createElement('button')
      btn.className='tv-pin '+(social?'post':both?'mixed':up?'buy':'sell')
      btn.textContent=(social?'P':both?'':up?'B':'S')+(rows.length>1?rows.length:'')
      btn.style.left=left+'px'
      btn.style.top=y+'px'
      btn.title=rows.length+' '+(social?'Floor posts':'trades')+' · '+date(t)+' UTC'
      btn.setAttribute('aria-label',btn.title)
      btn.onclick=()=>{
        if(!social){model.pick?.(t);return}
        detail.replaceChildren()
        for(const post of rows){
          const a=document.createElement('a')
          a.href='/?post='+post.id+'&thread=1'
          a.textContent=post.author+' · '+post.body
          detail.append(a)
        }
        const close=document.createElement('button')
        close.textContent='Close'
        close.onclick=()=>detail.replaceChildren()
        detail.append(close)
      }
      frag.append(btn)
    }
    if(!mode){
      for(const [t,rows] of model.groups)pin(t,rows,false)
      if(posts)for(const [t,rows] of model.social)pin(t,rows,true)
    }
    layer.replaceChildren(frag)
  }
  function update(next){
    const {points,unit,stepMs,candles}=next
    const id=unit+':'+next.range+':'+stepMs+':'+compact+':'+(next.session||'')
    if(session!==id){
      anchor=null;mode='';detail.replaceChildren()
      key='mf.draw.1.'+root.dataset.assetKey+'.'+unit
      lines=[]
      try{lines=JSON.parse(localStorage.getItem(key)||'[]').filter(l=>Array.isArray(l)&&l.length>0&&l.length<=2&&l.every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite))).slice(-40)}catch{}
    }
    model={...next,byTime:new Map(points.map(p=>[p.timestamp/1000,p])),groups:buckets(next.markers,stepMs),social:buckets(root.chartPosts||[],next.alignedPosts?1:stepMs)}
    if(style!==candles){
      if(series)chart.removeSeries(series)
      style=candles
      series=chart.addSeries(candles?CandlestickSeries:LineSeries,{
        ...seriesColors(candles),lineWidth:2,borderVisible:false,
        priceFormat:{type:'custom',minMove:1e-14,formatter:number}
      })
    }
    ticks=timeline(points,stepMs,compact)
    series.setData(ticks)
    volume.setData(points.map(p=>({time:p.timestamp/1000,value:p.volume||0,color:p.close>=p.open?'#00856470':'#ce385070'})))
    if(session!==id){
      scale.applyOptions({timeVisible:stepMs<86400000})
      scale.fitContent()
      session=id
    }
    if(ticks.length)read(ticks.at(-1).time)
    else output.textContent=''
    action('posts').hidden=!model.social.size
    action('spacing').setAttribute('aria-pressed',String(compact))
    sync()
  }
  function sync(){
    for(const a of ['level','trend','posts'])action(a).setAttribute('aria-pressed',String(a==='posts'?posts:a===mode))
    layer.classList.toggle('drawing',!!mode)
    action('undo').disabled=!lines.length&&!anchor
    const activeGroups=[...model.groups.keys()].filter(t=>model.byTime.has(t/1000)).length
    note.textContent=mode?(mode==='level'?'Tap a price to draw a level.':anchor?'Tap the end of the trend line.':'Tap the start of the trend line.'):'Times in UTC · '+(compact?'Empty intervals skipped':'Full timeline')+(activeGroups?' · B buy · S sell · Number = trade count':model.groups.size?' · No matching candles for these trades':'')
    schedule()
  }
  function save(){
    lines=lines.slice(-40)
    try{localStorage.setItem(key,JSON.stringify(lines))}catch{}
  }
  tools.onclick=e=>{
    const a=e.target.dataset.tv
    if(!a||!model)return
    if(a==='spacing'){compact=!compact;update(model);return}
    if(a==='fit'){scale.fitContent();chart.priceScale('right').applyOptions({autoScale:true})}
    if(a==='in'||a==='out'){
      const r=scale.getVisibleLogicalRange()
      if(r){const mid=(r.from+r.to)/2,d=Math.max(1.5,(r.to-r.from)*(a==='in'?.32:.78));scale.setVisibleLogicalRange({from:mid-d,to:mid+d})}
    }
    if(a==='draw'){
      const open=action('level').hidden
      for(const name of ['level','trend','undo'])action(name).hidden=!open
      action('draw').setAttribute('aria-expanded',String(open))
      mode='';anchor=null
    }
    if(a==='level'||a==='trend'){mode=mode===a?'':a;anchor=null}
    if(a==='undo'){if(!anchor){lines.pop();save()}mode='';anchor=null}
    if(a==='posts'){posts=!posts;detail.replaceChildren()}
    sync()
  }
  // Some touch browsers dispatch a final tap when the second finger lifts.
  let multi=false
  host.addEventListener('touchstart',e=>{multi=e.touches.length>1},{passive:true,capture:true})
  host.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')multi=false},true)
  layer.addEventListener('click',e=>{
    if(!mode||!model||e.target!==layer)return
    const rect=host.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
    if(x>scale.width()||y>rect.height-scale.height())return
    const logical=scale.coordinateToLogical(x)
    const p=series.coordinateToPrice(y)
    if(!Number.isFinite(logical)||!Number.isFinite(p))return
    const pt=[ticks[Math.max(0,Math.min(ticks.length-1,Math.round(logical)))].time*1000,p]
    if(mode==='trend'&&!anchor)anchor=pt
    else{lines.push(anchor?[anchor,pt]:[pt]);save();mode='';anchor=null}
    sync()
  })
  chart.subscribeClick(e=>{
    if(multi||mode||!model||!e.point||!e.time)return
    if(model.groups.has(e.time*1000)||!model.tks)model.pick?.(e.time*1000)
  })
  chart.subscribeCrosshairMove(e=>{if(ticks.length)read(e.time||ticks.at(-1).time)})
  scale.subscribeVisibleLogicalRangeChange(schedule)
  const observer=new ResizeObserver(schedule)
  observer.observe(host)
  for(const ev of ['pointermove','wheel','pointerup','dblclick'])host.addEventListener(ev,schedule)
  host.onkeydown=e=>{
    if(!model)return
    if(e.key==='Enter')model.pick?.(cursor*1000)
    if(e.key==='Escape'){mode='';anchor=null;sync()}
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault()
      const times=[...model.byTime.keys()]
      read(times[times.indexOf(cursor)+(e.key==='ArrowLeft'?-1:1)]??cursor)
    }
  }
  update.destroy=()=>{
    window.removeEventListener('maxi:theme',applyTheme)
    observer.disconnect()
    for(const ev of ['pointermove','wheel','pointerup','dblclick'])host.removeEventListener(ev,schedule)
    scale.unsubscribeVisibleLogicalRangeChange(schedule)
    cancelAnimationFrame(frame)
    chart.remove()
  }
  return update
}
