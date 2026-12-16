export const coins='BTC ETH SOL XRP DOGE ADA AVAX LINK BNB DOT'.split(' ')
export const themes=['Cobalt','Marigold','Cherry','Midnight']
export const periods=[1,7,30,90]
export const day=86400000
export const pacific=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms)
export function badges(s){
 const earned=[]
 if(s.projects)earned.push('Collaborator')
 if(s.feedback>=3)earned.push('Critic')
 if(s.days>=7)earned.push('Regular')
 if(s.pitches)earned.push('Builder')
 if(s.decided>=5)earned.push('On record')
 return earned
}
export function summary(calls){
 const closed=calls.filter(x=>x.result==='hit'||x.result==='miss')
 const hits=closed.filter(x=>x.result==='hit').length
 const byCoin=new Map()
 for(const x of closed){
  const stat=byCoin.get(x.coin)||{coin:x.coin,hits:0,n:0}
  stat.n++
  if(x.result==='hit')stat.hits++
  byCoin.set(x.coin,stat)
 }
 return {decided:closed.length,hits,open:calls.filter(x=>x.result==='open').length,
  unscored:calls.filter(x=>x.result==='void').length,
  best:[...byCoin.values()].filter(x=>x.n>=3).sort((a,b)=>b.hits/b.n-a.hits/a.n||b.n-a.n)[0]||null,
  avg:closed.length?Math.round(closed.reduce((n,c)=>n+c.days,0)/closed.length*10)/10:null}
}
