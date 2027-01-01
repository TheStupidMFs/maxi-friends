// A normal punch writes attendance and the ledger together. The claim endpoint
// also returns today's award for repeats, so only the punch decides freshness.
export function streakMilestone(streak){
 return [3,7,14,30,60,90,180,365].includes(streak)||streak>0&&streak%100===0
}

export function shiftReceipt(punch,shift,today){
 if(!shift?.active||shift.today!==today)return null
 const fresh=punch?.alreadyClockedIn===false
 const streak=Number.isSafeInteger(shift.streak)&&shift.streak>0?shift.streak:0
 const run=streak?streak+'-day streak':'Shift recorded'
 if(!fresh)return {title:punch?.alreadyClockedIn===true?'Already clocked in':'Clocked in',run,extra:'',type:'saved'}
 const title=streakMilestone(streak)?'Streak milestone':shift.total===1?'First shift':'Clocked in'
 const paid=Number.isSafeInteger(shift.award)&&shift.award>0
 const extra=paid?'+'+shift.award+' MAXI Bucks':Number.isSafeInteger(shift.total)&&shift.total>1?shift.total+' shifts logged':''
 return {title,run,extra,type:paid?'bucks':'streak'}
}

// Share just the public-facing copy with the existing, opt-in sound and
// notification handlers. The opening dialog has its own live region.
export function announceShift(receipt,quiet=false){
 if(!receipt)return
 const text=[receipt.run,receipt.extra].filter(Boolean).join(' · ')
 document.dispatchEvent(new CustomEvent('maxi:moment',{detail:{
  kind:'Opening bell',text,clock:receipt,quiet:quiet||receipt.type==='saved'
 }}))
}
