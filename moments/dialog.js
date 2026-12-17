export function modal(label){
 const d=document.createElement('dialog')
 d.className='mx-dialog'
 d.setAttribute('aria-label',label)
 d.innerHTML='<header><b></b><button aria-label="Close" autofocus>×</button></header><section></section>'
 d.querySelector('b').textContent=label
 d.querySelector('button').onclick=()=>d.close()
 document.body.append(d)
 const close=()=>d.close()
 const listeners=new AbortController()
 for(const event of ['pagehide','popstate','hashchange','storage'])window.addEventListener(event,e=>{
  if(event!=='storage'||!e.key||e.key==='maxi.employee.session.v1')close()
 },{signal:listeners.signal})
 d.addEventListener('close',()=>{listeners.abort();d.remove()})
 d.showModal()
 return d
}
