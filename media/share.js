import {paint,code,image,sizes,looks} from './design.js'
import {clipPreviewURL} from '../live/share.js'
import {publicURL,shareURL,checkedPreview} from './links.js?v=cards2'
export {publicURL}
const css=`
:host{font:15px/1.4 Arial,sans-serif;color:#101936}*{box-sizing:border-box}
dialog{background:#fffdf6;color:inherit;width:min(920px,96vw);border:0;padding:0;max-height:92dvh;overflow:auto;border-radius:24px;box-shadow:0 25px 100px #0c16375c}
dialog::backdrop{background:#091233a8;backdrop-filter:blur(6px)}
header,footer,.row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
header{justify-content:space-between;padding:16px 22px;border-bottom:1px solid #deded9}
h2{margin:0;font-size:24px;letter-spacing:-1px}small{font:bold 11px Arial;color:#1641cb;letter-spacing:1.6px}
main{display:grid;grid-template-columns:1.5fr 1fr}
figure{margin:0;background:radial-gradient(#ced4e3 1px,transparent 1px) 0 0/16px 16px,#edf0f8;padding:22px;display:grid;place-items:center}
canvas{display:block;max-width:100%;max-height:50dvh;width:auto;height:auto;box-shadow:0 10px 24px #18265629}
section{padding:20px;display:grid;gap:14px;align-content:center}
button,input,textarea,a{font:inherit}input:not([type=checkbox]),textarea{display:block;width:100%;border:1px solid #c4cbdd;border-radius:12px;padding:10px;margin-top:6px;font:16px Arial;color:#122044;background:white}
label,summary,b{font-size:14px;font-weight:bold}input[type=checkbox]{width:18px;height:18px;vertical-align:middle;accent-color:#163dd0}
button,a{border:0;background:#ecf0fc;color:#122147;font-weight:bold;padding:10px 14px;min-height:44px;border-radius:12px;cursor:pointer;text-decoration:none}
button:hover{filter:brightness(.95)}button:disabled{opacity:.5;cursor:wait}.blue,button[aria-pressed=true]{background:#163fd0;color:white}.yellow{background:#ffdb38}
.row button{flex:1;font-size:13px;padding:7px 6px}.row{margin-top:6px;gap:5px}
footer{padding:16px 22px;border-top:1px solid #deded9}footer button{flex:auto}
output{display:block;font-weight:bold;padding:0 22px 14px;color:#1641cb;font-size:14px}
p{margin:0;color:#566180;font-size:13px}summary{cursor:pointer}details p{margin:8px 0} [hidden]{display:none!important}
@media(max-width:670px){main{grid-template-columns:1fr}figure{padding:13px}canvas{max-height:31dvh}section{padding:12px 16px;gap:10px}header,footer{padding:10px 16px}footer{position:sticky;bottom:0;background:#fffdf6;box-shadow:0 -4px 14px #1528640b}footer button{font-size:14px;padding:9px}h2{font-size:20px}}
`
const png=canvas=>new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Could not export.')),'image/png'))
let font
function loadFont(){
 if(!font)font=new FontFace('MaxiDisplay','url(/media/head.ttf)').load().then(f=>document.fonts.add(f)).catch(()=>{})
 return font
}
let current
export async function share(kind,id,extras={}){
 current?.close()
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
 document.body.append(host)
 root.innerHTML='<style>'+css+'</style><dialog aria-labelledby="title"><header><div><small>MAXI MEDIA</small><h2 id="title">Share '+kind+'</h2></div><button id="close" aria-label="Close">✕</button></header><main hidden><figure><canvas aria-label="Your share graphic"></canvas></figure><section><div><b>Format</b><div class="row" id="shape"></div></div><div><b>Style</b><div class="row" id="look"></div></div><label><input checked type="checkbox" id="code"> Include QR code</label><details><summary>Customize graphic</summary><label>Caption<textarea maxlength="180" rows="3"></textarea></label><button hidden id="skills">Use profile skills</button><label>Call to action<input id="cta" maxlength="30"></label><p>Edits only appear in the exported artwork.</p></details><div class="row"><button id="qr">Save QR</button><button id="video" hidden>Make video</button></div><a id="movie" hidden>Save video</a><details><summary>Share activity</summary><p id="counts"></p><p>Actions in this tab only. These are not audience views.</p></details><p id="note"></p></section></main><footer hidden><button id="copy">Copy link</button><button id="native" class="blue">Share link</button><button id="download" class="yellow">Save graphic</button><button id="file" hidden>Share image</button></footer><output role="status">Loading public preview…</output></dialog>'
 const $=s=>root.querySelector(s),dialog=$('dialog'),canvas=$('canvas'),say=s=>$('output').textContent=s
 current=dialog
 const controller=new AbortController(),links=new Set()
 let cancelVideo
 dialog.onclose=()=>{controller.abort();cancelVideo?.();for(const u of links)URL.revokeObjectURL(u);host.remove();if(current===dialog)current=null}
 $('#close').onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog&&e.composedPath()[0]===dialog)dialog.close()}
 dialog.showModal()
 let data
 const timer=setTimeout(()=>controller.abort(),8500)
 try{
  if(kind==='clip')data={url:await checkedPreview(clipPreviewURL(extras.url),extras.url),author:extras.author,label:'LIVE CLIP',headline:'Watch the replay',detail:extras.length+' seconds on MAXI Live',title:'MAXI Live · '+extras.author}
  else{
   const url=publicURL(kind,id)
   const r=await fetch(url+'/public.json',{credentials:'omit',cache:'no-store',signal:controller.signal})
   if(!r.ok)throw Error()
   data=await r.json()
   if(data.url!==url)throw Error()
   data.url=await checkedPreview(url,shareURL(kind,id),kind==='post'?id:undefined)
  }
 }catch{
  if(!dialog.open)return
  say('Preview unavailable. Check your connection and public visibility.')
  const link=extras.fallback
  if(link){
   const input=document.createElement('input')
   input.readOnly=true;input.value=link;input.setAttribute('aria-label','Original link')
   $('output').append(input);input.focus();input.select()
  }
  return
 }finally{clearTimeout(timer)}
 const {url,title}=data
 if(!dialog.open)return
 if(kind==='post'||kind==='profile'){
  const studio=document.createElement('a')
  studio.href=kind==='post'?'/studio/?post='+encodeURIComponent(id):'/studio/'
  studio.textContent=kind==='post'?'Create from this post':'Open My Brand'
  $('#note').after(studio)
 }
 const key='maxi.media.'+url
 function count(action){
  try{
   let record=JSON.parse(sessionStorage.getItem(key)||'{}')
   if(action){record[action]=(Number(record[action])||0)+1;sessionStorage.setItem(key,JSON.stringify(record))}
   $('#counts').textContent=['Copies','Shares','Exports'].map(k=>k+' '+(record[k]||0)).join(' · ')
  }catch{$('#counts').textContent='Storage unavailable.'}
 }
 count()
 function task(selector,fn){$(selector).onclick=async()=>{try{await fn()}catch(e){if(e.name!=='AbortError')say('Try saving the graphic or copying the link instead.')}}}
 task('#copy',async()=>{
  try{await navigator.clipboard.writeText(url);say('Link copied.');count('Copies')}
  catch{const i=document.createElement('input');i.readOnly=true;i.value=url;i.setAttribute('aria-label','Copy this address');$('output').replaceChildren(i);i.focus();i.select()}
 })
 $('#native').hidden=!navigator.share
 task('#native',async()=>{await navigator.share({title,url});count('Shares')})
 const fileName='MAXI-'+kind
 const href=b=>{const u=URL.createObjectURL(b);links.add(u);return u}
 function save(source,suffix){
  const a=document.createElement('a');a.download=fileName+suffix;a.href=source.toDataURL('image/png');root.append(a);a.click();a.remove();count('Exports');say('Download requested.')
 }
 $('footer').hidden=false;$('#download').hidden=true;say('Preparing artwork…')
 const [logo,avatar,photo,banner]=await Promise.all([image('/assets/maxi-wordmark.svg'),image(data.portrait||extras.portrait),image(data.image),image(data.banner),loadFont()])
 if(!dialog.open)return
 const art={logo,avatar,photo,banner,qr:code(url)}
 const opts={shape:'Square',look:'Electric',qr:true,caption:data.detail||'',cta:{post:'JOIN THE CONVERSATION',profile:'VIEW PROFILE',clip:'WATCH CLIP',community:'EXPLORE COMMUNITY'}[kind]}
 $('textarea').value=opts.caption;$('#cta').value=opts.cta
 let cached,version=0
 function update(){
  const v=++version
  opts.caption=$('textarea').value;opts.cta=$('#cta').value.toUpperCase();opts.qr=$('#code').checked
  opts.custom=opts.caption!==(data.detail||'')&&opts.caption!==data.skills
  $('#movie').hidden=true
  paint(canvas,data,art,opts)
  cached=null;$('#file').hidden=true
  if(navigator.canShare&&navigator.share)png(canvas).then(blob=>{
   if(version!==v)return
   cached=new File([blob],fileName+'.png',{type:'image/png'})
   $('#file').hidden=!navigator.canShare({files:[cached]})
  }).catch(()=>{})
  say(sizes[opts.shape].join(' × ')+' px · PNG')
 }
 for(const [k,choices] of [['shape',sizes],['look',looks]])for(const name of Object.keys(choices)){
  const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',name===opts[k])
  b.onclick=()=>{opts[k]=name;for(const other of b.parentNode.children)other.setAttribute('aria-pressed',other===b);update()}
  $('#'+k).append(b)
 }
 if(data.skills){
  const skills=$('#skills');skills.hidden=false
  skills.onclick=()=>{const active=$('textarea').value===data.skills;$('textarea').value=active?data.detail:data.skills;skills.textContent=active?'Use profile skills':'Use profile intro';update()}
 }
 for(const el of ['textarea','#cta','#code'])$(el).oninput=update
 $('#note').textContent=kind==='post'?'Copy or share the link to preview the original post. Save the graphic to share your edits.':kind==='clip'?'This clip link may expire. Video exports animate the card only.':'Copy the Maxi Friends link. Share the graphic separately for a custom preview.'
 task('#download',async()=>save(canvas,'-'+opts.shape+'.png'))
 task('#qr',async()=>save(art.qr,'-QR.png'))
 task('#file',async()=>{if(cached){await navigator.share({files:[cached]});count('Shares')}})
 if(canvas.captureStream&&window.MediaRecorder){
  const type=['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
  if(type){
   const button=$('#video');button.hidden=false
   task('#video',async()=>{
    button.disabled=true;button.textContent='Rendering…'
    const c=document.createElement('canvas'),parts=[],state={...opts},v=version
    paint(c,data,art,state)
    let stream
    try{
     stream=c.captureStream(24)
     const recorder=new MediaRecorder(stream,{mimeType:type})
     await new Promise((resolve,reject)=>{
      const stop=()=>{if(recorder.state==='recording')recorder.stop()}
      cancelVideo=stop
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
      recorder.onerror=reject;recorder.onstop=resolve;recorder.start()
      const start=performance.now()
      const tick=()=>{if(recorder.state!=='recording')return;const t=(performance.now()-start)/4000;paint(c,data,art,state,Math.min(t,1));if(t>=1)stop();else requestAnimationFrame(tick)}
      requestAnimationFrame(tick);setTimeout(stop,4900)
     })
     if(!dialog.open||v!==version)return
     if(!parts.length)throw Error()
     const a=$('#movie');a.href=href(new Blob(parts,{type}));a.download=fileName+'.'+type.slice(6);a.hidden=false;a.onclick=()=>count('Exports');say('Animated card ready. Tap Save video.')
    }finally{stream?.getTracks().forEach(t=>t.stop());button.disabled=false;button.textContent='Make video'}
   })
  }
 }
 $('main').hidden=$('#download').hidden=false;update()
}
