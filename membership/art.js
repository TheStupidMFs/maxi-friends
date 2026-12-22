const paths={
 gift:'M3 12h18V7H3zM5 12v9h14v-9M12 7v14M12 7Q3 7 6 3q3-3 6 4 3-7 6-4 3 4-6 4',
 star:'m12 2 3 6 7 2-5 5 1 7-6-4-6 4 1-7-5-5 7-2z',
 coin:'M12 2a10 10 0 1 0 .01 0M7 16V8l5 5 5-5v8',
 store:'M4 10v11h16V10M2 10l2-7h16l2 7q-2 4-5 0-2 4-5 0-3 4-5 0-3 4-5 0ZM9 21v-6h6v6',
 flip:'M3 13V9a7 7 0 0 1 7-7h1M21 11v4a7 7 0 0 1-7 7h-1M6 7h12v10H6z',
 save:'M4 3h13l4 4v14H3V3ZM8 3v6h8V3M7 21v-7h10v7',
 check:'m4 12 5 5L20 6'
}
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(i=>i.innerHTML=svg(i.dataset.i))
const rooms=[
 ['/studio/','Brand tools','Create posts and graphics. Three free packs a month.'],
 ['/studio/record/','MAXI Studio','Record a podcast with MAXI+ or a verified NFT.'],
 ['/desk/','MAXI Desk','Check your daily brief and creator stats.'],
 ['/markets/?watchlist=1','Watchlist','Follow prices for your favorite markets.'],
 ['/live/','Live streams','Watch a stream or find a creator.'],
 ['/district/','Network','Meet people and find teams.'],
 ['/shift/#store','MAXI Store','Explore rewards for your MAXI Bucks.']
]
export function renderTools(){
 document.querySelector('#benefits .tiles').innerHTML=rooms.map(([href,name,text])=>
  '<a href="'+href+'"><h3>'+name+' <span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></span></h3><p>'+text+'</p></a>').join('')
}
