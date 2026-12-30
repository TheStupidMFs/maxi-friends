const $=id=>document.getElementById(id)
const origin='https://maxi-friends-beta.foolyonsol.workers.dev/maximalist/'
const sessionKey='maxi.employee.session.v1'
function token(){try{return localStorage.getItem(sessionKey)||''}catch{return ''}}
const account=token()
const checkAccount=()=>{if(token()!==account)location.reload()}
addEventListener('storage',checkAccount)
addEventListener('pageshow',checkAccount)

export async function api(path,body,guest=false){
  if(token()!==account)throw new Error('Your account changed. Reload the game.')
  const headers={}
  if(account&&!guest)headers.Authorization='Bearer '+account
  if(body)headers['Content-Type']='application/json'
  const response=await fetch(origin+path,{method:body?'POST':'GET',headers,
    body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(12000)})
  const data=await response.json()
  if(!response.ok||!data.success){
    throw Object.assign(new Error(data.error||'High scores unavailable.'),{status:response.status})
  }
  if(token()!==account)throw new Error('Your account changed. Reload the game.')
  return data
}

function node(tag,text,cls){
  const n=document.createElement(tag)
  if(text)n.textContent=text
  if(cls)n.className=cls
  return n
}
function button(text,fn,cls='light'){
  const b=node('button',text,cls)
  b.type='button'
  b.onclick=fn
  return b
}
function signIn(expired){
  try{
    if(expired&&account&&token()===account)localStorage.removeItem(sessionKey)
    sessionStorage.setItem('maxi.auth.return','/maximalist/#daily')
    sessionStorage.setItem('maxi.guest.signin','1')
    sessionStorage.setItem('mf.chooseLogin','1')
  }catch{ /* The home page still offers sign-in. */ }
  location.assign('/')
}
function toggle(labels,active,change,label){
  const box=node('div','','race-tabs')
  box.role='group'
  box.setAttribute('aria-label',label)
  for(const [key,text] of Object.entries(labels)){
    const b=button(text,()=>{if(key!==active)change(key)},'')
    b.setAttribute('aria-pressed',String(key===active))
    box.append(b)
  }
  return box
}

export function competition({modal,enter,practice}){
  const box=$('lobby')
  let version=0,expired=false
  $('modal').addEventListener('close',()=>{version++})
  function error(e,retry){
    const text=e.status&&e.status<500?e.message:'Can’t reach the scoreboard. Your saved answers will still be there today.'
    box.replaceChildren(node('p',text,'race-note'),button('Try again',retry,'gold'),button('Practice instead',practice,'text'))
  }
  async function open(mode='daily',group='players',period='today'){
    const ticket=++version
    const board=mode==='scores'
    box.replaceChildren(node('p','Loading…','race-note'))
    modal('lobby',board?'High scores':'Daily challenge')
    let data
    try{
      try{data=await api('board?period='+period,undefined,expired)}
      catch(e){
        if(e.status!==401)throw e
        expired=true
        data=await api('board?period='+period,undefined,true)
      }
    }catch(e){
      if(ticket===version)error(e,()=>open(mode,group,period))
      return
    }
    if(ticket!==version)return
    const {day,me}=data,run=me?.run
    const count=run?.history.length||0
    const action=count===7?'View my results':run?'Resume · '+count+' / 7':'Play ranked'
    box.replaceChildren()
    if(board){
      const draw=()=>{
        const periodBar=toggle({today:'Today',week:'This week'},period,p=>open('scores',group,p),'Period')
        const groups=toggle({players:'Players',teams:'Teams'},group,g=>{group=g;draw();box.querySelector('.race-tabs [aria-pressed=true]').focus()},'Leaderboard')
        const list=node('ol','','standings')
        const entries=data[group],isTeam=group==='teams'
        const note=isTeam?'Each team’s top 3 scores per day count.':'One ranked run per player each day.'
        const reset=period==='today'?'Resets at midnight Pacific.':'Totals since Monday, Pacific time.'
        box.replaceChildren(groups,periodBar,node('p',note+' '+reset,'race-note'))
        for(const r of entries){
          const item=node('li')
          item.dataset.rank=r.rank
          const name=node('span')
          const profile=node('a',r.name)
          profile.href=(isTeam?'/teams/':'/people/')+r.id
          name.append(profile)
          const meta=[]
          if(isTeam)meta.push(period==='today'?r.contributors+'/3 slots':r.contributors+(r.contributors===1?' player':' players'))
          if(r.me){
            item.className='mine'
            meta.unshift(isTeam?'Your team':'You')
          }
          if(meta.length)name.append(node('small',meta.join(' · ')))
          item.append(node('b','#'+r.rank),name,node('strong',String(r.score)))
          list.append(item)
        }
        if(!entries.length)box.append(node('p',isTeam?'No teams on the board yet. Play for your crew to take first place.':'No scores yet. Finish all seven to set the first score.','empty-race'))
        else box.append(list)
        box.append(button(count===7?'View my results':'Daily challenge',()=>open('daily'),'gold'))
        if(isTeam)box.append(teamLink())
      }
      draw()
      return
    }
    const label=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
    box.append(node('p',label+'  /  Midnight Pacific reset','race-date'))
    let teamId=null
    if(run){
      const team=me.teams.find(t=>t.id===run.teamId)
      box.append(node('p',(team?team.name:run.teamId?'Team run':'Solo')+' · '+run.score+' points','run-info'))
    }
    if(count===7){
      const rank=data.players.find(r=>r.me)?.rank
      box.append(node('p',rank?'You’re #'+rank+' today. Come back tomorrow for a fresh seven.':'You’ve played today. The next challenge starts at midnight Pacific.','race-note'))
    }else if(!run){
      box.append(node('p','Seven questions. One try today. Finish all seven to post your score under your public profile.','race-note'))
      if(me?.eligible&&me.teams.length){
        const label=node('label','Play for','team-choice')
        const select=node('select')
        select.add(new Option('Just me',''))
        for(const team of me.teams)select.add(new Option(team.name,String(team.id)))
        select.onchange=()=>{teamId=Number(select.value)||null}
        label.append(select)
        box.append(label,node('p','Your pick lasts for today’s run. Your score also counts on the player board.','race-note'))
      }
    }
    if(!me)box.append(button(expired?'Sign in again':'Sign in to play',()=>signIn(expired),'gold'))
    else if(!me.eligible){
      const profile=node('a','Review my profile','team-link')
      profile.href='/profile'
      box.append(node('p','Ranked play needs a public profile. You can still practice.','race-note'),profile)
    }
    else box.append(button(action,async event=>{
      if(run)return enter(run)
      event.currentTarget.disabled=true
      try{
        const result=await api('start',{day,teamId})
        if(ticket===version)enter(result.run)
      }catch(e){if(ticket===version)error(e,()=>open('daily'))}
    },'gold'))
    if(me?.eligible&&!me.teams.length&&!run)box.append(teamLink())
    const links=node('div','','links')
    links.append(button('High scores',()=>open('scores'),'text'),button('Practice',practice,'text'))
    box.append(links)
  }
  function teamLink(){
    const a=node('a','Join or create a Network team','team-link')
    a.href='/teams'
    return a
  }
  return open
}
