const colors={Cobalt:'#1046de',Marigold:'#ffce32',Cherry:'#b62134',Midnight:'#111d3b'}
export function makeCard({profile:p,totals:t,calls,start,end}){
 const badge=document.querySelector('#award').value
 const canvas=document.querySelector('#view canvas'),c=canvas.getContext('2d')
 const cream='#fffaf0',yellow='#ffda3e',ink='#101933',dark=p.theme==='Marigold',text=dark?ink:cream
 c.fillStyle=colors[p.theme]
 c.fillRect(0,0,1200,675)
 c.lineWidth=4;c.strokeStyle=dark?'#10193333':'#ffffff55'
 for(let i=1;i<=6;i++){
  c.beginPath();c.arc(1130,90,74*i,0,2*Math.PI);c.stroke()
 }
 const label=(s,x,y,size,color=text,max=1040)=>{
  c.fillStyle=color;c.font='900 '+size+'px Arial';c.fillText(s,x,y,max)
 }
 label('MAXI  /  FRIENDS',65,85,33)
 label(badge?'EARNED BADGE':start+'   —   '+end,770,85,28,text,370)
 label(badge?''+badge:'MAXI Rewind',58,246,126,dark?ink:yellow)
 label(p.name,66,330,55)
 const stats=badge?[['Projects',p.stats.projects],['Ideas reviewed',p.stats.feedback],['Floor days',p.stats.days],['Scored calls',p.stats.decided]]:
 [['Shifts',t.shifts],['Handshakes',t.connections],['Missions',t.missions],['Calls',calls.open+calls.decided+calls.unscored]]
 stats.forEach(([key,num],i)=>{
  const x=62+272*i
  c.fillStyle=cream;c.beginPath();c.roundRect(x,391,254,168,22);c.fill()
  label(num,x+23,480,78,ink,206);label(key,x+23,526,28,ink,206)
 })
 label(badge?'All-time contributions':'My week at MAXI Friends',66,625,28)
 label('maxifriends.com',876,625,30)
 canvas.setAttribute('aria-label',p.name+' · '+(badge||'MAXI Rewind')+' · '+stats.map(pair=>pair.join(' ')).join(', '))
 const href='https://maxifriends.com/'+(p.visible?'people/'+p.id:'community/')
 document.querySelector('#tweet').href='https://twitter.com/intent/tweet?text='+encodeURIComponent((badge?'I earned '+badge+' on MAXI Friends.':'My week on MAXI Friends.'))+'&url='+encodeURIComponent(href)
}
export async function saveCard(action){
 const canvas=document.querySelector('#view canvas')
 const blob=await new Promise(resolve=>canvas.toBlob(resolve))
 if(!blob)throw Error('Unable to save this image.')
 const file=new File([blob],'MAXI-Friends.png',{type:'image/png'})
 if(action==='share'&&navigator.canShare?.({files:[file]}))return navigator.share({files:[file]})
 const a=document.createElement('a')
 a.download=file.name;a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
