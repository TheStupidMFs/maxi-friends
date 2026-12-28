import {shareTools} from './share.js?v=gallery1'
import { modal } from '../moments/dialog.js'
const uid = (x) => /^[a-f0-9]{32}$/i.test(x)
export function source(channel) {
  if (
    !channel.isLive ||
    channel.enabled === false ||
    !uid(channel.uid) ||
    !/^[a-z0-9]+$/i.test(channel.customerCode || '') ||
    (channel.audience && channel.audience !== 'Everyone')
  )
    return null
  return 'https://customer-' + channel.customerCode + '.cloudflarestream.com'
}
function metadata(channel, headers) {
  const video = headers.get('stream-media-id'),
    offset = headers.get('preview-start-seconds')
  if (
    !source(channel) ||
    !uid(video) ||
    channel.uid === video ||
    !offset ||
    !Number.isFinite(+offset) ||
    +offset < 0
  )
    throw Error()
  return { video, offset: +offset, origin: source(channel) }
}
export function windowFor(channel,headers){
  const {video,offset,origin}=metadata(channel,headers)
  return {video,origin,edge:Math.floor(offset)+1}
}
export function rangeFor({ edge, video, origin, timing }, length, back) {
  if (
    ![edge, length, back].every(Number.isSafeInteger) ||
    length < 5 ||
    length > 60 ||
    back < 0 ||
    length + back > Math.min(edge, 300)
  )
    throw Error()
  const start = edge - length - back
  const name = 'MAXI-' + video.slice(0, 8) + '-' + start + '-' + length + '.mp4'
  const root = origin + '/' + video + '/',
    query = '?time=' + start + 's&duration=' + length + 's'
  return {
    name, timing, video, start,
    length,
    back,
    url: root + 'clip.mp4' + query + '&filename=' + name,
    manifest: root + 'manifest/clip.m3u8' + query,
  }
}

// A fixed interval in a single recording is shared by both playback and export.
// Never recalculate it during retries or switch to a different broadcast.
function request(url, signal, timeout, read) {
  const task = new AbortController()
  const stop = () => task.abort()
  if (signal.aborted) stop()
  signal.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(stop, timeout)
  return fetch(url, { cache: 'no-store', signal: task.signal, credentials: 'omit' })
    .then((r) => {
      if (!r.ok) {
        r.body?.cancel().catch(() => {})
        throw Object.assign(Error('Stream unavailable'), { status: r.status })
      }
      return read(r)
    })
    .finally(() => {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
    })
}

export async function fetchMovie(url, signal, retry) {
  for (let i = 0; i < 2; i++) {
    try {
      return await request(url, signal, 90000, async (r) => {
        const file = await r.blob()
        // Accept binary attachment responses but reject error pages and truncated files.
        const expected = Number(r.headers.get('content-length'))
        if (!file.size || (expected > 0 && expected !== file.size) || (await file.slice(4, 8).text()) !== 'ftyp')
          throw Error('Invalid MP4')
        return file.type === 'video/mp4' ? file : file.slice(0, file.size, 'video/mp4')
      })
    } catch (e) {
      if (signal.aborted || i || [400, 401, 403, 429].includes(e.status)) throw e
      retry()
      if (signal.aborted) throw e
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer)
          signal.removeEventListener('abort', done)
          resolve()
        }
        const timer = setTimeout(done, 1500)
        signal.addEventListener('abort', done, { once: true })
      })
      if (signal.aborted) throw e
    }
  }
}

