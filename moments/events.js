const {esc:e}=window.MF
let audio,hide
document.addEventListener('click',()=>{
 try{
  if(localStorage.getItem('mf.clockSound')!=='yes'||!window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume().catch(()=>{})
 }catch{}
},{capture:true})
function play(){
 if(!audio||audio.state!=='running'||localStorage.getItem('mf.clockSound')!=='yes')return
 for(const [hz,offset] of [[659,0],[988,.09],[1318,.16]]){
  const t=audio.currentTime+offset,o=audio.createOscillator(),volume=audio.createGain()
  o.frequency.value=hz
  volume.gain.setValueAtTime(.0001,t)
  volume.gain.exponentialRampToValueAtTime(.04,t+.013)
  volume.gain.exponentialRampToValueAtTime(.0001,t+.46)
  o.connect(volume).connect(audio.destination)
  o.start(t);o.stop(t+.47)
 }
}
document.addEventListener('maxi:moment',({detail:{kind,text,peer,quiet,clock}})=>{
 if(document.hidden||kind==='Breaking'&&document.querySelector('dialog[open]'))return
 const receipt=kind==='Opening bell'&&clock
 if(receipt&&document.querySelector('.opening-shift[open]')){
  if(!quiet)play()
  return
 }
 const container=document.querySelector('dialog[open]')||document.body
 document.querySelector('.mx-toast')?.remove()
 const node=document.createElement('div')
 node.className='mx-toast'
 node.setAttribute('role','status')
 const icon=peer?`<div class="mx-pair"><b>You</b><b>${e(Array.from(peer)[0])}</b></div>`:
 kind==='Season badge'?'<img src="/seasons/cup.svg" width="98" height="68" alt="">':'<i aria-hidden="true" class="mi mi-saved"></i>'
 if(receipt){
  node.dataset.receipt=receipt.type
  node.innerHTML='<span class="mx-seal" aria-hidden="true"></span><div><small>'+e(receipt.title)+'</small><strong>'+e(receipt.extra||receipt.run)+'</strong>'+(receipt.extra?'<span>'+e(receipt.run)+'</span>':'')+'</div>'
 }else node.innerHTML=icon+'<div><small>'+e(kind)+'</small><strong>'+e(text)+'</strong></div>'
 container.append(node)
 clearTimeout(hide);hide=setTimeout(()=>node.remove(),3400)
 if(!quiet&&kind!=='Breaking')play()
})
