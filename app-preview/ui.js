export function mount(sections,key,exit){
 const html=document.documentElement
 const host=document.createElement('div')
 host.id='mf-pilot'
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`<link rel="stylesheet" href="/app-preview/panel.css?v=2">
 <nav aria-label="Private preview shortcuts" hidden>
 <button id="open" aria-haspopup="dialog"><b><svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0L10 6L16 8L10 10L8 16L6 10L0 8L6 6Z"/></svg></b> Preview</button><div id="rail"></div></nav>
 <dialog aria-labelledby="pilot-title"><header><div><small>PRIVATE PREVIEW</small><h2 id="pilot-title">Your shortcuts</h2></div><button id="close" aria-label="Close shortcuts">×</button></header>
 <section><p id="warning">You’re on the live site. Posts and payments are real.</p>
 <div id="local" aria-label="On this page"></div>
 <div id="guide"></div>
 <input type="search" placeholder="Find a page or tool" aria-label="Find a page or tool">
 <div id="list"></div><p role="status"></p>
 <details><summary>Display &amp; device</summary>
 <label><input type="checkbox"> Reduce motion and feed images</label>
 <p id="device"></p><a href="/app-preview/">Home screen setup</a>
 <p>Open the setup page, then choose Add to Home Screen in your browser menu if available. Sign in again if prompted. Notifications stay off.</p></details>
 <button id="exit">Exit preview &amp; clear shortcuts</button></section></dialog>`
 const $=s=>root.querySelector(s), modal=$('dialog'), search=$('[type=search]')
 const sheet=$('link')
 function show(){ $('nav').hidden=false }
 sheet.onload=show
 sheet.onerror=()=>{
  const fallback=makeStyle()
  root.prepend(fallback)
  show()
 }
 function makeStyle(){
  const style=document.createElement('style')
  style.textContent=':host{display:block}nav{padding:8px}button,a{display:inline-block;padding:12px;color:#143fcc}dialog{max-width:90vw;max-height:75vh;overflow:auto}input{font-size:16px}'
  return style
 }
 if(sheet.sheet)show()
 const style=document.createElement('link')
 style.rel='stylesheet';style.href='/app-preview/pages.css?v=2';document.head.append(style)
 html.classList.add('mf-pilot')
 const abort=new AbortController()
 const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:abort.signal})
 const map=new Map(sections.flatMap(([, ...items])=>items).filter(([,url])=>/^\/[a-z0-9/?=#&_-]*$/i.test(url)&&!url.includes('//')))
 const read=suffix=>(sessionStorage.getItem(key+suffix)||'').split('|').filter(Boolean)
 const pins=new Set(read('.pins').filter(k=>map.has(k)).slice(0,3))
 const done=new Set(read('.guide'))
 function make(parent,tag,text,props={}){
  const n=document.createElement(tag);Object.assign(n,{textContent:text},props);parent.append(n);return n
 }
 function jump(parent,label){
  if(map.has(label))return make(parent,'a',label,{href:map.get(label)})
 }
 function guide(){
  const box=$('#guide');box.replaceChildren()
  const steps=[['My profile','Check your name and profile'],['Watchlist','Find a coin and try the star'],['Meet people','Explore people by interest']]
  const next=steps.find(([name])=>!done.has(name))
  if(!next||done.has('skip'))return
  make(box,'small','QUICK TOUR  ·  '+(1+steps.indexOf(next))+' / 3')
  make(box,'strong',next[1])
  const row=make(box,'div','')
  jump(row,next[0])
  for(const [label,id] of [['Done',next[0]],['Skip tour','skip']])make(row,'button',label,{onclick(){done.add(id);sessionStorage.setItem(key+'.guide',[...done].join('|'));guide()}})
 }
 const paths=[
  [/^\/markets/,['Watchlist','MAXI Desk','Market intelligence'],['Find coin','#market-search'],['Chart','.cp-controls']],
  [/^\/c\//,['Watchlist','Explore coins'],['Chart','#market'],['Updates','#feed'],['About','#about']],
  [/^\/desk/,['Watchlist','Explore coins'],['My tools','#board']],
  [/^\/live/,['Creator Studio'],['On air','#stage'],['Channels','#find-channel'],['Clips','#clips']],
  [/^\/creator-studio/,['Watch live','Channel guide'],['Access','#access-panel']],
  [/^\/district/,['Meet people','Find work','Handshakes']],
  [/^\/profile/,['Membership','Inbox','Account deletion'],['Showcase','.ps-hub']],
  [/^\/(inbox|alerts)/,['Inbox','Notifications','Help & reports']],
  [/^\/membership/,['My profile','Billing','Help & reports']],
  [/^\/$/,['Inbox','Notifications','My profile'],['Write','.floor-composer textarea']],
  [/.*/,['Floor','My profile','MAXI Desk']]
 ]
 function rail(){
  const row=$('#rail');row.replaceChildren()
  if(!navigator.onLine)make(row,'strong','Offline · reconnect before saving')
  const [,links,...local]=paths.find(([re])=>re.test(location.pathname))
  const tools=$('#local');tools.replaceChildren()
  for(const [name,selector] of local){
   const target=document.querySelector(selector)
   if(!target||!target.getClientRects().length)continue
   make(tools,'button',name,{onclick(){
    modal.close()
    const current=document.querySelector(selector)
    if(!current)return
    current.scrollIntoView({block:'center'})
    if(current.matches('input,textarea'))current.focus({preventScroll:true})
   }})
  }
  const here=location.pathname.replace(/\/$/,'')+location.search+location.hash
  const visible=labels=>[...labels].filter(label=>map.has(label)&&map.get(label).replace(/\/$/,'')!==here)
  const saved=visible(pins)
  for(const label of saved.length?saved:visible(links).slice(0,2))jump(row,label)
 }
 function draw(){
  const list=$('#list');list.replaceChildren()
  const term=search.value.trim().toLowerCase()
  $('#guide').hidden=!!term;$('#local').hidden=!!term
  for(const [section,...items] of sections){
   const found=items.filter(([label])=>map.has(label)&&(section+' '+label).toLowerCase().includes(term))
   if(!found.length)continue
   make(list,'h3',section)
   for(const [label] of found){
    const row=make(list,'div','')
    jump(row,label)
    const b=make(row,'button',pins.has(label)?'Pinned':'Pin')
    b.setAttribute('aria-label','Pin '+label)
    b.setAttribute('aria-pressed',String(pins.has(label)))
    b.onclick=()=>{
     if(pins.has(label))pins.delete(label)
     else if(pins.size===3){$('[role=status]').textContent='Unpin a shortcut first. You can keep three.';return}
     else pins.add(label)
     sessionStorage.setItem(key+'.pins',[...pins].join('|'))
     b.textContent=pins.has(label)?'Pinned':'Pin';b.setAttribute('aria-pressed',String(pins.has(label)))
     rail();$('[role=status]').textContent=pins.size+' of 3 pinned in this tab'
    }
   }
  }
  $('[role=status]').textContent=list.children.length?'Pin up to three shortcuts for this tab.':'No matching tools. Try “Live” or “Desk”.'
 }
 search.oninput=draw
 const quiet=$('[type=checkbox]')
 quiet.checked=sessionStorage.getItem(key+'.quiet')==='1'
 quiet.onchange=()=>{html.classList.toggle('mf-quiet',quiet.checked);sessionStorage.setItem(key+'.quiet',quiet.checked?'1':'0')}
 quiet.onchange()
 $('#device').textContent=(matchMedia('(display-mode: standalone)').matches||navigator.standalone?'Home screen':'Browser')+' · '+('PushManager' in window&&'Notification' in window&&'serviceWorker' in navigator?'Push APIs detected':'Push unavailable in this window')+'. No permission requested.'
 $('#open').onclick=()=>{search.value='';rail();guide();draw();modal.showModal();$('#close').focus()}
 $('#close').onclick=()=>modal.close()
 $('#exit').onclick=()=>{modal.close();exit()}
 function dirty(){return [...document.querySelectorAll('.floor-composer textarea,.ft-entry textarea,.mx-composer textarea,dialog[open] textarea')].some(n=>n.value.trim()&&n.getClientRects().length)}
 function warn(e){if(dirty()){e.preventDefault();e.returnValue=true}}
 on(window,'beforeunload',warn)
 on(window,'resize',()=>{last='';place()})
 on(window,'online',rail);on(window,'offline',rail)
 let last='',frame
 function place(){
  const dest=document.querySelector('.floor-main,.markets-shell,.live-shell,.studio-shell,#desk,#membership,main.hub,.profile-page,.mx-page,#welcome')||document.querySelector('main')||document.querySelector('#root')||document.body
  const floor=dest.matches('.floor-main')
  if(floor)host.style.order='-100'
  else host.style.removeProperty('order')
  if(host.parentNode!==dest||(floor&&dest.querySelector(':scope > .bell')?.compareDocumentPosition(host)&Node.DOCUMENT_POSITION_FOLLOWING))dest.prepend(host)
  const state=location.href+':'+[...document.querySelectorAll('.floor-composer textarea,.cp-controls,#market,#feed,#about,.ps-hub,#find-channel,#board,#clips,#stage,#market-search,#access-panel')].filter(n=>n.getClientRects().length).map(n=>n.id||n.className).join(',')
  if(state!==last){last=state;rail()}
 }
 const observer=new MutationObserver(records=>{
  if(host.isConnected&&records.every(r=>r.target.closest?.('.floor-post,.market-tape,.live-chat,video,canvas,.mf-menu')))return
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;place()})})
 observer.observe(document.body,{subtree:true,childList:true})
 on(window,'hashchange',place);on(window,'popstate',place)
 place()
 return ()=>{observer.disconnect();cancelAnimationFrame(frame);abort.abort();modal.close();host.remove();style.remove();html.classList.remove('mf-pilot','mf-quiet')}
}
