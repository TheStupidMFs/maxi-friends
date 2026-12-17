// Mono PCM, 16 kHz, 50 ms per frame. Browser echo cancellation runs upstream.
class MaxiMic extends AudioWorkletProcessor{
 constructor(){
  super()
  this.frame=new Int16Array(800)
  this.pos=this.phase=this.count=this.sum=0
 }
 process(inputs){
  const samples=inputs[0]?.[0]
  if(!samples)return true
  for(const x of samples){
   this.sum+=x;this.count++;this.phase+=16000
   if(this.phase>=sampleRate){
    this.phase-=sampleRate
    this.frame[this.pos++]=Math.max(-32767,Math.min(32767,Math.round(32767*this.sum/this.count)))
    this.sum=this.count=0
    if(this.pos===this.frame.length){
     this.port.postMessage(this.frame.buffer,[this.frame.buffer])
     this.frame=new Int16Array(800);this.pos=0
    }
   }
  }
  return true
 }
}
registerProcessor('maxi-mic',MaxiMic)
