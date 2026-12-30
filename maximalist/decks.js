import {CoinCrew} from './coin-crew.js'
import {OnAir} from './on-air.js'
import {Heritage} from './heritage.js'

// Each run includes one question per topic slot. Rotate the tiers between
// slots, then sort by difficulty. This keeps the same possible score every run.
export const Decks = (() => {
  const bank = { ...CoinCrew, ...OnAir, ...Heritage }
  const levels = [1,2,2,3,3,4,5]
  const sets = [
    {title:'Crypto culture',slots:[
      ['origins','nfts'], ['lingo','chat'], ['solMemes','memes','moreMemes'],
      ['coinNames','coinSymbols'], ['cap','drop','holdings','subsidy'],
      ['solana','solGlossary','ethTerms'], ['years','bitcoin','makers']
    ]},
    {title:'On air',slots:[
      ['channel','brand'], ['memeMix','radio','moreMemes'], ['makers','origins','memes'],
      ['stream','clips','guests'], ['chart','dex','solTerms'],
      ['analytics','fans'], ['twitch','obs']
    ]}
  ]

  function shuffle(values,random) {
    const list=values.slice()
    for(let i=list.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1))
      ;[list[i],list[j]]=[list[j],list[i]]
    }
    return list
  }

  function options(topic,tier) {
    const rows=bank[topic].rows
    const entry=rows[tier-1]
    const others=entry.alternatives || rows.filter(r=>r!==entry).map(r=>r.answer)
    return [entry.answer,...others]
  }

  // Save just the question key and choice order. Always reconstruct the
  // question, correct answer, explanation and source from the local bank.
  function question(topic,tier,order) {
    const group=bank[topic]
    const pool=options(topic,tier)
    const id=[topic,tier,order.join('')].join(':')
    return {...group.rows[tier-1], id, tier, category:group.category,
      choices:order.map(i=>pool[i])}
  }
  function deal(index,previous={},random=Math.random){
    const turn=Number.isInteger(previous?.turn) && previous.turn>=0 ? previous.turn : 0
    const seen={turn:(turn+1)%levels.length}
    const pack=sets[index].slots.map((names,i)=>{
      const tier=levels[(turn+i)%levels.length]
      const key=i+'-'+tier
      for(let t=1;t<=5;t++){
        const k=i+'-'+t
        if(Array.isArray(previous?.[k]))seen[k]=previous[k].filter(n=>names.includes(n))
      }
      let used=seen[key]||[]
      let choices=names.filter(name=>!used.includes(name))
      if(!choices.length){
        choices=names.filter(name=>name!==used.at(-1))
        used=[]
      }
      const topic=previous?.turn==null ? names[0] : choices[Math.floor(random()*choices.length)]
      seen[key]=[...used,topic]
      const others=options(topic,tier).slice(1).map((_,n)=>n+1)
      const order=shuffle([0,...shuffle(others,random).slice(0,3)],random)
      return question(topic,tier,order)
    })
    pack.sort((a,b)=>a.tier-b.tier)
    return {pack,seen}
  }

  function restore(ids,index){
    if(!Number.isInteger(index)||!sets[index]||!Array.isArray(ids)||ids.length!==levels.length)return null
    const slots=sets[index].slots
    const used=new Set()
    const pack=[]
    for(const [i,id] of ids.entries()){
      if(typeof id!=='string'||!/^\w+:[1-5]:[0-4]{4}$/.test(id))return null
      const [topic,tierText,digits]=id.split(':')
      const tier=Number(tierText)
      const slot=slots.findIndex(names=>names.includes(topic))
      if(slot<0||used.has(slot)||tier!==levels[i])return null
      const order=[...digits].map(Number)
      const pool=options(topic,tier)
      if(new Set(order).size!==4||!order.includes(0)||order.some(k=>k>=pool.length))return null
      pack.push(question(topic,tier,order))
      used.add(slot)
    }
    return pack
  }
  return {bank,sets,deal,restore}
})()
