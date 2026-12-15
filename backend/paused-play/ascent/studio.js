import {selection,earned,finds,found,cleared,furniture} from './collection.js?v=peak13'
const $=id=>document.getElementById(id)
const names={desk:'Table',rug:'Textiles',lights:'Lights',relic:'Left shelf',trophy:'Right shelf'}
export function displayName(host,stages){
 return [host.relic&&finds[host.relic][0],host.trophy&&stages[host.trophy-1]+' trophy'].filter(Boolean).join(' · ')
}
export function collectionLog(p,stages){
 const n=cleared(p)
 return '<details class="collectionLog"><summary>Collection · '+found(p)+'/'+(finds.length-1)+' finds · '+n+'/21 trophies</summary><p>Display your finds and trophies inside a cabin. Your collection lasts for this climb.</p>'+
  finds.slice(1).map(([name,how,test])=>'<p><b>'+(test(p)?'✓ ':'')+name+'</b><br>'+how+'</p>').join('')+
  '<small>Regional trophies</small><p>'+stages.slice(0,n).join(' · ')+(n<21?'<br>Next · '+stages[n]+' at '+((n+1)*1000).toLocaleString('en-US')+' m':'')+'</p></details>'
}
export function studio({p,camp,stages,popup,preview,apply,cancel}){
 const count=cleared(p),draft=selection(camp)
 let tab=p.mode==='summit'?'trophy':'style'
 if(tab==='trophy')draft.trophy=count
 popup('<div class="cabinPanel studio"><nav><button id="style">Furniture</button><button id="relic">Finds</button><button id="trophy">Trophies</button></nav>'+
  '<div id="fitting"></div><div class="roomActions"><button id="discard" class="secondary">Cancel</button><button id="keep" class="primary">Save room</button></div></div>')
 const show=()=>preview({tier:2,color:camp.color,...selection(draft)})
 function paint(){
  for(const name of ['style','relic','trophy'])$(name).setAttribute('aria-pressed',tab===name)
  const rows=tab==='style'?Object.keys(furniture):[tab]
  const options={...furniture,relic:finds.map(f=>f[0]),trophy:['Empty shelf',...stages.slice(0,count+1)]}
  const id=draft[tab]||0
  const locked=tab==='relic'?!finds[id][2](p):tab==='trophy'&&id>count
  const hint=tab==='relic'?(locked?'Locked · '+finds[id][1]:id?'On display · '+finds[id][0]:finds[id][1]):
   tab==='trophy'?id?(locked?'Reach ':'Cleared · ')+(id*1000).toLocaleString('en-US')+' m'+(locked?' to earn this cup.':''):'Each 1,000 m earns a regional cup.':''
  $('fitting').innerHTML=rows.map(k=>'<div class="dial"><button aria-label="Previous '+names[k]+'" data-key="'+k+'" data-step="-1">‹</button>'+
   '<div><small>'+names[k]+(k==='relic'?' · '+found(p)+'/'+(finds.length-1):k==='trophy'?' · '+count+'/21':'')+'</small><b aria-live="polite">'+options[k][draft[k]||0]+'</b></div>'+
   '<button aria-label="Next '+names[k]+'" data-key="'+k+'" data-step="1">›</button></div>').join('')+
   (hint?'<p role="status">'+hint+'</p>':'')
  $('keep').disabled=locked
  $('keep').textContent=locked?'Locked':'Save room'
  for(const b of $('fitting').querySelectorAll('button'))b.onclick=()=>{
   const {key,step}=b.dataset,length=options[key].length
   draft[key]=((draft[key]||0)+Number(step)+length)%length
   paint()
   $('fitting').querySelector('[data-key="'+key+'"][data-step="'+step+'"]').focus({preventScroll:true})
  }
  show()
 }
 for(const name of ['style','relic','trophy'])$(name).onclick=()=>{
  if($('keep').disabled)draft[tab]=camp[tab]||0
  tab=name;paint()
 }
 $('discard').onclick=cancel
 $('keep').onclick=()=>apply(earned(p,draft))
 paint()
}
