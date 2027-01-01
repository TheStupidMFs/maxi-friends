// Display milestones for the whole Floor. No rewards or account state are involved.
const tiers = [3,5,10,15,25,50,75,100,150,200,250,500,750]
for (let scale=1000; Number.isSafeInteger(scale); scale*=10) {
  for (const step of [scale,2*scale,5*scale]) if (Number.isSafeInteger(step)) tiers.push(step)
}

export function clockGoal(count) {
  if (!Number.isSafeInteger(count) || count<0) return null
  const i = tiers.findIndex(goal=>goal>count)
  // If the next threshold cannot be represented safely, skip the display.
  return i<0 ? null : {count, reached:i ? tiers[i-1] : 0, next:tiers[i]}
}

function validDay(day) {
  if (typeof day!=='string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return false
  const start = new Date(day+'T00:00:00Z')
  return Number.isFinite(+start) && start.toISOString().slice(0,10)===day
}

function validGoal(value) {
  const goal = clockGoal(value?.count)
  return goal && value.reached===goal.reached && value.next===goal.next
}

// The server supplies the Pacific date. A first observation or rollover sets a
// baseline, and a jump across several thresholds celebrates just the highest.
export function crossing(previous,current) {
  if (!validDay(previous?.day) || previous.day!==current?.day ||
      !validGoal(previous) || !validGoal(current)) return 0
  return current.reached>previous.reached ? current.reached : 0
}
