import {modal} from './dialog.js'
export const labels={shifts:'Clock-ins',projects:'Collaborations',launches:'Launches',endorsements:'Endorsements',bounties:'Bounties won',wins:'Contests won',accuracy:'Call accuracy'}
export const accuracy=c=>c.decided?Math.round(c.hits*100/c.decided)+'%':'—'
export const founder=d=>d.joined&&d.s.n===1||d.history.some(x=>x.season===1)
export function reputation(d){
 const x=d.stats
 const n=x.projects+x.endorsements+x.bounties+x.wins
 return n?n+' peer-confirmed '+(n===1?'achievement':'achievements'):''
}
export const highlights=d=>(d.display||['projects','launches','endorsements']).filter(k=>Object.hasOwn(labels,k)).map(k=>[labels[k],k==='accuracy'?accuracy(d.calls):d.stats[k]])
const cash=n=>'$'+Number(n).toLocaleString('en-US',{maximumSignificantDigits:9})
const when=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC'
export function receipt(a){
 return {name:'MAXI-receipt-'+a.id,type:'CALL RECEIPT',head:a.coin+' '+(a.goal>a.opening?'≥':'≤')+' '+cash(a.goal),
  sub:a.name+'  /  '+a.days+'d  /  '+when(a.created),
  tag:({open:'OPEN',void:'UNSCORED',hit:'HIT',miss:'MISS'})[a.result],
  stats:[['Opened',cash(a.opening)],['Target',cash(a.goal)],['Final quote',a.checked?cash(a.closing):'—']],
  footer:(a.checked?'Scored '+when(a.checked):'Due '+when(a.due))+'  ·  Call #'+a.id,
  url:'https://maxifriends.com/community/#calls?call='+a.id}
}
export function identity(d){
 return {name:'MAXI-ID-'+d.p.id,type:'MEMBER ID',head:d.p.name,
  sub:founder(d)?'The Founding Class  /  Season 01':d.p.handle?'@'+d.p.handle:'MAXI Friends',
  tag:'PROFILE '+d.p.id,stats:highlights(d),
  footer:(reputation(d)||'Career highlights')+'  /  '+d.s.today+' PT',
  url:d.p.public?'https://maxifriends.com/people/'+d.p.id:'https://maxifriends.com/'}
}
export function paint(canvas,d){
 const c=canvas.getContext('2d'),cream='#fffaf0',yellow='#ffdb38',ink='#101b39'
 canvas.setAttribute('aria-label',[d.type,d.head,d.sub,d.tag,...d.stats.map(x=>x.join(' ')),d.footer].join(', '))
 function text(value,x,y,size,color,width){
  c.fillStyle=color;c.font='900 '+size+'px Arial'
  while(size>25&&c.measureText(value).width>width)c.font='900 '+(--size)+'px Arial'
  c.fillText(value,x,y,width)
 }
 c.fillStyle=cream;c.fillRect(0,0,1200,675)
 c.fillStyle=d.tag==='MISS'?'#a02738':d.tag==='HIT'?'#06634e':'#103cca'
 c.fillRect(0,0,1200,380)
 c.save();c.beginPath();c.rect(0,0,1200,380);c.clip()
 c.strokeStyle='#ffffff1c';c.lineWidth=14
 for(let i=1;i<=11;i++){c.beginPath();c.arc(1135,390,i*44,0,Math.PI*2);c.stroke()}
 c.restore()
 c.fillStyle=yellow;c.fillRect(54,52,150,60)
 text('MAXI',72,98,43,ink,113)
 text(d.type,228,98,40,cream,590)
 text(d.tag,872,98,40,yellow,272)
 text(d.head,50,245,116,cream,1090)
 text(d.sub,58,326,39,yellow,1080)
 const width=1090/d.stats.length
 d.stats.forEach(([label,n],i)=>{
  const x=56+i*width
  if(i){c.fillStyle='#dfdacf';c.fillRect(x-16,418,3,128)}
  text(String(n),x,478,74,ink,width-40)
  text(label,x,537,32,'#405579',width-28)
 })
 c.fillStyle=ink;c.fillRect(0,588,1200,87)
 text(d.footer,56,644,30,cream,737);text('maxifriends.com',840,644,36,yellow,305)
}
export function controls(root,d){
 const canvas=root.querySelector('canvas'),links=root.querySelector('.mx-actions')
 paint(canvas,d)
 links.innerHTML='<a class="act" download>Download PNG</a><a class="act" target="_blank" rel="noopener noreferrer">Draft on X</a>'
 const [save,x]=links.children
 save.download=d.name+'.png';save.href=canvas.toDataURL()
 x.href='https://twitter.com/intent/tweet?'+new URLSearchParams({text:d.head+' · MAXI '+d.type,url:d.url})
 if(navigator.share&&navigator.canShare){
  canvas.toBlob(blob=>{
   if(!blob||!save.isConnected)return
   const files=[new File([blob],save.download,{type:'image/png'})]
   if(!navigator.canShare({files}))return
   const share=document.createElement('button')
   share.textContent='Share'
   share.onclick=()=>navigator.share({files}).catch(err=>{if(err.name!=='AbortError')root.querySelector('small').textContent='Download the PNG to share it manually.'})
   links.append(share)
  })
 }
}
export function card(d){
 const dlg=modal(d.type==='MEMBER ID'?'My MAXI ID':'Market receipt'),root=dlg.querySelector('section')
 root.innerHTML='<canvas width="1200" height="675" role="img"></canvas><div class="mx-actions"></div><small>To post on X, download the PNG and attach it to your draft.</small>'
 if(d.tag==='OPEN')root.querySelector('small').prepend('This call is still open. The final quote appears after scoring. ')
 controls(root,d)
}
