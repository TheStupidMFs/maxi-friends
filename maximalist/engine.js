// Pure scoring rules. The Worker applies them independently of the browser.
export const MaxiGame = (() => {
  const playMs=25_000
  const tiers=Object.freeze([
    {name:'Miss',points:0},
    {name:'Casual',points:10},
    {name:'Clocked In',points:30},
    {name:'Degen',points:60},
    {name:'Certified MF',points:85},
    {name:'Maximalist',points:100}
  ].map(Object.freeze))

  function create(pack,now,timed=false,set=0){
    return {packIds:pack.map(q=>q.id),set,timed,index:0,phase:'play',
      deadline:timed?now+playMs:0,score:0,history:[]}
  }
  function result(q,pick){
    const reason=pick===null?'timeout':q.choices[pick]===q.answer?'hit':'miss'
    const tier=reason==='hit'?q.tier:0
    return {pick,reason,tier,points:tiers[tier].points}
  }
  function step(pack,state,action,now){
    if(state.phase==='done'||action.index!==state.index)return state
    if(state.phase==='reveal'){
      if(action.type!=='next')return state
      if(state.index+1===pack.length)return {...state,phase:'done'}
      return {...state,index:state.index+1,phase:'play',deadline:state.timed?now+playMs:0}
    }
    const expired=state.timed&&now>=state.deadline
    const q=pack[state.index]
    if(!expired&&(action.type!=='choose'||!Number.isInteger(action.pick)||
        action.pick<0||action.pick>=q.choices.length))return state
    const entry=result(q,expired?null:action.pick)
    // Even in timed play the explanation stays put until Next.
    return {...state,phase:'reveal',deadline:0,score:state.score+entry.points,
      history:[...state.history,entry]}
  }

  function valid(pack,state){
    if(!pack||!state||!Array.isArray(state.packIds)||state.packIds.length!==pack.length||
        !pack.every((q,i)=>state.packIds[i]===q.id))return false
    const {phase,timed,index,deadline,history,score}=state
    if(typeof timed!=='boolean'||!Number.isInteger(index)||index<0||index>=pack.length||
       !['play','reveal','done'].includes(phase)||(phase==='done'&&index!==pack.length-1)||
       !Number.isSafeInteger(deadline)||(phase==='play'&&timed?deadline<=0:deadline!==0)||
       !Array.isArray(history)||history.length!==index+(phase==='play'?0:1))return false
    let total=0
    for(const [i,item] of history.entries()){
      if(!item)return false
      const {pick}=item
      if(pick===null?!timed:(!Number.isInteger(pick)||pick<0||pick>=pack[i].choices.length))return false
      const expected=result(pack[i],pick)
      if(item.reason!==expected.reason||item.tier!==expected.tier||item.points!==expected.points)return false
      total+=expected.points
    }
    return total===score
  }
  return Object.freeze({create,step,valid,tiers,playMs})
})()
