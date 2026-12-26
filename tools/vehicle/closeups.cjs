/* Close-up pictures of the vehicle at nine points of the flight.
 *   node viewer/build.mjs --debug && node tools/vehicle/closeups.cjs <folder> [all | letters, e.g. a,d] */
const {chromium}=require('playwright');const [,,out,only,extra='']=process.argv;
const base=require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../../viewer/dist/starship-viewer.debug.html')).href+'?shot=1&ui=0'+extra;
const T=[
['a-booster-engines',320,'booster',[4,-13,5],[0,0,0],42],
['b-stack-t30',30,'booster',[90,30,150],[0,60,0],50],
['c-ship-engines',545,'ship',[4,-12,5],[0,0,0],42],
['d-raptor-close',320,'booster',[5.4,-1.6,-1],[2.2,2,0],55],
['e-booster-return',378,'booster',[70,20,90],[0,36,0],40],
['f-hotstage',138,'ship',[25,0,30],[0,-1,0],50],
['g-ship-coast',545,'ship',[20,35,45],[0,25,0],50],
['h-landing',700,'ship',[-60,10,-60],[0,22,0],45],
['j-fins',320,'booster',[14,75,14],[2,64,2],45]];
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const p=await b.newPage({viewport:{width:1000,height:800}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()=='error'||m.type()=='warning')console.log(m.text().slice(0,300))});
await p.goto(base+'&anim=1',{waitUntil:'commit',timeout:0});await p.waitForFunction(()=>window.BRAIN&&(BRAIN.ready||BRAIN.error),null,{timeout:300000});console.log(await p.evaluate(()=>BRAIN.error));
for(const [n,t,v,E,L,fov] of T){if(only&&only!='all'&&!only.split(',').includes(n[0]))continue;
const s=await p.evaluate(async([t,v,E,L,fov])=>{BRAIN.anim.seek(t);const e=BRAIN.stagePoint(v,...E),l=BRAIN.stagePoint(v,...L);const dx=e[0]-l[0],dz=e[2]-l[2];
BRAIN.setCam({tx:l[0],tz:l[2],look:l[1],camY:e[1],el:0,dist:Math.hypot(dx,dz),az:Math.atan2(dx,dz)*180/Math.PI,fov});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));return BRAIN.stats()},[t,v,E,L,fov]);
console.log(n,JSON.stringify(s));await p.screenshot({path:out+'/'+n+'.png',timeout:120000});}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
