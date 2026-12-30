import {modal} from './moments/dialog.js'
import {period,rooftop} from './rooftop/panorama.js?v=1'

// The guest warm-up is local. Only the full game can enter a ranked run.
export const warmups=[
  ['Which chain did BONK launch on?', 'Solana', 'Ethereum', 'BONK landed on Solana on Christmas Day in 2022.'],
  ['Which coin uses a dog in a pink hat?', 'WIF', 'DOGE', 'The dog in the pink knit hat is named Achi.'],
  ['Which coin came first?', 'Bitcoin', 'Dogecoin', 'Bitcoin launched in 2009. Dogecoin followed in 2013.'],
  ['What does GM mean in crypto?', 'Good morning', 'Go mint', 'GM is a quick way to say good morning.'],
  ['What’s the ticker for Pudgy Penguins?', 'PENGU', 'PUDGY', 'The Pudgy Penguins token trades as PENGU.'],
  ['What does PFP stand for?', 'Profile picture', 'Post for profit', 'Your PFP is the picture next to your name.']
]

const cup='<svg aria-hidden="true" viewBox="0 0 20 20"><path fill="currentColor" fill-rule="evenodd" d="M4 2h12v2h3v5h-2v2h-3v2h-2v3h3v2H5v-2h3v-3H6v-2H3V9H1V4h3zm-1 4v2h1v1h1V6zm12 0v3h1V8h1V6z"/></svg>'
export const guestWelcome=`
<div class="roof-home">
 <section class="roof-scene" aria-label="MAXI rooftop">
  <canvas aria-hidden="true" class="sky"></canvas>
  <img class="roof-fooly" src="/rooftop/fooly.png" alt="Fooly wearing a black MAXI shirt at his rooftop desk" width="1101" height="1428" fetchpriority="high">
  <canvas aria-hidden="true" class="glass"></canvas>
  <div class="roof-hello">
   <div class="roof-daytime" role="group" aria-label="Change the rooftop scene">
    <button type="button" data-sky="0" aria-label="Morning" title="Morning"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 17h20M6 21h12M5 17a7 7 0 0 1 14 0M12 3v3M3 8l2 2m16-2-2 2"/></svg></button>
    <button type="button" data-sky="1" aria-label="Afternoon" title="Afternoon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg></button>
    <button type="button" data-sky="2" aria-label="Night" title="Night"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 14A9.5 9.5 0 0 1 10 2a10 10 0 1 0 11 12Z"/><path d="M17 3v6M14 6h6"/></svg></button>
   </div>
   <h1>GM, Maxis!</h1>
   <button class="roof-match" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="4"/><path d="M1 21v-1a7 7 0 0 1 14 0v1m1-17a4 4 0 0 1 0 8m2 3q5 0 5 6"/></svg>Find my people</button>
  </div>
 </section>
 <section class="roof-crew" aria-label="Creators" hidden>
  <div class="roof-row"><h2 class="roof-crew-label">Meet the crew</h2><button class="roof-all" type="button">See all</button></div>
  <nav class="roof-faces" aria-label="Creator profiles"></nav>
  <p class="roof-empty-status" role="status" hidden></p>
 </section>
 <section class="roof-pick" aria-label="Quick activities">
  <button class="roof-feature" type="button"><span class="roof-pixel" aria-hidden="true"></span><span class="roof-what" aria-live="polite"></span><span class="roof-cta"></span></button>
  <button class="roof-shuffle" type="button" aria-label="Show another activity" title="Show another activity"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h3q3 0 6 6t6 6h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q1-3 4-3h2m-3-3 3 3-3 3"/></svg></button>
 </section>
</div>`

export function playWarmup(host){
  const stage=host.querySelector('.mf-warm')
  const prompt=stage.querySelector('h2')
  const actions=stage.querySelector('.warm-picks')
  let turn=0
  try{turn=Number(sessionStorage.getItem('maxi.warmup'))||0}catch{}
  if(!Number.isSafeInteger(turn)||turn<0)turn=0
  const [question,answer,other,detail]=warmups[turn%warmups.length]
  prompt.textContent=question
  actions.setAttribute('role','group')
  actions.setAttribute('aria-label','Pick one answer to try Maximalist')
  for(const label of Math.random()<.5?[answer,other]:[other,answer]){
    const button=document.createElement('button')
    button.type='button'
    button.textContent=label
    button.onclick=()=>{
      if(stage.dataset.outcome)return
      const correct=label===answer
      stage.dataset.outcome=correct?'hit':'miss'
      try{sessionStorage.setItem('maxi.warmup',String((turn+1)%warmups.length))}catch{}
      const lead=document.createElement('strong')
      lead.textContent=correct?'Nailed it!':'It’s '+answer+'.'
      prompt.replaceChildren(lead,document.createTextNode(detail))
      actions.setAttribute('aria-label','More Maximalist')
      actions.innerHTML='<a href="/maximalist/">Open arcade</a><a href="/maximalist/#scores">'+cup+' High scores</a>'
      prompt.focus({preventScroll:true})
    }
    actions.append(button)
  }
}

