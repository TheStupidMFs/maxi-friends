// Route common requests locally. Never submit a member's question as a search or to a model service.
const shortcut=(message,label,url)=>({message,label,url})
export function guide(question,active){
 const q=question.toLowerCase().replace(/[’']/g,'')
 if(/what can you do|how do i use|^hello$|^hi$/.test(q))return shortcut('I can check who’s live, help you find people and explain rewards. Clock in for market questions like “BTC price”.','Meet people','/district/#people')
 if(/\b(go live|(?:start|host|set up|launch) (?:a |my )?(?:live )?(?:stream(?:ing)?|broadcast(?:ing)?|livestream)|how (?:do|can) i (?:stream|broadcast|livestream)|obs|stream key|creator studio)\b/.test(q))
  return shortcut('Open Creator Studio to set up your channel, connect OBS or schedule your next show.','Creator Studio','/creator-studio/')
 if(/\b(live|streaming|shows|next show|streams?|on air|watch now)\b/.test(q)&&!/\b(price|quotes?|news|markets?|chart)\b/.test(q))return {live:true}
 if(/\b(hand ?shakes?|poke|say hi|connections?|shake back)\b/.test(q))
  return shortcut('Tap Handshake on a profile or post. Once they accept, you can say hi once a day. Your requests and friends are in Handshakes.','Open handshakes','hands')
 if((q.includes('maxi+')||/\b(member(ship)?s?|daily rate|tiers?|nfts?)\b/.test(q))&&!/\b(meet|find|hire)\b/.test(q))
  return shortcut('Your member card shows your tier and daily clock-in reward.','My Membership','/membership/')
 if(/\b(clock|streak|clocking|punch|bucks|rewards?|balance|earn)\b/.test(q))
  return active?shortcut('You’re clocked in for today. Your MAXI ID shows your streak, balance and recent rewards.','See my timecard','#bank'):
   shortcut('Clock in once per Pacific day to collect MAXI Bucks and unlock your personal briefing.','Find the time clock','clock')
 if(/\b(portfolio|holdings|savings|vault)\b/.test(q))
  return active?shortcut('Open your private portfolio and goals on this device.','My portfolio','#money'):shortcut('Clock in to open your private portfolio tools.','Time clock','clock')
 if(/\b(ideas?|pitch|feedback|boiler)\b/.test(q))return shortcut('Share a draft in the Boiler Room and tell people what kind of feedback you want.','Pitch an idea','/boiler/')
 if(/\b(projects?|boardroom)\b/.test(q))return shortcut('Explore public projects and request an introduction in the Boardroom.','Explore projects','/boardroom/')
 if(/\b(jobs?|gigs?|work|hiring|openings?|roles?)\b/.test(q)&&!/\b(report|data|economic|figures)\b/.test(q))
  return shortcut('Browse open roles by skill and select a listing to see how to apply.','Find work','/district/#jobs')
 if(/\b(hire|talent|recruit|designer|developer|editor)\b/.test(q))return shortcut('Search by skill and send a project pitch directly from someone’s card.','Find talent','/district/#talent')
 if(/\b(meet|friends?|connect|network|people|collaborate|members)\b/.test(q)||/^(?:start|help)[?!.]*$/.test(q))
  return shortcut('Start with a shared interest. Find a person in Network, then tap Handshake to introduce yourself.','Meet people','/district/#people')
 if(/\b(inbox|messages?|dms?)\b/.test(q))return shortcut('Continue your conversations in Inbox.','Open Inbox','/inbox')
 if(/\b(profile|bio|avatar|username)\b/.test(q))return shortcut('Open your profile to update the details people see.','My profile','/profile')
 if(/\b(missions?|tasks?)\b/.test(q))return active?shortcut('Mark each mission when you finish it, then check the Store for unlocks.','Today’s missions','#progressHQ'):shortcut('Clock in to see today’s missions.','Time clock','clock')
 return null
}