// Stream a small preview independently from the full-resolution download.
// Both the preview player and any optional file share belong to this edit only.
function preview(panel, cut, signal, retry, channel) {
  const get = (s) => panel.querySelector(s)
  panel.innerHTML = `<video controls playsinline muted preload="auto" aria-label="Clip preview"></video>
  <small data-state role="status">Loading preview…</small>
  <div class="mx-actions"><a target="_blank" rel="noopener" referrerpolicy="origin">Download MP4</a></div>
  <small data-export role="status" style="display:none"></small>
  <button data-edit>Edit timing</button>`
  const video = get('video'),
    save = get('a'),
    state = get('[data-state]'),
    note = get('[data-export]')
  // Keep the browser's native attachment download available even on a slow connection.
  save.href = cut.url
  save.download = cut.name
  shareTools(panel,cut,channel,signal)
  let hls,
    local,
    loading,
    usingFile = false
  const timeout = setTimeout(fallback, 25000)
  function release() {
    clearTimeout(timeout)
    video.onerror = video.onloadeddata = video.onplaying = null
    hls?.destroy()
    hls = null
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
  signal.addEventListener(
    'abort',
    () => {
      release()
      if (local) URL.revokeObjectURL(local)
    },
    { once: true },
  )
  function setNote(text) {
    note.style.display = text ? 'block' : 'none'
    note.textContent = text
  }
  function attach(blob) {
    if (signal.aborted) return
    local = URL.createObjectURL(blob)
    save.href = local
    save.removeAttribute('target')
    setNote('')
  }
  function prepare() {
    if (loading) return loading
    setNote('Preparing the MP4…')
    loading = fetchMovie(cut.url, signal, () => setNote('The MP4 isn’t ready yet. Retrying the same moment…'))
      .then(attach)
      .catch((e) => {
        if (signal.aborted) return
        loading = null
        setNote(
          e.status === 429
            ? 'Too many clip requests. Give it a minute before trying again.'
            : [401, 403].includes(e.status)
              ? 'This recording is unavailable for export.'
              : 'Couldn’t prepare the file here. Try Download MP4 directly or retry this moment.',
        )
      })
    return loading
  }
  function loaded() {
    if (signal.aborted || !video.videoWidth) return
    clearTimeout(timeout)

    state.textContent =
      cut.length +
      's clip · ' +
      (cut.back ? cut.back + 's before ' : 'Ends at ') + (cut.timing==='player'?'your playback position':cut.timing==='estimate'?'estimated playback':'the live feed')
  }
  async function fallback() {
    if (usingFile || signal.aborted) return
    usingFile = true
    release()
    state.textContent = 'Switching to MP4 preview…'
    await prepare()
    if (signal.aborted) return
    function unavailable() {
      if (signal.aborted || video.hidden) return
      video.hidden = true
      video.style.display = 'none'
      state.textContent = 'Preview unavailable. Retry keeps this same moment.'
      const again = document.createElement('button')
      again.textContent = 'Retry preview'
      again.onclick = retry
      state.after(again)
    }
    if (!local) return unavailable()
    video.onloadeddata = video.onplaying = loaded
    video.onerror = unavailable
    video.src = local
    video.play().catch(() => {})
  }
  video.onloadeddata = video.onplaying = loaded
  video.onerror = fallback
  async function play() {
    if (
      video.canPlayType('application/vnd.apple.mpegurl') &&
      (!window.MediaSource || /Apple/.test(navigator.vendor))
    ) {
      video.src = cut.manifest
      video.play().catch(() => {})
      return
    }
    // Full hls.js includes the separate audio track used by Cloudflare.
    const { default: Hls } = await import('./vendor/hls-1.7.5.min.js')
    if (signal.aborted || usingFile) return
    if (!Hls.isSupported()) {
      if (!video.canPlayType('application/vnd.apple.mpegurl')) return fallback()
      video.src = cut.manifest
      video.play().catch(() => {})
      return
    }
    hls = new Hls({ capLevelToPlayerSize: true, startLevel: -1, maxBufferLength: 12, maxMaxBufferLength: 20 })
    hls.on(Hls.Events.ERROR, (_, info) => {
      if (info.fatal) fallback()
    })
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (!signal.aborted && !usingFile) video.play().catch(() => {})
    })
    hls.loadSource(cut.manifest)
    hls.attachMedia(video)
  }
  play().catch(fallback)
}

