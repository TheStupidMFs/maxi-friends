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
 {name:'My watchlist',tint:'#d6e6ff',text:'Follow the coins you care about in Markets.',
 art:'<g transform="rotate(-7 130 66)"><rect x="66" y="29" width="121" height="83" rx="10" fill="#1641cf"/><rect x="72" y="22" width="121" height="83" rx="10" fill="#fffdf4"/><path d="M73 39h118M83 31h1m7 0h1m7 0h1M86 91h95" /><path d="m86 78 22-17 15 9 26-24 23 11" stroke="#174ce4" stroke-width="6"/></g><circle cx="165" cy="66" r="28" fill="#ffdb38"/><circle cx="165" cy="66" r="21" fill="#9de0ff"/><path d="m149 76 12-12 7 4 12-15" stroke-width="5"/><path d="m180 90 9-8 25 22q4 6-7 12z" fill="#ff5448"/>',
 },
 {name:'Live',tint:'#ffe1d6',text:'Find a creator and join a live chat.',
 art:'<path d="M80 91V57q0-19 19-19h59q20 0 20 19v34" fill="#fe6455"/><path d="M99 62h1m15-10h1m15 10h1m16-10h1m14 10h1" stroke-width="5"/><path d="M75 97h16l-5 14h-9zM168 97h16l-2 14h-9z" fill="#19264c"/><path d="M65 73q-12-25 12-24 14 0 15 26h74q3-31 20-26 17 5 7 24v19q0 9-9 9H74q-9 0-9-9z" fill="#ef4434"/><rect x="89" y="72" width="80" height="18" rx="8" fill="#ff9782"/><path d="M89 80v14m80-14v14"/><path d="M144 19q0-7 8-7h40q9 0 9 8v18q0 7-9 7h-20l-14 10 1-10h-6q-9 0-9-8z" fill="#ffde43"/><path d="m165 21 15 8-15 8z" fill="#163dd0"/>',
 },
 {name:'Network',tint:'#d4eedf',text:'Find collaborators and meet other founders.',
 art:'<g transform="rotate(-14 105 65)"><rect x="62" y="19" width="80" height="92" rx="10" fill="#2454ee"/><circle cx="101" cy="56" r="24" fill="#fff7de"/><circle cx="101" cy="51" r="9" fill="#ffcb3c"/><path d="M84 72q15-23 34 0-17 16-34 0" fill="#ffcb3c"/><path d="M83 93h36" stroke="white"/></g><g transform="rotate(11 160 65)"><rect x="124" y="23" width="75" height="88" rx="10" fill="#fff9e2"/><circle cx="161" cy="60" r="23" fill="#ffd735"/><circle cx="161" cy="56" r="9" fill="#f97953"/><path d="M144 76q17-22 34 0-17 15-34 0" fill="#f97953"/><path d="M144 95h34"/></g><circle cx="122" cy="87" r="16" fill="#5edeab"/><path d="M115 87h14m-7-7v14"/>',
 },
 {name:'MAXI Store',tint:'#ffedb7',text:'Use MAXI Bucks to personalize your ID.',
 art:'<g transform="rotate(8 130 72)"><path d="m84 56 92-1v50H84z" fill="#ffb419"/><path d="M120 54h20v51h-20z" fill="#ea4539"/><rect x="77" y="39" width="106" height="23" rx="4" fill="#ffe363"/><path d="M120 39h20v23h-20z" fill="#ff6552"/><path d="M130 39q-44 0-31-20 14-11 31 20 17-31 31-20 13 20-31 20Z" fill="#ff5440"/><circle cx="165" cy="85" r="26" fill="#1846dd"/><path d="m165 68 5 11 12 2-9 8 3 12-11-6-11 6 2-12-9-8 13-2z" fill="#ffe036"/></g>',
 }
]
function artwork(r){
 return '<div class="art" style="--tint:'+r.tint+'"><svg aria-hidden="true" viewBox="0 0 260 128"><ellipse cx="131" cy="112" rx="74" ry="6" fill="#1826501c"/><g stroke="#131e3f" stroke-width="3.3" stroke-linejoin="round" stroke-linecap="round" fill="none">'+r.art+'<path d="m44 37 3 9 8 3-8 3-3 9-3-9-8-3 8-3zm171 24 3 7 8 3-8 3-3 7-3-7-8-3 8-3z" fill="#fffef0"/><path d="m201 27 7-7m-2 14 9-1M54 87l-9 7m13-1-2 7"/></g></svg></div>'
}
export function renderTools(){
 const links=["/markets/?watchlist=1","/live/","/district/","/shift/#store"]
 document.querySelector(".tiles").innerHTML=rooms.map((r,i)=>'<a href="'+links[i]+'">'+artwork(r)+'<h3>'+r.name+'</h3><p>'+r.text+'</p></a>').join("")
}
