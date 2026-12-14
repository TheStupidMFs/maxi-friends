// Fictional campfire scenes. Each stage has one fixed visitor so a reload
// preserves the encounter even when the climber switches devices.
const tales=[
 [20,'Konrad','You found the only place on this mountain with a signal. I told chat I was going outside. They think this is a green screen.','Keep the camera rolling','Check the trail cam','Chat saw that. Now they want a summit stream.'],
 [15,'Bean','I left a blue beret up here last week. If it comes flying past you, we’re both going the wrong way.','Watch the wind','Offer a spare hat','See that mint shelf? Best seat on the mountain.'],
 [21,'Fooly','Somebody said the top was lonely. So I brought two cups.','Take a cup','Bring a third','Save a spot for whoever’s right behind you.'],
 [22,'Labia','I hauled a whole cart of towels up here and you still wiped your hands on your pants.','Trade for a towel','Ask about the cart','Dry hands, good grip. Tell your friends I deliver.'],
 [18,'Time 2 Fly','MAXI Mart sent me up here with a delivery. The address just says “above the clouds.”','Point up','Read the receipt','Of course they ordered ice.'],
 [19,'Mager','I was drawing the skyline. Then the clouds moved. Hold still, you’re in this one.','Strike a pose','Wave at the valley','There. Your first mountain portrait.'],
 [23,'Shito','I called bank off the cliff and the ball disappeared. If it hits base camp, that’s three points.','Count it','Call a rematch','First one to the next flag gets possession.'],
 [17,'Cryptspice','Everyone wants my soup recipe. I wrote it on the back of the map.','Read the map','Taste the soup','Secret ingredient? A little patience at the rest holds.'],
 [16,'Dime','That shortcut costs one good leap. I’ll spot you from here.','Take the dare','Study the gap','Get your grip back before you jump.'],
 [24,'Wanted','That poster at the last shelter? Terrible likeness. My hat is way brighter.','Hide the poster','Ask for a signature','If anyone asks, I was at the beach.'],
 [25,'Chow','I came up for the sunrise. I stayed because the next one might be better.','Sit for a minute','Share breakfast','On a clear day you can see the whole route from here.']
]
const alternate=[
 'That camera is pointed at a chair. Somehow the chair has more viewers than me.',
 'Perfect. If the other one comes back we can start a lost and found.',
 'Good call. Someone just came over the ridge.',
 'Four good wheels and a complete disregard for gravity.',
 'It says “leave at door.” You see a door anywhere?',
 'Now it looks like you’re holding the sun. Stay there.',
 'All right, but this time you’re fetching the ball.',
 'Careful. I used the whole pepper.',
 'Watch the orange stone. Wait until you can reach it in one move.',
 'Make it out to “a completely unrelated bystander.”',
 'You brought breakfast? I’m staying for lunch.'
]
// Each returning climber has a second scene higher up the mountain.
const returns=[
 ['I finally got outside. Now the cabin has the exact same wallpaper as my room.','Show chat','Open the door','They’re calling it a room tour.','Wait. That’s my hallway.'],
 ['I found the beret. A bird was sitting on it.','Ask for it back','Let it keep it','It wants two crackers and a ride down.','That bird’s got style.'],
 ['Remember that extra cup? People keep passing it up the mountain.','Sign the cup','Pass it on','Right there next to my name.','See you at the last fire.'],
 ['The towels sold out. I’m renting out a square foot of sunshine now.','Reserve a spot','Check the forecast','You’re booked for sunrise.','Cloudy? Good thing I kept one towel.'],
 ['The delivery came back. Wrong mountain.','Offer a hand','Check the label','You take the ice. I’ll carry the receipt.','Oh. They meant the rooftop.'],
 ['The drawing froze to the window. Now this place has stained glass.','Add a star','Trace the ridge','Right there over the cabin.','That’s where you stood last time.'],
 ['That echo you hear is my ball bouncing back up.','Catch the pass','Call timeout','Clean catch. You’re on the team.','Good. I need a minute.'],
 ['Somebody drew a trail straight through the soup recipe.','Follow the line','Read the margins','It ends at the stove. Figures.','The secret ingredient is under the compass.'],
 ['The shortcut looped right back here. We’ve got time for one more cup.','Pour two','Take the long route','That’s the best call I’ve heard all day.','I’ll race you to the flag.'],
 ['Somebody put my poster on the summit flag. That’s a lot of exposure.','Turn it around','Fix the colors','Thanks. Now the valley can see it.','Finally. That’s the right shade of pink.'],
 ['I counted eleven sunrises. I only packed for one.','Watch another','Point to the summit','I knew you’d say that.','I bet the view is even better up there.']
]
export const inns=Array.from({length:21},(_,stage)=>{
 const i=stage*5%tales.length
 return {stage,n:stage?stage*50+10*(1+(stage*7+Math.floor(stage/3))%4):3,
  story:stage<11?[...tales[i],alternate[i]]:[...tales[i].slice(0,2),...returns[i]]}
})
export const visitor=n=>inns.find(t=>t.n===n)
export const hut=n=>n>=0&&n<1050&&n%10===0
export const stop=n=>hut(n)||!!visitor(n)
export function stock(p){
 if(p.mode!=='walk'||!stop(p.n)||p.stocked===p.n||p.tea>=2)return false
 p.stocked=p.n;p.tea++;return true
}
export function meet(p){
 const v=visitor(p.n)
 if(!v||p.mode!=='walk'||(p.met&(1<<v.stage)))return false
 p.met|=1<<v.stage
 return true
}
export function sip(p){
 if(!p.tea||p.mode!=='cling'||p.grip>=100)return false
 p.tea--;p.grip=Math.min(100,p.grip+45);p.flash='Hot tea · Grip restored';p.notice=2
 return true
}

// Only matching original GLBs appear in person. Other guests call over the radio.
export const inPerson=story=>[16,19,21,22].includes(story?.[0])