// Capture the displayed frame before waiting for a network request. A live
// encoder can be several segments ahead of the viewer, especially after pause.
const clocks=new WeakMap()
const keys=new WeakMap()
export async function trackPlayer(frame,channel){
  if(!frame?.isConnected||!source(channel))return
  const {access}=await import('./access.js?v=1')
  if(!frame.isConnected)return
  const waiting=document.createElement('div')
  waiting.id=frame.id
  waiting.setAttribute('role','status')
  waiting.style.cssText='color:white;background:#10192e;padding:16px;text-align:center'
  waiting.textContent='Checking playback…'
  frame.replaceWith(waiting)
  try{
    const grant=await access({input:channel.uid})
    if(!waiting.isConnected)return
    waiting.replaceWith(frame)
    keys.set(channel,grant)
    playAuthorized(frame,channel,grant)
  }catch(error){
    if(!waiting.isConnected)return
    waiting.textContent=error.message+' '
    const retry=document.createElement('button')
    retry.className='mf-action'
    retry.textContent='Retry'
    retry.onclick=()=>{waiting.replaceWith(frame);trackPlayer(frame,channel)}
    waiting.append(retry)
    if(/sign in/i.test(error.message)&&window.MF?.login){
      const login=document.createElement('button')
      login.className='mf-action';login.textContent='Sign in';login.onclick=()=>window.MF.login();waiting.append(login)
    }
  }
}
function playAuthorized(frame,channel,grant){
  if(!frame?.isConnected||!source(channel))return
  const video=document.createElement('video')
  video.id=frame.id
  video.title=frame.title
  video.controls=video.autoplay=video.muted=video.playsInline=true
  video.style.cssText='width:100%;height:100%;display:block;background:black;object-fit:contain'
  const url=source(channel)+'/'+grant.key+'/manifest/video.m3u8'
  frame.replaceWith(video)
  let hls,details,playing,closed=false
  let renew=setTimeout(refreshGrant,250000)
  async function refreshGrant(){
    if(!video.isConnected||closed)return
    try{
      const next=await (await import('./access.js?v=1')).access({input:channel.uid})
      if(!video.isConnected||closed)return
      if(hls&&grant.video===next.video){
        keys.set(channel,next)
        grant=next
        renew=setTimeout(refreshGrant,250000)
        return
      }
      const muted=video.muted,volume=video.volume,paused=video.paused
      release()
      video.replaceWith(frame)
      keys.set(channel,next)
      playAuthorized(frame,channel,next)
      const fresh=document.getElementById(frame.id)
      if(fresh?.tagName==='VIDEO'){fresh.muted=muted;fresh.volume=volume;if(paused)fresh.pause()}
    }catch{
      if(!closed&&video.isConnected){release();video.replaceWith(frame);trackPlayer(frame,channel)}
    }
  }
  const observer=new MutationObserver(()=>{if(!video.isConnected)release()})
  observer.observe(document.body,{childList:true,subtree:true})
  const timer=setTimeout(fallback,18000)
  function release(){
    closed=true
    clearTimeout(renew)
    observer.disconnect()
    clearTimeout(timer)
    video.onerror=null
    hls?.destroy()
    video.removeAttribute('src')
    video.load()
  }
  function fallback(){
    if(closed)return
    frame.src=source(channel)+'/'+grant.key+'/iframe?autoplay=true&muted=true'
    video.replaceWith(frame)
    release()
    setTimeout(()=>{if(frame.isConnected){frame.removeAttribute('src');trackPlayer(frame,channel)}},235000)
  }
  video.onerror=fallback
  video.onloadeddata=()=>clearTimeout(timer)
  clocks.set(video,()=>{
    const current=video.currentTime
    if(video.readyState<2)return null
    const start=video.getStartDate?.()?.getTime()
    const date=hls?.playingDate?.getTime()??(start+current*1000)
    const end=details?.edge??(video.seekable.length?video.seekable.end(video.seekable.length-1):NaN)
    const covers=f=>f&&current>=f.start&&current<f.start+f.duration
    const frag=covers(playing)?playing:details?.fragments?.find(covers)
    return {date,lag:Math.max(0,end-current),path:frag?.url?new URL(frag.url).pathname:null,
      within:frag?current-frag.start:null}
  })
  async function play(){
    if(video.canPlayType('application/vnd.apple.mpegurl')&&!window.MediaSource&&!window.ManagedMediaSource){
      video.src=url
    }else{
      const {default:Hls}=await import('./vendor/hls-1.7.5.min.js')
      if(closed)return
      if(!Hls.isSupported()){
        if(!video.canPlayType('application/vnd.apple.mpegurl'))return fallback()
        video.src=url
        return video.play().catch(()=>{})
      }
      hls=new Hls({capLevelToPlayerSize:true,backBufferLength:300,xhrSetup(xhr,path){
        const target=new URL(path)
        if(target.origin!==source(channel))return
        const parts=target.pathname.split('/')
        if(parts[1]?.split('.').length===3&&parts[1]!==grant.key){
          parts[1]=grant.key
          target.pathname=parts.join('/')
          xhr.open('GET',target.href,true)
        }
      }})
      hls.on(Hls.Events.FRAG_CHANGED,(_,data)=>{playing=data.frag})
      hls.on(Hls.Events.LEVEL_UPDATED,(_,data)=>{details=data.details})
      hls.on(Hls.Events.ERROR,(_,error)=>{if(error.fatal)fallback()})
      hls.loadSource(url)
      hls.attachMedia(video)
    }
    video.play().catch(()=>{})
  }
  play().catch(fallback)
}

