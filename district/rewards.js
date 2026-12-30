export const isBucksAmount=value=>/^[1-9]\d{0,2}$/.test(String(value))&&Number(value)>=5&&Number(value)<=500
export const hasReward=job=>job.pay==='MAXI BUCKS'&&isBucksAmount(job.amount)
export const acceptsInterest=job=>hasReward(job)||job.pay==='FREE'||job.pay==='OTHER'

// Job details preserve original terms. Only explicit Bucks listings offer a reward.
export function rewardLabel(job){
 if(hasReward(job))return job.amount+' MAXI Bucks'
 if(job.pay==='FREE')return 'Unpaid'
 if(job.pay==='OTHER')return job.terms||'See terms'
 return 'Previous payment terms'
}

export function sendBucksLink(id,viewer){
 const person=Number(id)
 if(!Number.isSafeInteger(person)||person<1||!viewer||person===Number(viewer))return ''
 return '<a class="send-bucks" href="/bucks/?tip='+person+'"><i aria-hidden="true" class="mi mi-wallet"></i>Send Bucks</a>'
}
