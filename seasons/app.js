import '../moments/events.js'
import {$,api,token,login,btn,e,link,sign,intro} from './ui.js'
import * as views from './views.js?v=back2'
import {invite} from './invite.js'
import {card,identity} from '../moments/cards.js?v=clear1'
import {cosmetics,medals} from './rules.js'
import {coins} from '../community/rules.js'
import {listen,disconnect} from './room.js'
const pages={
 season:['Season','M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 6 5 6m11-6h4q0 6-5 6M12 15v6m-5 0h10'],
 tasks:['Bounties','M3 7h18v13H3zM9 7V4h6v3M3 11q9 5 18 0M12 13v2'],
 sponsors:['Sponsors','M3 9h5l12-5v16L8 15H3ZM8 9v6m-3 0 2 6h4l-2-6'],
 markets:['Markets','M3 19V5m0 14h18M6 14l5-6 4 4 6-8m-5 0h5v5'],
 social:['Social','M3 4h18v13H10l-5 4v-4H3ZM8 9h8m-8 4h5'],
 audio:['Audio','M3 9v6m4-9v12m5-15v18m5-15v12m4-9v6'],
 career:['Identity','M3 5h18v14H3ZM8 11a2 2 0 1 0 0-4 2 2 0 1 0 0 4M5 16q3-6 6 0m3-6h4m-4 4h4'],
 store:['Store','M4 7h16l1 14H3ZM8 10V6a4 4 0 0 1 8 0v4']
}
const nav=$('#sections'),view=$('#view')
nav.setAttribute('aria-label','MAXI Seasons')
nav.innerHTML=Object.entries(pages).map(([k,[label,path]])=>`<a href="#${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</a>`).join('')
const get=(name,b)=>api('/seasons/'+name,b)
let key,params,data,seq=0,coin='SOL',notice,busy=false
function message(text){
 clearTimeout(notice)
 $('#notice').textContent=text
 $('#notice').hidden=false
 notice=setTimeout(()=>$('#notice').hidden=true,4500)
}
async function details(n){
 if($('#watch')){
  try{
   const wallets=await get('wallets')
   if(seq===n&&$('#watch'))$('#watch').innerHTML=views.walletView(wallets)
  }catch{if(seq===n&&$('#watch'))$('#watch').innerHTML=btn('refresh','Reload wallet feed')}
 }
 if($('#channels')){
  const r=await api('/stream/channels').catch(()=>null)
  if(n===seq&&$('#channels'))$('#channels').innerHTML=r?.channels?.length?r.channels.map(c=>'<option value="'+e(c.uid)+'">'+e(c.displayName)+'</option>').join(''):'<option value="">No channels available</option>'
 }
}
function draw(n){
 view.innerHTML=views[key](data,coin)
 details(n)
 const form=view.querySelector('form[data-action="showcase"]')
 if(form){
  const sync=()=>{
   const count=form.querySelectorAll(':checked').length
   for(const input of form.querySelectorAll('input'))input.disabled=!input.checked&&count>=3
   form.querySelector('button').disabled=!count
   form.querySelector('output').textContent=count+' of 3 selected'+(count===3?' · Uncheck one to swap':count?'':' · Pick at least one')
  }
  form.onchange=sync
  sync()
 }
 if(key==='season'&&data.mine){
  const stored='mx.badge.'+data.viewer+'.'+data.s.n
  const before=Number(localStorage.getItem(stored)||0),points=data.mine.points
  if(points>before){
   if(medals(points)!==medals(before))document.dispatchEvent(new CustomEvent('maxi:moment',{detail:{kind:'Season badge',text:medals(points)+' · '+points+' points'}}))
   localStorage.setItem(stored,String(points))
  }
 }
}
async function route(keep=false){
 document.querySelector('#pass')?.close()
 const n=++seq,session=token(),before=scrollY
 if(!keep){disconnect();window.scrollTo(0,0);$('#notice').hidden=true}
 const [k,q]=location.hash.slice(1).split('?')
 key=Object.hasOwn(pages,k)?k:'season';params=new URLSearchParams(q)
 if(!keep)coin=coins.includes(params.get('coin'))?params.get('coin'):'SOL'
 const label=pages[key][0]
 document.title=(key==='season'?'MAXI Seasons':label)+' · Maxi Friends'
 for(const a of nav.children)a.setAttribute('aria-current',a.hash==='#'+key?'page':'false')
 if(!session&&(['audio','store'].includes(key)||key==='career'&&!params.has('id'))){
  view.innerHTML=intro(label,'Sign in to open this feature.',sign())+link('#season','Back to Seasons')
  return
 }
 if(!keep)view.innerHTML='<div class="skeleton" role="status">Loading '+label+'…</div>'
 try{
  const result=await get(key+(key==='career'&&params.has('id')?'?id='+Number(params.get('id')):''))
  if(n!==seq||token()!==session)return
  data=result
  draw(n)
  if(keep)scrollTo(0,before)
 }catch(err){
  if(n===seq)view.innerHTML=intro('Couldn’t open '+label,window.MF.viewError(err),btn('refresh','Try again'))+link('#season','Back to Seasons')
 }
}
const warnings={
 join:'Join this season with your public profile? Your score will include eligible activity since day one.',
 leave:'Remove yourself from the current season standings?',
 back:'Reserve 10 MAXI Bucks? The host picks one winner who gets the full pool. You can no longer enter. You get your 10 Bucks back if canceled or no winner is chosen.',
 cancel:'Cancel this bounty and return the reserved Bucks?',
 award:'Award this submission the full bounty? This is final.',
 choose:'Make this entry public as the winner? This is final.',
 hide:'Remove this argument for the rest of the week?',
 approved:'Publish this sponsored feature for the season?',
 declined:'Decline or remove this sponsored feature?',
 end:'Close this room and disconnect everyone?',
 cancelShow:'Remove the awards broadcast listing?'
}
async function action(el,kind,arg,fields={}){
 if(busy)return
 if(kind==='login')return login()
 if(kind==='account')return document.dispatchEvent(new Event('maxi:account'))
 if(kind==='idcard'&&data.own)return card(identity(data))
 if(kind==='invite')return invite(data)
 if(kind==='refresh')return route(true)
 const n=seq,session=token()
 const path=['follow','forget'].includes(kind)?'wallets':key
 const body={action:kind,...fields}
 const [target,peer]=arg.split('/')
 if(kind==='join')body.season=+arg
 if(kind==='show')body.starts=new Date(fields.starts).getTime()
 if(kind==='prefs')for(const x of ['online','visits','earnings'])body[x]=!!fields[x]
 if(kind==='speak')body.week=+arg
 if(kind==='sentiment'){body.choice=arg;body.coin=coin}
 if(kind==='forget')body.address=arg
 if(path==='store')body.item=arg
 if(path==='audio')body.room=arg
 if(path==='tasks'&&kind==='back')Object.assign(body,{amount:10,confirm:true})
 if(path==='tasks'&&arg)body.task=target
 if(path==='sponsors'&&arg)body.promo=+target
 if(peer)body.peer=+peer
 if(['vote','hide'].includes(kind))body.peer=+arg
 const warning=kind==='buy'?'Spend '+cosmetics.find(c=>c.key===arg).cost+' MAXI Bucks and equip this design?':
 kind==='create'&&key==='tasks'?'Reserve '+fields.reward+' MAXI Bucks and publish this bounty?':warnings[kind]
 if(warning&&!confirm(warning))return
 busy=true;el.disabled=true
 const valid=()=>n===seq&&session===token()
 try{
  if(kind==='listen'){
   const room=data.rooms.find(x=>x.id===arg)
   return await listen(room,data.viewer,valid)
  }
  const result=await get(path,body)
  if(!valid())return
  if(kind==='prefs')document.dispatchEvent(new Event('sx-presence'))
  if(kind==='create'&&key==='audio'){
   await route(true)
   if(key==='audio'&&session===token()){
    const room=data.rooms.find(x=>x.id===result.room)
    if(room)await listen(room,data.viewer,()=>key==='audio'&&token()===session)
   }
   return
  }
  message(({join:'You’re in!',back:'10 Bucks added to the prize',award:'Bounty awarded',buy:'Purchased and equipped',submit:'Work sent',speak:'Argument posted',propose:'Submitted for review',follow:'Address followed',enter:'Entry submitted'})[kind]||'Saved')
  if(path==='wallets')await details(n)
  else await route(true)
 }catch(err){
  if(!valid())return
  if(kind==='join'&&err.message==='A public profile is required.'){
   if(!$('#join-help'))$('.arena').insertAdjacentHTML('afterend',
    '<div class="season-line" id="join-help" role="alert"><span>Joining requires a public profile. You can change visibility in My account.</span>'+btn('account','My account')+'</div>')
   $('#join-help button').focus()
  }else message(err.message)
 }
 finally{busy=false;el.disabled=false}
}
view.addEventListener('submit',ev=>{
 const f=ev.target
 if(!f.dataset.action)return
 ev.preventDefault()
 action(f.querySelector('button[type=submit]')||f.querySelector('button.primary'),f.dataset.action,f.dataset.id,Object.fromEntries(new FormData(f)))
})
view.addEventListener('click',ev=>{
 const jump=ev.target.closest('[data-market-jump]')
 if(jump){
  const target=view.querySelectorAll('.columns > div > .box')[Number(jump.dataset.marketJump)]
  if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'})}
 }
 const el=ev.target.closest('[data-run]')
 if(el)action(el,el.dataset.run,el.dataset.id)
})
view.addEventListener('change',ev=>{
 if(ev.target.id==='coin'){
  coin=ev.target.value
  const mirror=document.createElement('div')
  mirror.innerHTML=views.markets(data,coin)
  $('#coin').closest('.box').replaceWith(mirror.querySelector('#coin').closest('.box'))
  $('#coin').focus({preventScroll:true})
 }
})
window.addEventListener('hashchange',()=>route())
window.addEventListener('storage',ev=>{if(!ev.key||ev.key==='maxi.employee.session.v1')route()})
window.addEventListener('pagehide',disconnect)
window.addEventListener('pageshow',ev=>{if(ev.persisted)route()})
route()

