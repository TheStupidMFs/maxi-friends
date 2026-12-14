window.cast=[{"name": "Fooly LA", "ground": {"Pose": -2.956382402173606e-05, "Running": 0.09314018712231673, "Walking": 0.09924167269984774}, "url": "./cast/foolydodgerjacket1.glb"}, {"name": "Mager Ice", "ground": {"Pose": -7.359631510846197e-08, "Running": 0.13472372075715341, "Walking": 0.13854132082166365}, "url": "./cast/magericedout.glb"}, {"name": "The Maxi", "ground": {"Pose": -0.0001520785159141367, "Running": 0.1403408207724549, "Walking": 0.17461799171020834}, "url": "./cast/TheMaxi.glb"}, {"name": "Steve", "ground": {"Pose": -9.95555586254976e-08, "Running": 0.07199654395897043, "Walking": 0.08000545619254286}, "url": "./cast/steveglb.glb"}, {"name": "Agent", "ground": {"Pose": -0.00045413373797526847, "Running": 0.09228263475562727, "Walking": 0.09211343571246357}, "url": "./cast/agentglb.glb"}, {"name": "Dave", "ground": {"Pose": 1.7010111638586305e-07, "Running": 0.026361819430986092, "Walking": 0.021571794697181262}, "url": "./cast/daveglb.glb"}, {"name": "Fooly Red", "ground": {"Pose": -5.182903939985328e-08, "Running": 0.06665452316963494, "Walking": 0.06269307365493519}, "url": "./cast/foolyredrolex.glb"}, {"name": "Labia Club", "ground": {"Pose": -1.526651105253101e-07, "Running": 0.06773458714154568, "Walking": 0.06742028672165878}, "url": "./cast/labiaclub.glb"}, {"name": "Atch", "ground": {"Pose": -0.0003429685689000386, "Running": 0.08334112144350217, "Walking": 0.08543481346066177}, "url": "./cast/atchblockbaby.glb"}, {"name": "Noble", "ground": {"Pose": 8.69489978943308e-08, "Running": 0.08419286478076785, "Walking": 0.09399721766297167}, "url": "./cast/NOBLEAVATAR.glb"}, {"name": "Mager", "ground": {"Pose": 6.462360492650881e-08, "Running": 0.07430397739683076, "Walking": 0.0743517550239779}, "url": "./cast/MAGER2.glb"}, {"name": "Ramone", "ground": {"Pose": 2.862930801802423e-07, "Running": 0.08798569470992526, "Walking": 0.06916675828646654}, "url": "./cast/ramoneglb.glb"}, {"name": "Dime", "ground": {"Pose": -6.609687785257112e-05, "Running": 0.08596077131616897, "Walking": 0.06712438590509688}, "url": "./cast/dimeglb.glb"}, {"name": "Magpie", "ground": {"Running": 0.02765650648030679, "Walking": 0.018762858316951823}, "url": "./cast/Magpie.glb"}, {"name": "IcyEuro", "ground": {"Running": 0.005504829528115345, "Walking": 0.0006517258184800543}, "url": "./cast/icyglb.glb"}]
;[
 ['Bean','bean',190,762,484,42,665,211,422,118],
 ['Dime','dime',187,773,488,31,669,214,429,122],
 ['Cryptspice','cryptspice',188,773,488,46,675,220,449,125],
 ['Time 2 Fly','fly',185,775,487,22,666,236,441,117],
 ['Mager','mager',190,773,488,48,675,221,453,122],
 ['Konrad','konrad',187,775,485,30,658,177,402,115],
 ['Fooly','fooly',195,772,494,19,656,215,418,118],
 ['Labia','labia',188,1090,785,26,609,201,355,108],
 ['Shito','shito',190,770,485,48,675,196,414,120],
 ['Wanted','wanted',144,620,380,16,677,130,382,102],
 ['Chow','chow',193,772,481,33,675,210,449,121]
].forEach(([name,key,x,back,side,top,base,chin,hip,radius])=>{
 window.cast.push({name:name+' · Studio',key,x,back,side,top,base,chin,hip,radius,url:'./studio/'+key+'.webp'})
})
