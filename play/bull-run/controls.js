// Keep native pan, press-and-hold and double-tap handling off the racetrack.
// iOS can recognize its own gestures even with pointer capture and touch-action.
export function drivingControls(active,boost){
 const viewport=document.querySelector('meta[name=viewport]')
 const normal=viewport.content
 const $=id=>document.getElementById(id)
 const pointers=new Map()
 let axis=0
 const cancel=e=>{if(active()&&e.cancelable)e.preventDefault()}
 const options={passive:false,capture:true}
 for(const type of ['gesturestart','gesturechange','gestureend','dblclick','contextmenu'])
  document.addEventListener(type,cancel,options)
 const pads=['steer','drift','boost','dist']
 function set(el,id,x){
  if(!active())return
  let action=el.id
  if(action==='steer'){
   const b=el.getBoundingClientRect()
   action=x<b.left+b.width/2?-1:1
  }
  if(pointers.get(id)===action)return
  if(action==='boost')boost()
  pointers.delete(id)
  pointers.set(id,action)
 }
 function paint(){
  const held=[...pointers.values()]
  axis=held.filter(Number.isFinite).at(-1)||0
  for(let i=0;i<2;i++)$('steer').children[i].classList.toggle('on',axis===(i?1:-1))
  for(const id of ['drift','boost'])$(id).classList.toggle('on',held.includes(id))
 }
 for(const name of pads){
  const el=$(name)
  // Own the entire touch sequence, including quick releases between frames.
  for(const type of ['touchstart','touchmove','touchcancel','touchend']){
   el.addEventListener(type,e=>{
    if(!active())return
    cancel(e)
    for(const t of e.changedTouches){
     const id='t'+t.identifier
     if(type==='touchstart'||type==='touchmove'&&pointers.has(id))set(el,id,t.clientX)
     else pointers.delete(id)
    }
    paint()
   },options)
  }
  const nativeTouch=e=>e.pointerType==='touch'&&'TouchEvent' in window
  el.onpointerdown=e=>{
   if(!active()||nativeTouch(e))return
   cancel(e)
   el.setPointerCapture(e.pointerId)
   set(el,e.pointerId,e.clientX);paint()
  }
  el.onpointermove=e=>{
   if(!nativeTouch(e)&&pointers.has(e.pointerId)){set(el,e.pointerId,e.clientX);paint()}
  }
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{
   if(pointers.delete(e.pointerId))paint()
  }
 }
 // Also catch a second finger landing just beyond an edge of the buttons.
 for(const type of ['touchstart','touchmove'])document.addEventListener(type,e=>{
  if(e.touches.length>1)cancel(e)
 },options)
 const reset=()=>{pointers.clear();paint()}
 addEventListener('orientationchange',reset)
 return {
  reset,
  lock(on){
   reset()
   const content=on?normal+',maximum-scale=1,user-scalable=no':normal
   if(viewport.content!==content)viewport.content=content
   document.documentElement.classList.toggle('driving',on)
  },
  get steer(){return axis},
  held:id=>[...pointers.values()].includes(id)
 }
}
