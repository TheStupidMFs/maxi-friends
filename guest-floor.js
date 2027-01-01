import {modal} from './moments/dialog.js'
import {period,rooftop} from './rooftop/panorama.js?v=pause1'

export const guestWelcome=`
<div class="roof-home">
 <section class="roof-scene" aria-label="MAXI rooftop">
  <canvas aria-hidden="true" class="sky"></canvas>
  <img class="roof-fooly" src="/rooftop/fooly.png" alt="Fooly wearing a black MAXI shirt at his rooftop desk" width="1101" height="1428" fetchpriority="high">
  <canvas aria-hidden="true" class="glass"></canvas>
  <button type="button" class="roof-motion" aria-label="Pause rooftop animation" hidden>
   <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M7 5v10M13 5v10"/></svg>
  </button>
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
 <div class="roof-loading" aria-hidden="true"></div>
 <section class="roof-crew" aria-label="Creators" hidden>
  <div class="roof-row"><h2 class="roof-crew-label">Meet the crew</h2><button class="roof-all" type="button">See all</button></div>
  <nav class="roof-faces" aria-label="Creator profiles"></nav>
  <p class="roof-empty-status" role="status" hidden></p>
 </section>
 <section class="roof-pick" aria-label="Activities" aria-live="polite" data-spot="pad">
  <a class="roof-feature" href="/maximalist/" data-spot="pad">
   <span class="roof-pixel" aria-hidden="true"></span><span class="roof-what"><small>Arcade</small><strong>Maximalist</strong></span><span class="roof-cta">Play</span>
  </a>
  <button class="roof-feature" type="button" data-spot="coin" aria-haspopup="dialog" hidden>
   <span class="roof-pixel" aria-hidden="true"></span><span class="roof-what"><small>Market pick</small><strong>SOL or BTC?</strong></span><span class="roof-cta">Pick</span>
  </button>
  <button class="roof-feature" type="button" data-spot="cup" aria-haspopup="dialog" hidden>
   <span class="roof-pixel" aria-hidden="true"></span><span class="roof-what"><small>Team challenge</small><strong>Team scores</strong></span><span class="roof-cta">View</span>
  </button>
  <button class="roof-shuffle" type="button" aria-label="Show another activity" title="Show another activity"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h3q3 0 6 6t6 6h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-6q1-3 4-3h2m-3-3 3 3-3 3"/></svg></button>
 </section>
</div>`

function activityDialog(name,html){
 const d=modal(name)
 d.classList.add('roof-activity')
 d.querySelector('section').innerHTML=html
 return d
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
// Keep Play a native link. Only an explicit shuffle changes the activity.
export function setupActivities(root,pickKey,active){
 const picker=root.querySelector('.roof-pick')
 const cards=picker.querySelectorAll('.roof-feature')
 const market=picker.querySelector('[data-spot="coin"]')
 let index=0,choice=''
 try{if(pickKey)choice=sessionStorage.getItem(pickKey)||''}catch{}
 if(!Object.hasOwn(markets,choice))choice=''
 function showChoice(){
  if(!choice)return
  market.querySelector('strong').textContent='You picked '+choice
  market.querySelector('.roof-cta').textContent='Edit'
 }
 showChoice()
 market.onclick=()=>chooseMarket(choice,value=>{
  choice=value
  try{if(active()&&pickKey)sessionStorage.setItem(pickKey,value)}catch{}
  showChoice()
 })
 picker.querySelector('[data-spot="cup"]').onclick=scores
 picker.querySelector('.roof-shuffle').onclick=()=>{
  cards[index].hidden=true
  index=(index+1)%cards.length
  cards[index].hidden=false
  picker.dataset.spot=cards[index].dataset.spot
 }
}
export function setupRooftop(host,identity,memberId){
 const root=host.querySelector('.roof-home'),scene=root.querySelector('.roof-scene')
 const skyButtons=root.querySelectorAll('[data-sky]')
 let mode,manual=false,art,creators,latest=[],settled=false,disposed=false
 const active=()=>!disposed&&root.isConnected&&location.pathname==='/'&&window.MF.token()===identity
 const pickKey=!identity?'maxi.rooftop.pick':Number.isSafeInteger(memberId)?'maxi.rooftop.pick.'+memberId:null
 setupActivities(root,pickKey,active)
 function changeSky(n){
  mode=n
  scene.dataset.time=n
  scene.querySelector('h1').textContent=['GM, Maxis!','Yo, Maxis!','Still up?'][n]
  for(const b of skyButtons)b.setAttribute('aria-pressed',String(+b.dataset.sky===n))
  art?.paint(n)
 }
 function timeCheck(){
  if(!active())return dispose()
  if(manual||document.hidden)return
  const local=period(new Date().getHours())
  if(local!==mode)changeSky(local)
 }
 for(const button of skyButtons)button.onclick=()=>{manual=true;changeSky(+button.dataset.sky)}
 const timer=setInterval(timeCheck,60000)
 document.addEventListener('visibilitychange',timeCheck)
 function dispose(){
  if(disposed)return
  disposed=true
  clearInterval(timer)
  clearTimeout(fallback)
  document.removeEventListener('visibilitychange',timeCheck)
  art?.dispose()
  creators?.dispose?.()
 }
 // Reserve space without claiming anyone is active. Never leave an empty
 // loading strip on a quiet day or if one of the modules fails.
 const pending=root.querySelector('.roof-loading')
 const endLoading=()=>pending.remove()
 const fallback=setTimeout(endLoading,3500)
 const find=root.querySelector('.roof-match')
 find.onclick=()=>location.assign('/district/#people')
 import('./rooftop-people.js?v=return1').then(({setupPeople})=>{
  if(!active())return
  find.onclick=null
  creators=setupPeople(host,identity,memberId)
  creators(latest)
  if(settled)endLoading()
 }).catch(()=>{endLoading();find.onclick=()=>location.assign('/district/#people')})
 changeSky(period(new Date().getHours()))
 try{art=rooftop(scene);art.paint(mode)}catch{scene.classList.add('roof-still')}
 return {update(posts){latest=posts;settled=true;if(active()&&creators){creators(posts);endLoading()}},dispose}
}
