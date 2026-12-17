import {title} from './rules.js'
import {dayText} from './ui.js'
const url='https://maxifriends.com/seasons/'
export async function card(canvas,s,mine){
 const ctx=canvas.getContext('2d')
 const text=(label,x,y,size,color,width=1070)=>{
  ctx.fillStyle=color
  ctx.font='900 '+size+'px Arial, sans-serif'
  while(ctx.measureText(label).width>width&&size>27)ctx.font='900 '+(--size)+'px Arial, sans-serif'
  ctx.fillText(label,x,y,width)
 }
 const gold='#ffdd3b',blue='#0a36bb',white='#fffdf5',ink='#101e42'
 ctx.fillStyle=white
 ctx.fillRect(0,0,1200,630)
 ctx.fillStyle=blue
 ctx.fillRect(0,0,1200,506)
 ctx.save()
 ctx.beginPath()
 ctx.rect(0,0,1200,506)
 ctx.clip()
 ctx.fillStyle='#174cef'
 ctx.beginPath()
 ctx.arc(1060,470,488,0,Math.PI*2)
 ctx.fill()
 const img=new Image()
 img.src=new URL('./cup.svg',import.meta.url)
 try{await img.decode();ctx.drawImage(img,568,66,640,440)}catch{}
 ctx.restore()
 ctx.fillStyle=gold
 ctx.fillRect(58,49,264,56)
 text('MAXI FRIENDS',76,89,32,ink,230)
 text(s?title(s.n).toUpperCase():'COMMUNITY',348,90,35,white)
 text(s?.n===1?'The Founding':s?'MAXI Seasons':'MAXI',55,237,110,white,580)
 text(s?.n===1?'Class':s?s.name:'Seasons',55,363,122,gold,565)
 text(s?dayText(s.from)+' – '+dayText(s.through):'90 days to earn your badge.',60,449,36,white,585)
 text(mine?'MEMBER PASS':'OPEN INVITATION',60,551,22,blue)
 text(mine?String(mine.name):'Join the season',58,600,43,ink,565)
 text('maxifriends.com/seasons',660,583,44,blue,488)
}
export function invite({s,mine}){
 const dlg=document.createElement('dialog')
 dlg.id='pass'
 dlg.setAttribute('aria-labelledby','pass-title')
 dlg.innerHTML=`<div class="between"><h2 id="pass-title">${mine?'Your season pass':'Invite friends'}</h2>
 <button type="button" aria-label="Close invite" autofocus>×</button></div>
 <canvas width="1200" height="630" role="img"></canvas>
 <small>${mine?'Your downloaded pass includes your public name. ':''}Sharing the link opens the season page. Friends choose whether to join.</small>
 <div class="pass-actions"><button class="primary" data-copy>Copy link</button><a class="act" data-save hidden>Save image</a>
 <a class="act" data-x target="_blank" rel="noopener noreferrer">Post on X</a>${navigator.share?'<button data-share>Share…</button>':''}</div>
 <small role="status"></small>`
 const get=sel=>dlg.querySelector(sel),status=get('[role=status]'),canvas=get('canvas')
 const label=s.name+' · '+title(s.n)+' · MAXI Friends'
 const text=(mine?'I joined ':'Join ')+s.name+' on MAXI Friends. Who’s in for '+title(s.n)+'?'
 canvas.setAttribute('aria-label',label+(mine?' · '+mine.name:' · Open invitation'))
 get('button').onclick=()=>dlg.close()
 dlg.onclose=()=>dlg.remove()
 get('[data-x]').href='https://twitter.com/intent/tweet?'+new URLSearchParams({text,url})
 get('[data-copy]').onclick=async()=>{
  try{await navigator.clipboard.writeText(url);status.textContent='Season link copied.'}
  catch{
   const input=document.createElement('input')
   input.readOnly=true;input.value=url;input.setAttribute('aria-label','Season link')
   status.textContent='Copy this link manually.'
   status.append(input);input.select()
  }
 }
 if(get('[data-share]'))get('[data-share]').onclick=async()=>{
  try{await navigator.share({title:label,text,url})}catch(err){if(err.name!=='AbortError')status.textContent='Use Copy link to share this invitation.'}
 }
 document.getElementById('cm').append(dlg)
 dlg.showModal()
 card(canvas,s,mine).then(()=>{
  const save=get('[data-save]')
  save.href=canvas.toDataURL('image/png')
  save.download='MAXI-season-'+s.n+(mine?'-pass':'-invite')+'.png'
  save.hidden=false
 }).catch(()=>{canvas.hidden=true;status.textContent='Image unavailable. You can still share the link.'})
}