// Cloudflare keeps segment numbers across adaptive video renditions.
function segmentKey(path){
  return path.replace(/(\/[a-f0-9]{32}\/video\/)\d+\/(seg_\d+\.mp4)$/i,'$1$2')
}
export function playbackWindow(channel,headers,playlist,clock,base=source(channel)){
  const {origin,video,offset}=metadata(channel,headers)
  let segment, matches=0
  let elapsed=0,stamp=NaN,matched,hasDates=false,length=0
  for(const line of playlist.split(/\r?\n/).map(s=>s.trim())){
    if(line.startsWith('#EXT-X-PROGRAM-DATE-TIME:'))stamp=Date.parse(line.slice(line.indexOf(':')+1))
    if(line.startsWith('#EXTINF:'))length=parseFloat(line.slice(8))
    if(!line||line.startsWith('#')||!(length>0&&Number.isFinite(length)))continue
    if(Number.isFinite(stamp)){
      hasDates=true
      const delta=(clock?.date-stamp)/1000
      if(delta>=0&&delta<length)matched=elapsed+delta
    }
    if(clock?.path&&segmentKey(new URL(line,base).pathname)===segmentKey(clock.path)){
      matches++
      if(clock.within>=0&&clock.within<length)segment=elapsed+clock.within
    }
    elapsed+=length
    stamp+=length*1000
    length=0
  }
  if(!elapsed||elapsed>330)throw Error('Invalid preview window')
  if(matched==null&&hasDates&&Number.isFinite(clock?.date))throw Error('Outside preview')
  if(matched==null&&matches===1)matched=segment
  if(matched==null&&clock?.path&&/\/seg_\d+\.mp4$/.test(clock.path))throw Error('Outside preview')
  const lag=Number.isFinite(clock?.lag)?clock.lag:0
  const position=matched??(elapsed-lag)
  if(position<0)throw Error('Outside preview')
  return {origin,video,edge:Math.floor(offset+position+1e-6),timing:matched!=null?'player':lag?'estimate':'live'}
}
export async function locate(channel,signal,clock){
  const root=source(channel)+'/'+(keys.get(channel)?.key||channel.uid)+'/manifest/video.m3u8?duration='
  const read=seconds=>request(root+seconds+'s',signal,12000,async r=>({headers:r.headers,body:await r.text(),url:r.url||root+seconds+'s'}))
  // The lookup only needs to contain the frame at tap. Export uses the full recording.
  let seconds=Math.min(300,Math.max(60,Math.ceil(clock?.lag||0)+30))
  let preview
  try{preview=await read(seconds)}
  catch(error){
    if(signal.aborted||error.status!==400)throw error
    const probe=await read(1)
    const first=metadata(channel,probe.headers)
    seconds=Math.max(1,Math.min(seconds-1,Math.floor(first.offset)))
    preview=seconds===1?probe:await read(seconds)
    if(metadata(channel,preview.headers).video!==first.video)throw Error('Recording changed')
  }
  const url=preview.url
  const {video}=metadata(channel,preview.headers)
  const recording=clock?.path?.match(/\/([a-f0-9]{32})\/video\//i)?.[1]
  if(recording&&recording!==video)throw Error('Recording changed')
  if(!preview.body.includes('#EXT-X-STREAM-INF'))
    return playbackWindow(channel,preview.headers,preview.body,clock,url)
  // A rendition can trail the live master. Keep the original tap and recording
  // while looking for the same fragment in another resolution.
  const variants=[...preview.body.matchAll(/#EXT-X-STREAM-INF:[^\n]*\n\s*([^#\s]+)/g)]
  if(!variants.length)throw Error('No rendition')
  for(const [,path] of variants.slice(0,2)){
    const media=new URL(path,url)
    if(media.protocol!=='https:'||!['.cloudflarestream.com','.videodelivery.net'].some(d=>media.hostname.endsWith(d)))throw Error('Unexpected rendition')
    try{
      const body=await request(media.href,signal,9000,r=>r.text())
      return playbackWindow(channel,preview.headers,body,clock,media.href)
    }catch(error){
      if(signal.aborted||[401,403,429].includes(error.status)||error.message==='Outside preview')throw error
    }
  }
  // The master still identifies the recording and its requested time range.
  const {origin,offset}=metadata(channel,preview.headers)
  const lag=Number.isFinite(clock?.lag)?clock.lag:0
  if(lag>seconds)throw Error('Outside preview')
  return {origin,video,edge:Math.floor(offset+seconds-lag),timing:clock?'estimate':'live'}
}


export function clip(channel,player) {
  if (!source(channel)) return
  const d = modal('Clip this moment'),
    panel = d.querySelector('section')
  d.classList.add('mx-clipper')
  let active
  function clear() {
    active?.abort()
    active = null
  }
  d.addEventListener('close', clear)
  async function begin() {
    clear()
    active = new AbortController()
    const { signal } = active
    panel.innerHTML = '<p role="status">Checking available footage…</p>'
    try {
      const shot = await locate(channel,signal,clocks.get(player)?.())
      if (signal.aborted) return
      if (shot.edge < 5) throw Error()
      editor(shot)
    } catch (error) {
      if (signal.aborted) return
      const reason=error.message==='Outside preview'?'That moment is outside the available footage. Return to live playback and try again.'
        :error.message==='Recording changed'?'The broadcast restarted. Refresh the player before clipping.'
        :error.status===429?'Too many clip requests. Wait a minute and try again.'
        :error.status===400?'The recording is still starting. Wait a few seconds and try again.'
        :'Couldn’t load the recording. Check your connection and try again.'
      panel.innerHTML = '<p role="status">'+reason+'</p><button>Try again</button>'
      panel.querySelector('button').onclick = begin
    }
  }
  function editor(shot) {
    const limit = Math.min(60, shot.edge)
    panel.innerHTML = `<div class="mx-live"><b>MAXI LIVE</b><span></span></div>
   <div class="mx-trim">
    <b>Clip length</b>
    <div class="mx-cut">${[15, 30, 60].map((n) => `<button data-sec="${n}" ${n > limit ? 'disabled' : ''}>${n}s</button>`).join('')}</div>
    <div class="mx-range" aria-live="polite"></div>
    <details><summary>Fine-tune timing</summary>
     <label>Length <output></output><input id="mx-length" type="range" min="5" max="${limit}" value="${Math.min(limit, 30)}"></label>
     <label>Move clip earlier <output></output><input id="mx-back" type="range" min="0" value="0"></label>
     <small>Adjust the end point or capture the current moment again.</small>
     <button data-now>Capture again</button>
    </details>
    <div class="mx-actions"><button data-make>Preview clip</button></div>
   </div>
   <div class="mx-result" role="status"></div>`
    const get = (s) => panel.querySelector(s),
      len = get('#mx-length'),
      back = get('#mx-back'),
      result = get('.mx-result')
    const trim = get('.mx-trim'),
      make = get('[data-make]'),
      range = get('.mx-range')
    get('.mx-live span').textContent = channel.displayName
    const time = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
    const update = () => {
      clear()
      result.replaceChildren()
      make.disabled = false
      make.textContent = 'Preview clip'
      back.max = Math.min(300, shot.edge) - Number(len.value)
      back.disabled = +back.max === 0
      for (const el of [len, back]) {
        el.previousElementSibling.value = el.value + 's'
        el.setAttribute('aria-valuetext', el.value + ' seconds')
      }
      const anchor=shot.timing==='player'?'your playback':shot.timing==='estimate'?'estimated playback':'the live feed'
      range.textContent = len.value+'s ending '+(+back.value?time(+back.value)+' before ':'at ')+anchor+' · '+time((shot.edge-back.value-len.value))+' to '+time(shot.edge-back.value)
      for (const b of panel.querySelectorAll('[data-sec]'))
        b.setAttribute('aria-pressed', b.dataset.sec === len.value)
    }
    len.oninput = back.oninput = update
    for (const b of panel.querySelectorAll('[data-sec]'))
      b.onclick = () => {
        len.value = b.dataset.sec
        update()
      }
    get('[data-now]').onclick = begin
    update()
    function show() {
      clear()
      active = new AbortController()
      const cut = rangeFor(shot, +len.value, +back.value)
      const key=keys.get(channel)
      if(key&&key.video===cut.video){
        for(const field of ['url','manifest'])cut[field]=cut[field].replace('/'+cut.video+'/', '/'+key.key+'/')
      }
      trim.hidden = true
      d.querySelector('header b').textContent = 'Clip preview'
      preview(result, cut, active.signal, show,channel)
      get('[data-edit]').onclick = () => {
        d.querySelector('header b').textContent = 'Clip this moment'
        trim.hidden = false
        update()
        make.focus()
      }
      d.scrollTop = 0
      get('video').focus({ preventScroll: true })
    }
    make.onclick = show
  }
  begin()
}
