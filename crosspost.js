// Only public titles and links. Excludes private notes, Drive URLs, video, meeting links and guest credits.
export async function crosspost(api,source,session,token){
 if(!session||token()!==session||source.sandbox)throw Error('Check the signed-in account.')
 let url,label
 if(source.kind==='Podcast'&&/^[a-f0-9-]{36}$/.test(source.id)){
  label='New podcast'
  url='/studio/record/?episode='+source.id
 }else{
  const section={News:'Updates',Event:'Events',Roadmap:'Roadmap'}[source.kind]
  if(!section||(!source.stuck&&!/^[a-z0-9-]+:[\w.-]+$/.test(source.asset||''))||source.asset?.startsWith('sandbox:'))throw Error('Invalid community.')
  url=(source.stuck?'/c/stuck/':'/c/token/?asset='+encodeURIComponent(source.asset))+'#'+section
  label=source.ticker+' · '+({News:'Update',Event:'Event',Roadmap:'Milestone'}[source.kind])
 }
 const title=String(source.title).trim().replace(/\s+/g,' ').replaceAll('@','＠')
 if(!title)throw Error('Enter a title.')
 return api('/floor/posts',{body:label+' · '+title+'\nhttps://maxifriends.com'+url})
}
