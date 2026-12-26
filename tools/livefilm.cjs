/* Records the live game, not the recording mode, on a machine too slow to run it.
 *   node viewer/build.mjs --debug
 *   node tools/livefilm.cjs <empty folder> <show time, s> <seconds> [quality]
 * The page runs on a pretend 48 Hz clock, and every second frame is saved, so the
 * pictures play back at 24 a second in real time. It says nothing about frame rate.
 *   ffmpeg -framerate 24 -i <folder>/f%04d.jpg -crf 17 -pix_fmt yuv420p out.mp4
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, '../viewer/dist/starship-viewer.debug.html');
(async()=>{const [,,lab,t0,sec,q='high']=process.argv;
const dir=path.resolve(lab);if(fs.existsSync(dir)&&fs.readdirSync(dir).some(f=>!/^f\d{4}\.jpg$/.test(f)))throw new Error(dir+' holds other files');
fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const p=await b.newPage({viewport:{width:960,height:540}});p.setDefaultTimeout(600000);p.on('pageerror',e=>console.log(e.message));
await p.addInitScript(()=>{const raf=requestAnimationFrame.bind(window);let v=0,man=false,q=[];const pn=performance.now.bind(performance);performance.now=()=>man?v:pn();
 window.requestAnimationFrame=f=>man?(q.push(f),1):raf(f);
 window.__man=()=>{v=pn();man=true};window.__step=()=>{v+=1000/48;const a=q;q=[];a.forEach(f=>f(v));return new Promise(r=>raf(()=>r(a.length)))}});
await p.goto(PAGE+'?anim=1&autoplay=1&quality='+q);await p.waitForFunction(()=>BRAIN.ready||BRAIN.error);
await p.evaluate(t=>{BRAIN.anim.seek(t);BRAIN.anim.play();__man()},+t0-0.75);await p.waitForTimeout(3000);
let T=Date.now();const N=Math.round(sec*48);
for(let i=-36;i<N;i++){await p.evaluate(()=>__step());if(i>=0&&i%2===0)await p.screenshot({path:dir+'/f'+String(i/2).padStart(4,'0')+'.jpg',type:'jpeg',quality:92});
 if(i===-1||i===11)console.log(lab,i,(Date.now()-T)/1000,JSON.stringify(await p.evaluate(()=>({t:BRAIN.anim.state.t,...BRAIN.quality(),live:BRAIN.fx.pass.live}))))}
console.log(lab,'done',(Date.now()-T)/1000);await b.close()})();
