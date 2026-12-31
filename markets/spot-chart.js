import {mountChart} from './trading.js?v=night1'

// Only price history and public posts belong here. Trade access stays in tks.js.
export function mountSpot(node,data,state,key){
  const points=data.points.map(p=>({...p,close:p.price}))
  const stepMs=Number(data.stepMs)
  if(!(stepMs>0)||points.at(-1).timestamp-points[0].timestamp>5000*stepMs)return
  const root=document.createElement('div')
  root.className='cp desk-plot'
  root.dataset.assetKey=key
  root.innerHTML=`<div class="cp-plot">
            <output aria-live="off"></output>
            <div class="tv-box"><div class="tv-host" tabindex="0" aria-label="USD price chart. Use arrow keys to inspect prices."></div><div class="tv-layer"></div></div>
            <div class="tv-tools">
              <button data-tv="in" aria-label="Zoom in">+</button><button data-tv="out" aria-label="Zoom out">−</button><button data-tv="fit">Fit</button>
              <button data-tv="spacing">Compact</button><button data-tv="draw" aria-expanded="false">Draw</button>
              <button data-tv="level" hidden>Level</button><button data-tv="trend" hidden>Trend</button><button data-tv="undo" hidden>Undo</button>
              <button data-tv="posts" hidden>Posts</button>
            </div><div class="tv-note" role="status"></div><div class="tv-detail"></div>
            <div class="cp-empty" hidden></div>
          </div>
          <div class="tv-credit"><a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView Lightweight Charts&trade;</a> · Copyright (с) 2025 TradingView, Inc.</div>`
  const original=node.querySelector('.asset-chart')
  original.before(root)
  let update
  const paint=()=>update({points,range:data.range,stepMs,alignedPosts:true,markers:[],unit:'USD',
    candles:Boolean(data.hasCandles&&state.chartMode==='candles')})
  function refreshPosts(){
    root.chartPosts=(state.posts||[]).map(post=>{
      const time=Date.parse(String(post.createdAt).replace(' ','T').replace(/(\d\d:\d\d:\d\d)$/,'$1Z'))
      const point=points.findLast(p=>p.timestamp<=time)
      if(point&&time-point.timestamp<stepMs&&Number.isSafeInteger(Number(post.id)))
        return {...post,id:Number(post.id),time:point.timestamp}
    }).filter(Boolean)
    paint()
  }
  try{
    update=mountChart(root)
    refreshPosts()
  }catch(error){
    update?.destroy()
    root.remove()
    throw error
  }
  for(const el of node.querySelectorAll(':scope > :is(.asset-chart,.chart-dates,.mf-inspect,.mf-pins,small)'))el.remove()
  const buttons=node.querySelectorAll('[data-mode]')
  for(const button of buttons)button.onclick=()=>{
    state.chartMode=button.dataset.mode
    for(const option of buttons)option.setAttribute('aria-pressed',String(option===button))
    paint()
  }
  return {refreshPosts,destroy:update.destroy}
}
