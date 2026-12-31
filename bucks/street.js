(() => {
 const $=id=>document.getElementById(id)
 const {api,token}=window.MF
 const account=token()
 const dialog=$('ways')
 $('earn-bucks').onclick=()=>dialog.showModal()

 // One free writing prompt per Pacific date, even for guests. Neither
 // opening nor copying a prompt calls the shop or modifies the ledger.
 const prompts=[
  ['Show your first take','Put your first attempt next to today’s version. “The one change that made the biggest difference was ___.” Show the difference in ten seconds.'],
  ['Pass the mic','“If I handed you the mic for ten minutes on my next stream, what would you teach us?” Invite one reply to become a guest segment.'],
  ['The one-sentence pitch','“I make ___ for people who ___ because I used to ___.” Fill in the gaps, read it aloud and cut any word you wouldn’t say to a friend.'],
  ['Spot the detail','Freeze a frame from your latest video. Ask “What did everyone miss here?” Then zoom in and explain the detail that changed the outcome.'],
  ['Community origin story','“I came for ___ and stayed because ___.” Share the first moment someone in your community made you feel at home.'],
  ['Build in public','“Today I almost gave up on ___. Here’s the tiny fix that got it working.” Show the stuck moment, the change and the result.'],
  ['Explain it to a friend','Pick one word you hear on crypto streams. Explain it using an everyday object, then ask your audience for a better analogy.'],
  ['The remix challenge','Share five seconds of your own footage and invite people to write a voiceover. Ask permission to record your favorite reply and credit the writer.'],
  ['Let chat choose','“I have one hour to make something. Should I tackle ___ or ___?” Show a rough example of each and tell chat when you’ll reveal the result.'],
  ['Your first customer','“The first person who believed in my work needed ___.” Show how solving that problem changed what you offer today. Leave their private details out.'],
  ['A better hook','Record the same story twice. Start once with the surprise and once with the question. Ask a friend which first three seconds made them stay.'],
  ['Name the show','Write a one-line description of your dream weekly show. Offer two titles and ask your community to pitch a third.'],
  ['The $0 setup','“If I had to start over with just my phone, here’s what I’d make tonight.” Film one example with gear you already own.'],
  ['Two creators, one idea','Pitch a collaboration in three lines. “I loved your ___. I could bring ___. Together we could show people how to ___.”'],
  ['Teach your shortcut','Screen-record a task you do every day. “This used to take me ___ minutes. Now it takes ___.” Blur private details and explain the shortcut.'],
  ['Beyond the ticker','“If the price chart disappeared for a week, what would our community still make together?” Share your answer and invite one person to build it with you.'],
  ['Behind the logo','Show an early sketch or describe an old name. “We almost went with ___. Then ___ happened.” Ask which version people would pick today.'],
  ['Clip the comeback','Show the mistake first. Stop before the recovery and ask “What would you do here?” Play the next ten seconds and explain your decision.'],
  ['The proof post','Choose one claim in your bio. Find a project, clip or small demo that backs it up. Write a four-word title and let the work do the talking.'],
  ['Your signature move','“People always ask why I ___ in every video.” Show where that habit started and why you kept it.'],
  ['Credit the crew','“This project got better when someone suggested ___.” Share a before and after. Ask before tagging anyone or quoting a private conversation.']
 ]
 const pacific=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'numeric',day:'numeric'})
 function daily(now){
  const [month,day,year]=pacific.format(now).split('/').map(Number)
  const index=Math.floor(Date.UTC(year,month-1,day)/86400000)%prompts.length
  return prompts[index]
 }
 const drop=$('daily-drop'),copy=$('copy-prompt')
 drop.onclick=()=>{
  const [name,body]=daily(Date.now()+clockOffset)
  $('drop-title').textContent=name
  $('drop-body').textContent=body
  $('copy-note').textContent=''
  $('drop').showModal()
 }
 copy.onclick=async()=>{
  try{
   await navigator.clipboard.writeText($('drop-body').textContent)
   $('copy-note').textContent='Prompt copied.'
  }catch{$('copy-note').textContent='Select the prompt above to copy it.'}
 }

 // Fetch once on entry. Only project public fields onto the board. Dates
 // continue to advance locally, and expired offers drop out of the rotation.
 const title=$('board-title'),description=$('board-text'),action=$('board-go')
 const next=$('next-bounty')
 let offers=[],position=0,clockOffset=0,timeout
 function draw(){
  clearTimeout(timeout)
  if(account!==token())return
  const now=Date.now()+clockOffset
  $('drop-name').textContent=daily(now)[0]
  drop.hidden=false
  const current=offers[position]
  offers=offers.filter(x=>x.due>now)
  position=Math.max(0,offers.indexOf(current))
  next.hidden=offers.length<2
  const t=offers[position]
  $('board').hidden=!t
  if(!document.hidden)timeout=setTimeout(draw,t?Math.min(t.due-now,60000):60000)
  if(!t)return
  const min=Math.ceil((t.due-now)/60000)
  const left=min<60?min+'m':min<1440?Math.floor(min/60)+'h '+min%60+'m':Math.floor(min/1440)+'d '+Math.floor(min/60)%24+'h'
  title.textContent=t.total.toLocaleString()+' Buck bounty'
  description.textContent=t.title
  action.textContent=left+' left'
 }
 next.onclick=()=>{position=(position+1)%offers.length;draw()}
 document.addEventListener('visibilitychange',draw)
 draw()
 api('/seasons/tasks').then(({tasks,now})=>{
  if(account!==token()||!Array.isArray(tasks))return
  if(Number.isFinite(now))clockOffset=now-Date.now()
  offers=tasks.filter(t=>t.state==='open'&&t.title&&t.reward>0&&Number.isFinite(t.due))
   .map(t=>({title:t.title,total:t.reward+(t.bonus||0),due:t.due}))
   .sort((a,b)=>a.due-b.due)
  draw()
 }).catch(()=>{/* The free prompt works offline. */})
})()
