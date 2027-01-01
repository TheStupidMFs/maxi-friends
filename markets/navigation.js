// The same URL describes a first visit, a reload, and Back/Forward.
const tools=['solana','community-watch','discover','radar','overview','spot','tks','pulse','perps','compare','alerts']
const contract=['compare','alerts','radar']
const keys=['tool','coin','vs','range','watch','search','watchlist']

export function readMarket(url){
 const p=url.searchParams
 const query=p.get('search')||''
 const tool=p.get('watchlist')==='1'?'watchlist':query.trim()?'search':
  url.hash==='#community-watch'?'community-watch':tools.includes(p.get('tool'))?p.get('tool'):'solana'
 const coin=p.get('coin')||'SOL'
 return {tool,query:tool==='search'?query.trim():'',coin,peer:p.get('vs')||(coin==='BTC'?'ETH':'BTC'),
  range:['24H','7D','30D'].includes(p.get('range'))?p.get('range'):'24H'}
}
export function marketURL(current,tool,coin,query=''){
 const url=new URL(current)
 for(const k of keys)url.searchParams.delete(k)
 url.hash=''
 if(tool==='community-watch')url.hash='community-watch'
 else if(tool==='watchlist')url.searchParams.set('watchlist','1')
 else if(tool==='search')url.searchParams.set('search',query)
 else if(tools.includes(tool)&&tool!=='solana')url.searchParams.set('tool',tool)
 if(contract.includes(tool)||tool==='solana'&&['BTC','ETH'].includes(coin))url.searchParams.set('coin',coin)
 return url
}

export function marketMenu(nav){
 const menu=nav.querySelector('#other-tools'),more=nav.querySelector('#more-tools')
 const wallet=nav.querySelector('[data-tool=radar]'),saved=nav.querySelector('#saved-coins')
 const compact=matchMedia('(max-width: 760px)')
 function open(expanded){
  menu.hidden=!expanded
  more.setAttribute('aria-expanded',String(expanded))
 }
 function mark(){
  more.classList.toggle('mx-selected',!!menu.querySelector('[aria-pressed=true]'))
 }
 function arrange(){
  if(compact.matches)menu.firstElementChild.append(wallet)
  else saved.before(wallet)
  open(false)
  mark()
 }
 arrange()
 compact.addEventListener('change',arrange)
 more.onclick=()=>open(menu.hidden)
 document.addEventListener('click',ev=>{
  if(!menu.hidden&&!more.contains(ev.target)&&(!menu.contains(ev.target)||ev.target.closest('button,a')))open(false)
 })
 document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&!menu.hidden){ev.preventDefault();open(false);more.focus()}
 })
 nav.addEventListener('focusout',ev=>{if(ev.relatedTarget&&!nav.contains(ev.relatedTarget))open(false)})
 return {close:()=>open(false),select(tool){
  for(const b of nav.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool))
  mark()
 }}
}
