// The poster is a social collectible. It never issues currency or substitutes for server XP.
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'})
export function week(at){
 const dt=new Date(day.format(at)+'T12:00Z')
 dt.setUTCDate(dt.getUTCDate()-(dt.getUTCDay()+6)%7)
 return dt.toISOString().slice(0,10)
}
const prefix='Pass the Mic · https://maxifriends.com/studio/record/?episode='
export async function contributors(room,api,period){
 const names=new Map(),seen=new Set()
 let before=''
 for(let i=0;i<10&&names.size<3;i++){
  const {chat}=await api('/gather/rooms?room='+room+before)
  for(const m of chat){
   if(week(m.created)!==period||!m.author||names.has(m.author)||!m.body.startsWith(prefix))continue
   const id=m.body.slice(prefix.length)
   if(!/^[a-f0-9-]{36}$/.test(id)||seen.has(id+':'+m.author))continue
   seen.add(id+':'+m.author)
   if(seen.size>15)throw Error('Too many links. Try again later.')
   try{
    const ep=await api('/desk/podcast',{action:'view',id})
    if(ep.owner===m.author)names.set(m.author,ep.by)
   }catch(e){if(!/unavailable|invalid link/i.test(e.message))throw e}
   if(names.size===3)break
  }
  if(chat.length<60||week(chat[0].created)<period)break
  before='&before='+chat[0].id
 }
 return names
}
function poster(names,period){
 const canvas=document.createElement('canvas')
 canvas.width=1080;canvas.height=1200
 const c=canvas.getContext('2d')
 c.fillStyle='#0d193b';c.fillRect(0,0,1080,1200)
 c.translate(540,600)
 for(let i=0;i<30;i++){
  c.rotate(Math.PI/15);c.fillStyle='#193fa6';c.beginPath();c.moveTo(0,0);c.lineTo(0,900);c.lineTo(96,900);c.fill()
 }
 c.textAlign='center'
 function label(text,y,size,color){
  c.font='italic 900 '+size+'px sans-serif';c.fillStyle=color;c.fillText(text,0,y,935)
 }
 label('MAXI  /  FRIENDS',-448,54,'white')
 label('PASS THE',-213,182,'#ffdc3b');label('MIC',42,296,'#ffdc3b')
 names.forEach((name,i)=>label(name,170+i*87,70,'white'))
 label('TEAM EDITION     ·     '+period,502,39,'#ffdc3b')
 const a=document.createElement('a')
 a.href=canvas.toDataURL();a.download='MAXI-Pass-the-Mic-'+period+'.png';a.textContent='Download team poster'
 return a
}
export function challenge(el,user,session){
 const {esc,token}=MF
 const active=()=>session===token()&&el.isConnected
 const api=async(...args)=>{
  if(!active())throw Error('Studio closed.')
  const result=await MF.api(...args)
  if(!active())throw Error('Account changed.')
  return result
 }
 el.innerHTML='<small>WEEKLY TEAM CHALLENGE</small><h2>Pass the Mic</h2><p>Three different hosts share their own published episodes in one team chat this week to unlock a poster. Monday to Sunday, Pacific time.</p><button type="button">Choose team chat</button><div></div>'
 const open=el.querySelector('button'),body=el.querySelector('div')
 open.onclick=async()=>{
  open.disabled=true;body.textContent='Finding your teams…'
  try{
   const {mine}=await api('/gather/rooms?summary=1')
   if(!mine.length){body.innerHTML='<a href="/groups/">Join or start a team chat</a>';return}
   body.innerHTML='<label>Team chat<select><option value="">Select a chat</option>'+mine.map(m=>'<option value="'+Number(m.id)+'">'+esc(m.name)+'</option>').join('')+'</select></label><div></div>'
   const pick=body.querySelector('select'),out=body.querySelector('div')
   open.textContent='Refresh teams'
   pick.onchange=async()=>{
    const room=Number(pick.value),period=week(Date.now())
    if(!room){out.replaceChildren();return}
    pick.disabled=true;open.disabled=true;out.textContent='Checking public episode links…'
    try{
     const hosts=await contributors(room,api,period)
     out.innerHTML='<b>'+hosts.size+' / 3 hosts</b><progress max="3" value="'+hosts.size+'"></progress><p>'+[...hosts.values()].map(esc).join(' × ')+'</p>'
     if(hosts.size===3){out.append(poster([...hosts.values()],period));return}
     if(hosts.has(user.id)){out.append('Your episode is in!');return}
     if(!user.completedAt||week(user.completedAt)!==period){out.append('Finish a 15-minute recording this week to take part.');return}
     if(!user.episodes.length){out.append('Open Published and link an episode to take part.');return}
     out.insertAdjacentHTML('beforeend','<label>Public episode<select>'+user.episodes.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.title)+'</option>').join('')+'</select></label><p>Use a public profile so teammates can verify your link. Counts the last 600 messages.</p><button type="button">Share link in team chat</button><p role="status"></p>')
     const send=out.querySelector('button'),episode=out.querySelector('select')
     send.onclick=async()=>{
      if(!confirm('Send the public link for “'+episode.selectedOptions[0].text+'” to “'+pick.selectedOptions[0].text+'”?'))return
      send.disabled=true;pick.disabled=true;open.disabled=true
      try{
       if(week(Date.now())!==period)throw Error('New week. Refresh the studio.')
       await api('/gather/rooms',{room,action:'post',message:0,nonce:'mic-'+period+'-'+room+'-'+user.id,body:prefix+episode.value})
       await pick.onchange()
      }catch(e){out.querySelector('[role=status]').textContent=e.message}
      finally{send.disabled=false;pick.disabled=false;open.disabled=false}
     }
    }catch(e){out.textContent=e.message}
    finally{pick.disabled=false;open.disabled=false}
   }
  }catch(e){body.textContent=e.message}
  finally{open.disabled=false}
 }
 if(location.hash==='#challenge')el.scrollIntoView({block:'center'})
}