// Only the main game can record a ranked run or issue rewards.
function activityDialog(name,html){
 const d=modal(name)
 d.classList.add('roof-activity')
 d.querySelector('section').innerHTML=html
 return d
}
function quickPlay(){
 const d=activityDialog('Maximalist','<div class="mf-warm"><small>Free warm-up · Unranked</small><h2 tabindex="-1" aria-live="polite"></h2><div class="warm-picks"></div></div><button type="button" class="roof-next">Another question</button><a href="/maximalist/#daily">Play the daily challenge</a>')
 const next=d.querySelector('.roof-next')
 function round(){
  delete d.querySelector('.mf-warm').dataset.outcome
  d.querySelector('.warm-picks').replaceChildren()
  playWarmup(d)
 }
 next.onclick=round
 round()
}
const markets={SOL:'solana',BTC:'bitcoin'}
function chooseMarket(selection,change){
 const d=activityDialog('SOL or BTC?','<p>You can only watch one chart today. Which do you pick?</p><div class="roof-choices"><button data-pick="SOL">SOL</button><button data-pick="BTC">BTC</button></div><div class="roof-result" aria-live="polite"></div><small>Your pick stays on this device.</small>')
 const options=d.querySelectorAll('[data-pick]')
 function reveal(choice){
  for(const b of options)b.setAttribute('aria-pressed',String(choice===b.dataset.pick))
  if(!Object.hasOwn(markets,choice))return
  const a=document.createElement('a')
  a.href='/markets/?asset='+markets[choice]+'&panel=room'
  a.textContent='See the '+choice+' discussion'
  d.querySelector('.roof-result').replaceChildren(a)
 }
 for(const b of options)b.onclick=()=>{reveal(b.dataset.pick);change(b.dataset.pick)}
 reveal(selection)
}
const scores=()=>activityDialog('Maximalist','<p>See who’s leading the arcade on MAXI Friends.</p><a href="/maximalist/#teams">Team standings</a><a href="/maximalist/#scores">Individual high scores</a>')
const cards=[
 ['Arcade','Maximalist','Play','pad'],
 ['Market pick','SOL or BTC?','Pick','coin'],
 ['Team challenge','Team scores','View','cup']
]
export function setupRooftop(host,identity,memberId){
 const root=host.querySelector('.roof-home'),scene=root.querySelector('.roof-scene')
 const feature=root.querySelector('.roof-feature'),skyButtons=root.querySelectorAll('[data-sky]')
 let mode,manual=false,activity,choice='',art,creators,latest=[],disposed=false
 const active=()=>!disposed&&root.isConnected&&location.pathname==='/'&&window.MF.token()===identity
 const pickKey=!identity?'maxi.rooftop.pick':Number.isSafeInteger(memberId)?'maxi.rooftop.pick.'+memberId:null
 try{if(pickKey)choice=sessionStorage.getItem(pickKey)||''}catch{}
 if(!Object.hasOwn(markets,choice))choice=''
 function highlight(){
  const [label,title,action,spot]=cards[activity]
  const picked=activity===1&&choice
  root.querySelector('.roof-pick').dataset.spot=spot
  const small=document.createElement('small'),strong=document.createElement('strong')
  small.textContent=label
  strong.textContent=picked?'You picked '+choice:title
  feature.querySelector('.roof-what').replaceChildren(small,strong)
  feature.querySelector('.roof-cta').textContent=picked?'Edit':action
 }
 function changeSky(n){
  mode=n
  scene.dataset.time=n
  scene.querySelector('h1').textContent=['GM, Maxis!','Yo, Maxis!','Still up?'][n]
  for(const b of skyButtons)b.setAttribute('aria-pressed',String(+b.dataset.sky===n))
  activity=[1,0,2][n];highlight()
  art?.paint(n)
 }
 function timeCheck(){
  if(!active())return dispose()
  if(manual||document.hidden)return
  const local=period(new Date().getHours())
  if(local!==mode)changeSky(local)
 }
 feature.onclick=()=>{
  if(activity===0)quickPlay()
  else if(activity===1)chooseMarket(choice,value=>{
   choice=value
   try{if(active()&&pickKey)sessionStorage.setItem(pickKey,value)}catch{}
   highlight()
  })
  else scores()
 }
 root.querySelector('.roof-shuffle').onclick=()=>{activity=(activity+1)%cards.length;highlight()}
 for(const button of skyButtons)button.onclick=()=>{manual=true;changeSky(+button.dataset.sky)}
 const timer=setInterval(timeCheck,60000)
 document.addEventListener('visibilitychange',timeCheck)
 function dispose(){
  if(disposed)return
  disposed=true
  clearInterval(timer)
  document.removeEventListener('visibilitychange',timeCheck)
  art?.dispose()
  creators?.dispose?.()
 }
 const find=root.querySelector('.roof-match')
 find.onclick=()=>location.assign('/district/#people')
 import('./rooftop-people.js?v=2').then(({setupPeople})=>{
  if(!active())return
  find.onclick=null
  creators=setupPeople(host,identity,memberId)
  creators(latest)
 }).catch(()=>{find.onclick=()=>location.assign('/district/#people')})
 changeSky(period(new Date().getHours()))
 try{art=rooftop(scene);art.paint(mode)}catch{scene.classList.add('roof-still')}
 return {update(posts){latest=posts;if(active())creators?.(posts)},dispose}
}
