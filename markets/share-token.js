import {tokenID,site,gateway,shortAddress} from './share-id.js?v=card1'
import {communityCard} from './share-list.js?v=card2'

const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="'+path+'"/></svg>'
const shareIcon=icon('M12 15V3m-5 5 5-5 5 5M5 11H3v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-9h-2')
const copyIcon=icon('M9 8h10q2 0 2 2v9q0 2-2 2H9q-2 0-2-2v-9q0-2 2-2ZM16 5V4q0-2-2-2H5Q3 2 3 4v10q0 2 2 2')
const ticker=s=>typeof s==='string'&&/^[a-z0-9._-]{1,24}$/i.test(s)?s.toUpperCase():''
export function shareButton(asset,compact=false){
 const dex=asset.chainId||asset.tokenAddress||asset.assetKey?.includes(':')
 const target=dex&&asset.chainId==='spot'?null:dex?tokenID(asset.chainId,asset.tokenAddress):tokenID('spot',asset.id)
 if(!target||target.key&&asset.assetKey&&target.key!==asset.assetKey)return ''
 const symbol=target.symbol||ticker(asset.symbol)
 return '<button type="button" class="mx-share-token'+(compact?' mx-compact':'')+'" aria-haspopup="dialog" aria-label="Share '+(symbol?'$'+symbol:'token')+'" data-network="'+target.network+'" data-token-id="'+target.id+'" data-ticker="'+symbol+'">'+shareIcon+(compact?'':'<span>Share</span>')+'</button>'
}

function shareDialog(button,target){
 const symbol=target.symbol||ticker(button.dataset.ticker)
 const label=symbol?'$'+symbol:'token'
 // Prebuilt cards have a short first-party URL. Addresses outside that catalog
 // use the same public card service as posts, with no session or referral data.
 const fixed=target.network==='spot'||communityCard(target)
 const link=fixed?site+target.path+'/':gateway+target.path
 const image=link+(fixed?'':'/')+'card.png'
 const dialog=document.createElement('dialog')
 dialog.id='mx-token-share'
 dialog.setAttribute('aria-labelledby','mx-share-head')
 dialog.innerHTML='<div class="mts-box"><div class="mts-head"><h2 id="mx-share-head"></h2><button id="mx-share-close" type="button" aria-label="Close share dialog" autofocus>'+icon('m6 6 12 12M6 18 18 6')+'</button></div>'+
 '<div class="mts-card"><span>Loading preview…</span><img referrerpolicy="no-referrer" hidden></div>'+
 '<p id="mx-share-identity"></p><label for="mx-share-url">Market link</label><input readonly id="mx-share-url" type="text" spellcheck="false">'+
 '<div class="mts-actions"><button type="button" id="mx-copy-token">'+copyIcon+'Copy link</button><button type="button" id="mx-send-token">'+shareIcon+'Share…</button>'+
 '<a id="mx-share-x" target="_blank" rel="noopener noreferrer" aria-label="Compose a post on X">Post on X</a></div><p role="status" id="mx-share-status"></p></div>'
 const get=q=>dialog.querySelector(q),field=get('#mx-share-url'),status=get('#mx-share-status'),send=get('#mx-send-token')
 const title=label+' on MAXI Friends'
 get('#mx-share-head').textContent='Share '+label
 get('#mx-share-identity').textContent=target.key?target.network.toUpperCase()+'  ·  '+shortAddress(target.id)+'  ·  Check the contract before swapping.':'Opens the '+target.name+' market on MAXI Friends.'
 function destination(url){
  field.value=url
  get('#mx-share-x').href='https://twitter.com/intent/tweet?'+new URLSearchParams({text:title,url})
 }
 destination(link)
 const preview=get('.mts-card img'),note=get('.mts-card span')
 preview.alt=title
 preview.onload=()=>{preview.hidden=false;note.hidden=true}
 preview.onerror=()=>{
  // Never strand the recipient at a broken card endpoint.
  destination(target.market)
  note.textContent='Preview unavailable. You can still share the direct market link.'
 }
 preview.src=image
 field.onclick=()=>field.select()
 function manual(){
  field.focus()
  field.select()
  field.setSelectionRange(0,field.value.length)
  status.textContent='Link selected. Copy it from the field above.'
 }
 get('#mx-copy-token').onclick=async()=>{
  try{
   await navigator.clipboard.writeText(field.value)
   status.textContent='Link copied.'
  }catch{manual()}
 }
 send.hidden=typeof navigator.share!=='function'
 send.onclick=async()=>{
  try{await navigator.share({title,url:field.value})}
  catch(e){if(e.name!=='AbortError')manual()}
 }
 get('#mx-share-close').onclick=()=>dialog.close()
 dialog.onclick=event=>{if(event.target===dialog)dialog.close()}
 dialog.onclose=()=>{
  dialog.remove()
  // A data refresh can replace the original chart while the dialog is open.
  const opener=button.isConnected?button:Array.from(document.querySelectorAll('button.mx-share-token')).find(b=>
   b.dataset.network===target.network&&b.dataset.tokenId===target.id&&b.getClientRects().length)
  opener?.focus({preventScroll:true})
 }
 document.body.append(dialog)
 dialog.showModal()
}
let listening=false
export function installSharing(){
 if(listening)return
 listening=true
 document.addEventListener('click',event=>{
  const button=event.target.closest('button.mx-share-token')
  if(!button||document.getElementById('mx-token-share'))return
  const target=tokenID(button.dataset.network,button.dataset.tokenId)
  if(target)shareDialog(button,target)
 })
}
