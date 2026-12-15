// An original, locally synthesized instrumental. No external audio or autoplay.
export function radio(button,notice){
 let ac,timer
 function stop(){
  clearInterval(timer);ac?.close().catch(()=>{});ac=null
  button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Play MAXI FM')
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 addEventListener('pagehide',stop)
 button.onclick=async()=>{
  if(ac)return stop()
  try{
   const a=ac=new AudioContext()
   await a.resume()
   if(ac!==a)return
   const mix=a.createGain(),delay=a.createDelay(),feedback=a.createGain(),echo=a.createGain()
   mix.gain.value=.46;mix.connect(a.destination)
   delay.delayTime.value=.52;feedback.gain.value=.27;echo.gain.value=.27
   delay.connect(feedback).connect(delay);delay.connect(echo).connect(mix)
   const noise=a.createBuffer(1,a.sampleRate*.23,a.sampleRate),samples=noise.getChannelData(0)
   for(let j=0;j<samples.length;j++)samples[j]=Math.random()*2-1
   function voice(t,n,d,v,type='sine',fx=false){
    const o=a.createOscillator(),g=a.createGain()
    o.type=type;o.frequency.value=440*2**((n-69)/12)
    if(n===44)o.frequency.exponentialRampToValueAtTime(43,t+.12)
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+(d>1?.08:.008));g.gain.exponentialRampToValueAtTime(.0001,t+d)
    o.connect(g).connect(mix);if(fx)g.connect(delay)
    o.start(t);o.stop(t+d+.01)
   }
   function hat(t,snare){
    const src=a.createBufferSource(),g=a.createGain(),hp=a.createBiquadFilter()
    src.buffer=noise;hp.type='highpass';hp.frequency.value=snare?1650:8700
    g.gain.setValueAtTime(snare?.081:.031,t);g.gain.exponentialRampToValueAtTime(.0001,t+(snare?.19:.057))
    src.connect(hp).connect(g).connect(mix);src.start(t)
   }
   let next=a.currentTime+.05,i=0
   const chords=[[34,53,57,60,62],[33,52,55,60,64],[31,50,53,57,62],[29,48,52,55,57]]
   function pulse(){
    if(ac!==a)return
    if(next<a.currentTime)next=a.currentTime+.04
    while(next<a.currentTime+.32){
     const j=i%16,k=(i>>4)%4,ch=chords[k],t=next+(j%2?.022:0)
     if(j===0||j===10){
      for(const n of ch.slice(1))voice(t,n,j?1.4:2.74,.064,'triangle',true)
      voice(t,ch[0],j?1.25:2.12,.245)
     }
     if([0,7,10].includes(j))voice(t,44,.36,.31)
     if(j%2===0)hat(t,j===4||j===12)
     if([3,6,13].includes(j)&&i>=16)voice(t,12+ch[1+(i+k+(i>>6))%4],.91,.052,'sine',true)
     i++;next+=60/86/4
    }
   }
   pulse();timer=setInterval(pulse,120)
   button.setAttribute('aria-pressed','true');button.setAttribute('aria-label','Stop MAXI FM')
   notice('MAXI FM   /   Sunset Shift')
  }catch{stop();notice('Audio unavailable in this browser.')}
 }
}
