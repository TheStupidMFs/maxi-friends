// One scene and one socket at a time. Only public venues have shareable URLs.
export const venues={
 club:['The Club','rose','DJ BOOTH','SCREENING','Club'],
 heights:['MF Heights','cobalt','DIRECTORY','ROOM  24','Heights'],
 exchange:['The Exchange','jade','PROJECTS','ARCHIVES','Exchange'],
 arcade:['Arcade','rose','SCOREBOARD','LINK UP','Arcade'],
 studio:['Edit Suite','ink','REWIND','CREDITS','Studio']
}
export function venue(key){
 if(!Object.hasOwn(venues,key))return null
 const [name,theme,left,right,label]=venues[key]
 return {key:'city-'+key,city:key,name,theme,wings:[left,right],label}
}
export function downtown({$,api,esc:e,token,login,me,sheet,line,close,notice,travel,here,club,chat,exitGame,wardrobe}){
 const pacific=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'})
 const clock=()=>pacific.format(new Date())+' PT'
 const storage='maxi.missingTake.1'
 const step=()=>Math.min(5,Math.max(0,parseInt(localStorage.getItem(storage))||0))
 const moves=['Read the timecard','Open the archive','Find the missing frame','Knock on Room 24','Screen the film','View your poster']
 const stops=['Plaza','Exchange','Edit Suite','MF Heights','The Club','Complete']
 const goto=key=>()=>travel(venue(key))
 const act=(id,fn)=>{
  const b=$(id)
  if(b)b.onclick=async()=>{
   if(b.disabled)return
   b.disabled=true
   try{await fn(b)}catch(err){if(b.isConnected)showError(err.message);else notice(err.message)}
   finally{b.disabled=false}
  }
 }
 function showError(t){
  const box=$('cityError')
  if(box){box.textContent=t;box.scrollIntoView({block:'nearest'})}
  else notice(t)
 }
 function draw(title,body,actions={},label='Downtown'){
  sheet('city',title,body+'<output role="status" id="cityError"></output>')
  $('contents').firstChild.textContent=label+'   /   '+clock()
  for(const [id,fn] of Object.entries(actions))act(id,fn)
 }
 const para=t=>'<p>'+e(t)+'</p>'
 const main=(id,t)=>'<button class="go" id="'+id+'">'+e(t)+'</button>'
 const want=()=>draw('Sign in first',para('Save your space, leave a signed note or clock in. You can explore the whole block as a guest.')+main('cityLogin','Sign in')+line('explore','Keep exploring'),{cityLogin:()=>{close();login()},explore:close})
 const questLine=()=>line('chapter',moves[step()],stops[step()])
 function map(){
  const place=here()
  const dest=[['plaza','The Plaza','Clock in'],['heights','MF Heights','Apartments'],['studio','Edit Suite','Film'],['exchange','Exchange','Work'],['club','Club','Live'],['arcade','Arcade','Games']]
  draw('Downtown',questLine()+'<div class="districtMap">'+dest.map(([k,n,h])=>line('go'+k,n,(place?.city||(!place?'plaza':''))===k?'You’re here':h)).join('')+'</div>'+line('home','My place','Notes & privacy')+line('browse','Visit neighbors','Homes & studios')+line('cart','Towel cart','West Plaza')+line('clockin','Time clock','Today')+line('myLooks','Change outfit','Avatar')+'<p class="muted">Walk by tapping the ground. Tap a storefront or use these shortcuts. Voice switches off when you move rooms.</p>',{chapter:guide,home:mine,browse,cart,clockin:desk,myLooks:wardrobe},'MAXI World')
  for(const [key] of dest)act('go'+key,goto(key))
 }
 function guide(){
  let n=step(),key=['','exchange','studio','heights','club'][n]
  if(n===5)return poster()
  if(!n)return card()
  if(here()?.city===key)return [card,archive,edit,knock,screening][n]()
  draw('The missing take',para(['','The launch tape is in the Exchange. Tap the archive screen.','Oscar’s timeline is upstairs. Tap the screen in the Edit Suite.','Konrad can see the clock from his room. Try the door on the right in MF Heights.','Take the restored film to the Club and tap Screening on the right.'][n])+main('travel','Go to '+stops[n])+'<p>Story progress stays on this device.</p>',{travel:goto(key)},'Chapter 01 · '+n+'/5')
 }
 function advance(n){
  if(n===step())localStorage.setItem(storage,n+1)
  guide()
 }
 function card(){
  draw('A clerical error','<div class="receipt">MAXI CORPORATION · FICTIONAL RECORD<hr><strong>000 / FRED KRUEGER</strong><br>Department &nbsp; Origins<br>Hours worked &nbsp; 0</div>'+para('The receptionist slides the card into a drawer full of identical ones. “Every Monday.” Behind her, the MAXI Mart film freezes right before the credits. A voice upstairs yells, “WHO EXPORTED THIS?”')+main('next','Trace the missing credits'),{next:()=>advance(0)},'Chapter 01 · Fiction')
 }
 function archive(){
  draw('Who stayed?',para('In January 2025, Bitcoin maximalist Fred Krueger launched StupidCoin on Solana. On January 25 he offered to send coins to people replying on X.')+para('In a September 2025 WaveWarZ interview, the Stupid MFs artist recalled the community taking over in February. The artist drew about fifty faces in Procreate, colored them in Photoshop and gave them to members as profile pictures. A gold chain marked an original.')+para('One face belonged to AtchBlockBaby. He already made music. Now when somebody saw that face, they knew whose track was playing.')+para('The office, employee number and missing film are fictional.')+main('next',step()===1?'Follow the gold chain':'My next clue')+line('review','Read the timecard','Story'),{next:()=>advance(1),review:card},'Exchange · History')
 }
 function edit(){
  draw('The missing frame',para('An original portrait flashes across Oscar’s monitor. Which detail tells you this is one of the first hand-drawn MFs?')+line('wrong','A blue cap')+line('right','A gold chain')+line('wrong2','A timecard')+line('hint','Read the archive','Clue'),{wrong:()=>showError('Try the detail shared by the originals.'),wrong2:()=>showError('The timecard belongs to the office story.'),right:()=>advance(2),hint:archive},'Edit Suite · Fiction')
 }
 function knock(){
  draw('Room 24 · STUCK',para('Light leaks under the door. A voice comes through the intercom. “If that’s another delivery, slide it under.”')+para('Someone has taped a handwritten sign to the door. STREAM IN PROGRESS.')+main('tap','Knock twice'),{tap:()=>draw('A strip of film',para('Two taps come back. A strip of film slides into the hall. It shows a gold chain in the reflection of a monitor. On the back, somebody has written “ROLL THE CREDITS.”')+main('next',step()===3?'Take the film':'My next clue'),{next:()=>advance(3)},'Konrad · Fiction')},'MF Heights · Fiction')
 }
 function credits(){
  return '<div class="receipt"><strong>MAXI MART</strong><hr>Camera & edit · Oscar Merino<br>On screen · Fooly & Bill<br>Developers · Fooly & Antman<br>Testing · Konrad, Bean & Dim3ntionz</div>'
 }
 function screening(){
  if(step()<4)return draw('Missing credits',para('The film cuts to black before the first name. Find the missing frame to restore the credits.')+main('resumeQuest','Follow the next clue'),{resumeQuest:guide},'Chapter 01 · Fiction')
  if(step()===4&&here()?.city!=='club')return guide()
  draw('Roll the credits',credits()+para('The names are back. The receptionist gets a credit too, but only in the director’s cut.')+main('next',step()===4?'Collect the poster':'My next clue'),{next:()=>advance(4)},'Club · Community credits')
 }
 function poster(){
  draw('The missing take','<div class="souvenir"><small>MAXI WORLD • CHAPTER 01</small><strong>THE JOKE<br>THAT CLOCKED IN</strong><span>000 ★ DOWNTOWN</span></div>'+para('Story complete. Your poster is saved on this browser.')+line('again','Read the timecard')+line('returnMap','Explore downtown'),{again:card,returnMap:map},'Story collection')
 }
 function cart(){
  draw('Labia’s towel cart',para('“You can dry off with it, too. That part was an accident.”')+para('The display towel is embroidered with a street map. A gold thread connects the Exchange to a door marked 24.')+main('thread','Follow the gold thread')+line('seeCart','Visit the stall','West Plaza'),{thread:guide,seeCart:()=>travel(null,-7.2,5)},'Street vendor · Fiction')
 }
 async function desk(){
  if(!token())return draw('Plaza time clock',questLine()+main('login','Sign in to clock in'),{chapter:guide,login:want})
  const d=await api('/shift/state')
  if(!d.active)return draw('Start your shift',questLine()+para('Clock in to unlock your briefing. Once per Pacific day.')+main('punch','Clock in'),{chapter:guide,punch:async()=>{await api('/clock-in',{});await api('/shift/claim',{});await desk()}})
  const brief=await api('/shift/brief')
  draw('Daily briefing',para(d.streak+' day streak · '+d.balance+' MAXI Bucks')+questLine()+'<h3>Open work</h3>'+((brief.jobs||[]).slice(0,4).map(j=>para(j.title)).join('')||para('No matching openings right now.'))+line('jobs','Visit the Exchange'),{chapter:guide,jobs:goto('exchange')},'On shift')
 }
 async function browse(){
  const data=await api('/district/browse')
  const rooms=[...(data.homes||[]),...(data.spaces||[])]
  draw('Visit a neighbor',line('mine','My place','Mailbox')+(rooms.map((r,i)=>line('addr'+i,r.name,r.host)).join('')||para('No public places yet. You can set up your own place above.'))+line('konrad','Room 24 · STUCK','Story'),{mine,konrad:knock},'Directory')
  rooms.forEach((r,i)=>act('addr'+i,async()=>front((await api('/district/space?key='+encodeURIComponent(r.key))).room)))
 }
 function front(r){
  draw(r.name,para('Hosted by '+r.host)+para(r.description||r.category)+main('visitHome','Enter space')+(r.accepts?line('write','Knock or leave a note'): '')+line('other','Other neighbors'),{visitHome:()=>travel(r),write:()=>write(r),other:browse},'Public space')
 }
 function write(r){
  if(!token())return want()
  const send=async knockOnly=>{
   const message=$('msgText').value.trim()
   if(!knockOnly&&!message)return showError('Write a note first.')
   await api('/district/note',{owner:r.owner,message,knock:knockOnly})
   close();notice(knockOnly?'Knock left in their mailbox.':'Private note delivered.')
  }
  draw('At the door',para('Only the host sees your name and message. A knock leaves your name even if nobody is home.')+'<textarea id="msgText" aria-label="Private note" maxlength="180" placeholder="Leave a short note…" rows="3"></textarea>'+main('postNote','Leave note')+line('tap','Just knock','No message'),{postNote:()=>send(false),tap:()=>send(true)},r.name)
 }
 async function mine(){
  if(!token())return want()
  const d=await api('/district/mail'),h=d.home
  const enter=()=>travel({key:'h'+d.id,owner:d.id,host:d.name,name:h?.title||'My apartment',description:h?.about||'',category:h?.layout||'Apartment',theme:h?.theme||'ink',decor:d.decor,preview:!h?.published||!d.visible,accepts:d.enabled})
  draw('My place',main('inside','Enter '+(h?.title||'my starter apartment'))+line('setup','Edit space & privacy',d.visible&&h?.published?'Public':'Private')+'<a class="line" href="/profile" target="_blank" rel="noopener">My profile ↗</a>'+'<h3>Mailbox · '+d.notes.length+'</h3>'+(d.notes.map((n,i)=>line('mail'+i,(n.seen?'':'● ')+n.name,n.message?'Note':'Knock')).join('')||para('No knocks or notes. You can opt in under privacy.')),{inside:enter,setup:()=>setup(d)},'MF Heights')
  d.notes.forEach((n,i)=>act('mail'+i,async()=>{
   const change=action=>api('/district/mail',{id:n.id,action})
   if(!n.seen)await change('read')
   draw(n.name,para(new Date(n.created).toLocaleString())+para(n.message||'Knocked at your door.')+line('backMail','Back to mailbox')+line('removeMail','Delete note')+line('muteMail','Mute sender & clear their notes'),{backMail:mine,removeMail:async()=>{await change('delete');await mine()},muteMail:async()=>{if(confirm('Permanently mute this sender at your door and delete their notes?')){await change('mute');await mine()}}},'Private mailbox')
  }))
 }
 function setup(d){
  const h=d.home||{}
  draw('Make it yours','<form id="homeForm"><label>Name<input required maxlength="48" name="title" value="'+e(h.title||'My apartment')+'"></label><label>Welcome message<textarea name="about" maxlength="220">'+e(h.about||'')+'</textarea></label><label>Style<select name="theme">'+['ink','jade','rose','cobalt'].map(t=>'<option '+(h.theme===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label><label><input type="checkbox" name="publish" '+(d.visible&&h.published?'checked':'')+(!d.visible?' disabled':'')+'> Open to public visits, even offline</label><label><input type="checkbox" name="allow" '+(d.enabled?'checked':'')+'> Allow signed notes and knocks when public</label>'+para(d.visible?'Changes also apply to your District space.':'Your profile is private. Your room stays private too.')+'<button class="go">Save space</button></form>',{},'My place')
  const f=$('homeForm')
  const syncPrivacy=()=>{
   f.elements.allow.disabled=!f.elements.publish.checked
   if(f.elements.allow.disabled)f.elements.allow.checked=false
  }
  f.elements.publish.onchange=syncPrivacy
  syncPrivacy()
  f.onsubmit=async ev=>{
   ev.preventDefault()
   const fields=new FormData(f),b=f.querySelector('button')
   b.disabled=true
   try{
    await api('/district/home',{...Object.fromEntries(fields),layout:h.layout||'Apartment',published:fields.has('publish'),notes:fields.has('allow')})
    if(here()?.owner===d.id)travel(null)
    await mine()
   }catch(err){showError(err.message)}finally{b.disabled=false}
  }
 }
 async function work(){
  const data=await api('/district/browse')
  draw('Opportunity board',data.jobs.slice(0,8).map(j=>para(j.title+' · '+(j.project||j.category))).join('')||para('No current listings.')+'' ,{},'Exchange')
  $('contents').insertAdjacentHTML('beforeend',line('projects','Visit studios')+line('discuss','Talk in this room')+'<a class="line" href="/work" target="_blank" rel="noopener">All work ↗</a>')
  act('projects',browse);act('discuss',chat)
 }
 async function ranks(){
  const {cup}=await api('/district/events')
  draw('MAXI Cup',cup.slice(0,8).map((p,i)=>para((i+1)+'. '+p.name+' · '+p.wins+' wins')).join('')||para('No scores posted this week.'),{},'Arcade')
 }
 function arcade(){
  draw('Rooftop games',para('Link Up opens the rooftop game and leaves this room. You can return with the Plaza button.')+main('playGames','Play Link Up')+line('scores','Weekly scores')+line('stayHere','Stay here'),{playGames:exitGame,scores:ranks,stayHere:close},'Arcade')
 }
 const rooms={club:[chat,club,screening],exchange:[work,archive,archive],heights:[browse,browse,knock],studio:[edit,edit,screening],arcade:[ranks,arcade,arcade]}
 function use(place){
  const r=here()
  if(place==='desk')return desk()
  if(place==='cart')return cart()
  if(!r)return goto(place)()
  if(!r.city)return place==='exchange'?browse():place==='arcade'?travel(null):r.preview?mine():front(r)
  return rooms[r.city][{exchange:0,club:1,arcade:2}[place]]()
 }
 return {map,mine,guide,browse,cart,clock,use,arcade}
}
