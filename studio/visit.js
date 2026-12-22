// Approximate signed-in opens. Skip self views on the server and ignore repeat opens within a tab.
const seen=new Set()
export function visit(kind,target){
 const app=window.MF
 if(!app?.token?.()||navigator.globalPrivacyControl||navigator.doNotTrack==='1')return
 const key=kind+target
 if(seen.has(key))return
 seen.add(key)
 app.api('/desk/visit',{kind,target:Number(target)}).catch(()=>{})
}
