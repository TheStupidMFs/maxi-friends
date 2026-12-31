// Only the chosen Unicode text goes into the post. No font service, network
// request, draft storage or separate posting path is needed.
const groups={
 Top:[
  '1f525 Fire|lit hot', '1f680 Rocket|moon launch pump', '1f440 Eyes|watch looking',
  '1f602 Tears of joy|lol laugh', '2764-fe0f Red heart|love', '1f4af Hundred|100 real',
  '1f44f Applause|clap', '1f64c Hands up|celebrate praise', '1f4aa Flex|strong muscle',
  '1f91d Handshake|deal respect', '1f389 Party popper|celebrate congrats', '1f3c6 Trophy|win champion',
  '1f92f Mind blown|wow', '1f4a5 Boom|explosion', '2728 Sparkles|magic', '1f480 Skull|dead',
  '1f60e Sunglasses|cool', '1f4a1 Light bulb|idea', '1f64f Folded hands|pray thanks',
  '1f499 Blue heart|love', '1f49b Yellow heart|love', '1f49a Green heart|love',
  '1f31e Sun|gm morning', '1f319 Crescent moon|gn night', '1f9e0 Brain|smart',
  '1f3af Target|bullseye goal', '2705 Check|yes done green', '274c Cross|no wrong red',
  '26a1 Lightning|energy', '1f44d Thumbs up|yes like'
 ],
 Crypto:[
  '1f4c8 Chart up|bullish pump growth stocks', '1f4c9 Chart down|bearish dump stocks',
  '1f402 Bull|bullish ox', '1f43b Bear|bearish', '1f48e Diamond|gem hodl',
  '1f315 Full moon|mooning', '1f40b Whale|big wallet', '1f433 Spouting whale',
  '1fa99 Coin|money bitcoin btc eth sol solana', '1f4b0 Money bag|cash profit',
  '1f4b8 Flying money|bucks spending', '1f4b5 Dollar bills|money cash',
  '1f9a7 Ape|orangutan nft', '1f438 Frog|pepe meme', '1f436 Dog|doge shiba meme',
  '1f431 Cat|meme', '1f40d Snake', '1f409 Dragon', '1f9a5 Sloth', '1f98a Fox',
  '1f98d Gorilla|ape', '1f410 Goat|greatest', '1f527 Wrench|build tool', '1f4ca Bar chart|stats data',
  '1f7e2 Green circle|buy', '1f534 Red circle|sell live', '1f7e3 Purple circle|sol',
  '1f7e0 Orange circle|bitcoin', '1f3e6 Bank', '1f512 Lock|locked secure',
  '26d3-fe0f Chains|blockchain', '1f511 Key', '1f514 Bell|alerts', '1f6a8 Siren|alert',
  '1f6a9 Red flag|warning scam', '26a0-fe0f Warning|caution risk'
 ],
 Faces:[
  '1f600 Grinning|happy smile', '1f603 Big smile|happy', '1f604 Smiling eyes|happy',
  '1f606 Laughing|lol', '1f605 Sweat smile|nervous', '1f923 Rolling laughing|lol rofl',
  '1f642 Slight smile|happy', '1f643 Upside down|sarcasm', '1f609 Wink',
  '1f60a Blushing smile|happy', '1f607 Angel', '1f970 Hearts face|love',
  '1f60d Heart eyes|love', '1f929 Star struck|wow', '1f618 Kiss|love',
  '1f61c Tongue out|wink', '1f92a Zany|silly', '1f911 Money face|rich',
  '1f917 Hug', '1f914 Thinking|hmm', '1f92b Shh|quiet', '1f928 Raised eyebrow|skeptical',
  '1f610 Neutral', '1f60f Smirk', '1f644 Eye roll', '1f62c Grimace|awkward',
  '1f62e Surprised|wow', '1f633 Flushed|blush', '1f631 Scream|scared',
  '1f975 Hot face', '1f976 Cold face', '1f634 Sleeping|tired', '1f97a Pleading|please',
  '1f622 Crying|sad tear', '1f62d Sobbing|crying sad', '1f624 Steam|frustrated',
  '1f621 Angry|mad', '1f620 Frown|angry', '1f608 Devil', '1f921 Clown', '1f916 Robot|bot ai',
  '1f47d Alien', '1f47b Ghost', '1f4a9 Poop', '1f648 See no evil|monkey', '1f973 Party face'
 ],
 Hands:[
  '1f44b Wave|hi hello bye', '1f91a Raised hand', '270b Hand|stop high five',
  '1f596 Vulcan salute', '1f44c OK hand|perfect', '1f90c Pinched fingers',
  '1f90f Pinching hand|tiny', '270c-fe0f Peace|victory', '1f91e Crossed fingers|luck',
  '1f91f Love you', '1f918 Rock on|horns', '1f919 Call me|shaka',
  '1f448 Point left', '1f449 Point right', '1f446 Point up', '1f447 Point down',
  '261d-fe0f One finger', '1f44e Thumbs down|dislike', '270a Raised fist|power',
  '1f44a Fist bump|punch', '1f91b Left fist', '1f91c Right fist', '1f450 Open hands',
  '1f932 Palms up', '270d-fe0f Writing hand|pen', '1f933 Selfie', '1f485 Nail polish',
  '1f647 Bow', '1f926 Facepalm', '1f937 Shrug'
 ],
 More:[
  '1f3a4 Microphone|podcast music', '1f3a7 Headphones|listen', '1f3ac Clapper|clip video film',
  '1f4f8 Camera|photo', '1f4f9 Video camera|stream', '1f3ae Gamepad|game controller arcade',
  '1f579-fe0f Joystick|arcade', '1f3a8 Art palette|paint design', '1f3b6 Music notes',
  '1f4bb Laptop|computer code', '1f4f1 Phone', '1f4dd Memo|write notes',
  '1f4c5 Calendar|date event', '1f4e2 Megaphone|announce', '1f4e3 Cheering|announcement',
  '1f517 Link', '1f4cc Pin', '1f4ac Chat|speech bubble', '1f4e9 Message|mail',
  '1f381 Gift|present', '1f451 Crown|king queen', '1f947 Gold medal|win first',
  '2b50 Star|favorite', '1f30e Globe|world earth', '1f334 Palm tree',
  '1f308 Rainbow', '1f30a Wave|water', '1f340 Clover|luck', '1f331 Seedling|plant grow',
  '2615 Coffee|gm', '1f355 Pizza', '1f37b Cheers', '1f382 Cake|birthday',
  '1f5a4 Black heart|love', '1f49c Purple heart|love', '1f90d White heart|love',
  '1f494 Broken heart', '1f49e Two hearts|love', '2753 Question mark', '2757 Exclamation mark'
 ]
}

