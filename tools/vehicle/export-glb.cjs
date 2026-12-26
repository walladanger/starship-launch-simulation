/* Save the scene as a GLB for Blender.
 *   node viewer/build.mjs --debug && node tools/vehicle/export-glb.cjs <absolute path of the viewer html> <out.glb> */
const {chromium}=require('playwright');const [,,f,out]=process.argv;
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const p=await b.newPage({viewport:{width:320,height:240},acceptDownloads:true});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(!/GL Driver/.test(m.text()))console.log(m.text().slice(0,300))});
const t0=Date.now();const d=p.waitForEvent('download',{timeout:240000});
await p.goto('file://'+f+'?export=glb&shot=1&ui=0',{waitUntil:'commit',timeout:0});
try{const x=await d;await x.saveAs(out);console.log('saved',(Date.now()-t0)/1000)}catch(e){console.log('no download',(Date.now()-t0)/1000,await Promise.race([p.evaluate(()=>[BRAIN.ready,BRAIN.exported,BRAIN.error]),new Promise(r=>setTimeout(()=>r('page blocked'),5000))]))}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
