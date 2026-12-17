import {day,pacific} from '../community/rules.js'
export const epoch='2026-12-16'
const start=Date.parse(epoch)
const iso=n=>new Date(start+n*day).toISOString().slice(0,10)
export function midnight(date){
 // Pacific midnight always precedes that date's DST switch.
 const eight=Date.parse(date)+8*3600000
 return pacific(eight-3600000)===date?eight-3600000:eight
}
export function calendar(stamp){
 const today=pacific(stamp),offset=Math.floor((Date.parse(today)-start)/day)
 const index=Math.floor(offset/90),n=index+1
 const first=index*90,week=Math.floor(offset/7)
 return {n,today,week,debateEnd:iso(week*7+6),day:offset-first+1,from:iso(first),through:iso(first+89),
  begin:midnight(iso(first)),end:midnight(iso(first+90)),name:n===1?'The Founding Class':'Class '+String(n).padStart(2,'0')}
}
export const topics=[
 'Should creators own their audience data?',
 'Does a project need a token to build a loyal community?',
 'Should builders ship a prototype before they start marketing?',
 'Would you hire someone on a portfolio alone?',
 'Should communities vote on major product decisions?',
 'Should everyone be able to see deleted market predictions?',
 'Is an active community more valuable than a large following?',
 'Should sponsored content be allowed on personal profiles?',
 'Should developers build mobile first?',
 'Should creator payouts be public?',
 'Should a project stay anonymous until launch?',
 'Are live shows a better way to build trust than short clips?',
 'Should long-term contributors have more voting power?'
]
export const cosmetics=[
 ['signal','Signal','Badge',35],['nova','Supernova','Badge',60],['blueprint','Blueprint','Plate',40],
 ['gold','Gold foil','Plate',70],['wire','Wireframe','Art',75],['ticket','First edition','Badge',90,'first'],
 ['prism','Prism','Plate',0,'plus'],['dusk','After hours','Art',0,'plus']
].map(([key,title,slot,cost,limit])=>({key,title,slot,cost,limit}))
export const sectors={'Bitcoin':['BTC'],'Smart contracts':['ETH','SOL','ADA','AVAX','BNB','DOT'],'Payments':['XRP'],'Oracles':['LINK'],'Meme coins':['DOGE']}
export const medals=points=>points>=150?'Pioneer':points>=50?'Builder':points>=5?'Contributor':'Member'
export const title=n=>'Season '+String(n).padStart(2,'0')
export function accuracy(rows){
 const decided=rows.filter(x=>['hit','miss'].includes(x.result))
 const hits=decided.filter(x=>x.result==='hit').length,n=decided.length
 let streak=0,best=0
 for(const c of decided){streak=c.result==='hit'?streak+1:0;best=Math.max(best,streak)}
 const rate=n?hits/n:0,z=1.96
 const score=n?(rate+z*z/(2*n)-z*Math.sqrt((rate*(1-rate)+z*z/(4*n))/n))/(1+z*z/n):0
 return {n,hits,streak,best,rate:n?Math.round(rate*100):null,score}
}