const all=Object.entries(groups).flatMap(([group,list])=>list.map(entry=>{
 const split=entry.indexOf(' '), [name,keywords='']=entry.slice(split+1).split('|')
 const text=String.fromCodePoint(...entry.slice(0,split).split('-').map(code=>parseInt(code,16)))
 return {group,name,text,search:(name+' '+keywords+' '+group+' '+text).toLowerCase()}
}))
const recent=[]
export function emojis(group,query=''){
 const term=query.toLowerCase().trim()
 if(term){
  const words=term.split(/\s+/)
  return all.filter(item=>words.every(word=>item.search.includes(word)))
 }
 const items=all.filter(item=>item.group===group)
 return group==='Top'?[...new Set([...recent,...items])]:items
}

// Use the same UTF-16 count as the Floor and its native maxlength attribute.
export function insertEmoji(field,text){
 const {selectionStart:start,selectionEnd:end,value,maxLength}=field
 if(field.readOnly||field.disabled||!field.isConnected)return false
 if(maxLength>=0&&value.length-end+start+text.length>maxLength)return false
 // Native editing bypasses React's value tracker. Notify the existing composer
 // so it updates the counter, preview, schedule and submit state normally.
 field.setRangeText(text,start,end,'end')
 field.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:text}))
 return true
}

