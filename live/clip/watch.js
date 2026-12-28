import {readClip,copyLink,readyClipLink} from '../share.js?v=branded1'
const embedded=window.self!==window.top
if(embedded&&new URLSearchParams(location.search).get('play')==='1'){const v=document.querySelector('video');v.muted=true;v.autoplay=true}
document.body.classList.toggle('embedded',embedded)
const video=document.querySelector('video'),note=document.querySelector('[role=status]'),host=document.querySelector('#host')
const id=new URLSearchParams(location.search).get('id')
const link='https://maxifriends.com/live/clip/?id='+id
const cut=readClip(link)
let shareLink=()=>link
document.querySelector('button').onclick=e=>copyLink(shareLink(),e.target,document.querySelector('#copied'))
const root='https://customer-ko2dihwrdhm1mxrf.cloudflarestream.com/'
let player,timer,attempts=0
function stop(message){
  clearTimeout(timer)
  player?.destroy()
  note.textContent=message
}
async function load(){
  if(!cut)return stop('Invalid clip link.')
  const r=await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/stream/clip?id='+id,{cache:'no-store'})
  if(r.status===410)return stop('This clip has expired or is no longer public.')
  if(r.status===404&&attempts++<2){timer=setTimeout(start,1600);return}
  if(!r.ok&&r.status!==404)return stop('Couldn’t load this clip. Refresh to retry.')
  const info=r.ok?await r.json():{}
  if(info.archive)shareLink=readyClipLink(link)
  if(info.tag){
    host.textContent=info.tag
    host.href='/people/'+info.id+'/'
    document.title=info.tag+' · '+cut.length+'s clip on Maxi Friends'
  }
  note.textContent=embedded?'':info.archive?'Available until '+new Date(info.expires).toLocaleString():info.state==='processing'||info.state==='saving'?'Saving a seven-day copy…':'Temporary clip · available while the original recording remains online.'
  if(!embedded&&['processing','saving'].includes(info.state)){
    let checks=0
    const refresh=async()=>{
      try{
        const next=await (await fetch('https://maxi-friends-beta.foolyonsol.workers.dev/stream/clip?id='+id)).json()
        if(next.archive)shareLink=readyClipLink(link)
        if(next.archive)note.textContent='Available until '+new Date(next.expires).toLocaleString()
        else if(next.state==='temporary')note.textContent='Temporary clip · available while the original recording remains online.'
        else if(++checks<6)timer=setTimeout(refresh,8000)
        else note.textContent='Seven-day copy pending. Refresh to check availability.'
      }catch{note.textContent='Could not confirm the saved copy.'}
    }
    timer=setTimeout(refresh,8000)
  }
  let signedKey
  if(r.ok){
    try{signedKey=(await (await import('../access.js?v=1')).access({id,temporary:!info.archive})).key}
    catch(e){return stop(e.message)}
  }
  const url=info.archive?root+signedKey+'/manifest/video.m3u8':root+(signedKey||cut.video)+'/manifest/clip.m3u8?time='+cut.start+'s&duration='+cut.length+'s'
  let failed=false
  function unavailable(){
    if(failed)return
    failed=true
    if(['processing','saving'].includes(info.state)&&attempts++<5){
      stop('Preparing clip…')
      timer=setTimeout(start,5000)
    }else stop('Clip unavailable. The recording may have expired.')
  }
  video.onerror=unavailable
  if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=url
  else{
    const {default:Hls}=await import('../vendor/hls-1.7.5.min.js')
    if(!Hls.isSupported())return stop('Open this link in a browser that supports video playback.')
    player=new Hls({capLevelToPlayerSize:true,maxBufferLength:10,autoStartLoad:!embedded||video.autoplay})
    player.on(Hls.Events.ERROR,(_,e)=>{if(e.fatal)unavailable()})
    if(embedded&&!video.autoplay)video.addEventListener('play',()=>player.startLoad(),{once:true})
    player.loadSource(url)
    player.attachMedia(video)
  }
}
function start(){load().catch(()=>stop('Couldn’t load the clip. Refresh to retry.'))}
start()