const svg=path=>'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
function openPicker(button,field){
 if(!field.isConnected||field.disabled||field.readOnly)return
 const panel=document.createElement('dialog')
 panel.id='post-emojis'
 panel.setAttribute('aria-label','Add emoji')
 panel.innerHTML='<div class="pe-head"><strong>Emojis</strong><button type="button" aria-label="Close emojis">'+svg('M6 6l12 12M6 18 18 6')+'</button></div>'+
  '<label>'+svg('M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5')+'<input type="search" placeholder="Search emojis" aria-label="Search emojis" autocomplete="off"></label>'+
  '<div class="pe-categories" role="group" aria-label="Emoji categories"></div>'+
  '<div class="pe-items" role="group" aria-label="Emojis"></div><div role="status"></div>'
 const search=panel.querySelector('input'),close=panel.querySelector('button')
 const categories=panel.querySelector('.pe-categories'),list=panel.querySelector('.pe-items'),status=panel.querySelector('[role=status]')
 let group='Top'
 function draw(){
  const query=search.value.trim()
  for(const tab of categories.children)tab.setAttribute('aria-pressed',String(!query&&tab.textContent===group))
  const results=emojis(group,query)
  status.textContent=results.length?'':'No matches. Try “fire” or “rocket”.'
  list.replaceChildren(...results.map((item,i)=>{
   const choice=document.createElement('button')
   choice.type='button'
   choice.title=item.name
   choice.setAttribute('aria-label',item.name)
   choice.textContent=item.text
   choice.tabIndex=i===0?0:-1
   choice.onclick=()=>{
    if(!field.isConnected||field.disabled||field.readOnly)return panel.close()
    if(!insertEmoji(field,item.text)){
     status.textContent='Not enough room. Shorten your text to add this emoji.'
     return
    }
    const old=recent.indexOf(item)
    if(old>=0)recent.splice(old,1)
    recent.unshift(item)
    if(recent.length>6)recent.pop()
    panel.close()
    field.focus({preventScroll:true})
   }
   return choice
  }))
  list.scrollTop=0
 }
 for(const name of Object.keys(groups)){
  const tab=document.createElement('button')
  tab.type='button'
  tab.textContent=name
  tab.onclick=()=>{group=name;search.value='';draw()}
  categories.append(tab)
 }
 list.onkeydown=e=>{
  const b=e.target,items=[...list.children],i=items.indexOf(b)
  if(i<0)return
  const columns=getComputedStyle(list).gridTemplateColumns.split(' ').length
  const next=({ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-columns,ArrowDown:i+columns,Home:0,End:items.length-1})[e.key]
  if(next===undefined)return
  e.preventDefault()
  if(!items[next])return
  b.tabIndex=-1
  items[next].tabIndex=0
  items[next].focus()
 }
 search.oninput=draw
 panel.onkeydown=e=>{
  if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();panel.close()}
 }
 search.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='ArrowDown'){e.preventDefault();list.firstElementChild?.focus()}
  if(e.key==='Enter'&&search.value.trim()){e.preventDefault();list.firstElementChild?.click()}
 }
 function place(){
  const view=window.visualViewport
  const h=view?.height||innerHeight,y=view?.offsetTop||0,rect=button.getBoundingClientRect()
  const small=innerWidth<=560
  panel.style.maxHeight=Math.max(128,h-20)+'px'
  const height=panel.offsetHeight
  const above=rect.bottom+height+8>y+h&&rect.top>y+h/2
  const top=above?rect.top-height-8:rect.bottom+8
  panel.style.top=(small?y+h-height-8:Math.max(y+8,Math.min(top,y+h-height-8)))+'px'
  panel.style.left=(small?(innerWidth-panel.offsetWidth)/2:Math.max(8,Math.min(rect.left,innerWidth-panel.offsetWidth-8)))+'px'
 }
 panel.onclick=e=>{
  if(e.target!==panel)return
  const r=panel.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()
 }
 close.onclick=()=>panel.close()
 panel.onclose=()=>{
  removeEventListener('resize',place)
  window.visualViewport?.removeEventListener('resize',place)
  window.visualViewport?.removeEventListener('scroll',place)
  button.setAttribute('aria-expanded','false')
  panel.remove()
 }
 draw()
 if(matchMedia('(pointer:fine)').matches)search.autofocus=true
 document.body.append(panel)
 button.setAttribute('aria-expanded','true')
 panel.showModal()
 place()
 addEventListener('resize',place)
 window.visualViewport?.addEventListener('resize',place)
 window.visualViewport?.addEventListener('scroll',place)
}

function attach(field,row,email=false){
 if(!field||!row||row.querySelector('.pe-trigger'))return
 const button=document.createElement('button')
 button.type='button'
 button.className='pe-trigger composer-tool'
 button.title='Add emoji'
 button.setAttribute('aria-label','Add emoji')
 button.setAttribute('aria-haspopup','dialog')
 button.setAttribute('aria-expanded','false')
 button.innerHTML=svg('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8 14q4 5 8 0M9 9h.1M15 9h.1')
 button.onclick=()=>openPicker(button,field)
 if(email){
  // This isolated form uses its first button as the submit control.
  button.style.cssText='display:grid;place-items:center;width:40px;height:40px;padding:0;order:-1;cursor:pointer;background:#edf3ff;color:#1744cd'
  row.append(button)
 }else row.insertBefore(button,row.querySelector('span'))
}

function mount(){
 const dm=document.querySelector('.dm-compose')
 if(dm)attach(dm.querySelector('textarea'),dm.querySelector('.dm-emoji'))
 const floor=document.querySelector('.floor-main .floor-composer')
 if(floor)attach(floor.querySelector('textarea'),floor.querySelector('footer>div:first-child'))
 const plan=document.querySelector('.floor-plan form')
 if(plan)attach(plan.querySelector('textarea'),plan.querySelector('.plan-media'))
 const email=document.querySelector('.floor-main .floor-posting-gate')?.previousElementSibling?.shadowRoot
 if(email)attach(email.querySelector('textarea[aria-label="Public Floor post"]'),email.querySelector('.actions'),true)
 const panel=document.getElementById('post-emojis')
 if(panel?.open&&!document.querySelector('.pe-trigger[aria-expanded=true]')&&!email?.querySelector('.pe-trigger[aria-expanded=true]'))panel.close()
}

if(typeof document!=='undefined'){
 mount()
 let pending=false
 new MutationObserver(()=>{
  if(pending)return
  pending=true
  requestAnimationFrame(()=>{pending=false;mount()})
 }).observe(document.body,{subtree:true,childList:true})
}
