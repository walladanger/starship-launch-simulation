"""Split starship-viewer.html into a web page with a start screen.

python3 tools/webdemo/build.py <outdir>   writes index.html, viewer.js and the two pictures

A hosted page gets no query string, so the start screen passes the scene in
self.__starship, which stands in for location.search. Run npm run build first.
"""
import os,re,shutil,sys
here=os.path.dirname(os.path.abspath(__file__)); out=sys.argv[1]
os.makedirs(out,exist_ok=True)
src=open(os.path.join(here,'..','..','starship-viewer.html'),encoding='utf8').read()
for f in ('barge.jpg','catch.jpg'): shutil.copy(os.path.join(here,f),out)
i=src.index('<script>\n',src.index('<body')); j=src.index('</script>',i)
js=src[i+8:j]; head=src[:i]; print(js.count('location.search'), len(js))
# this page has its own start screen and loading bar, so the app's loading animation stays out
head=re.sub(r'<script>(?:(?!</script>).)*?StarshipLoader\.viewer\(\).*?</script>\n?','',head,flags=re.S)
js=js.replace('location.search','(self.__starship||location.search)')
open(out+'/viewer.js','w',encoding='utf8').write(js)
head=re.sub(r'<title>.*?</title>','<title>Starship launch simulation</title>\n<meta name="claude:search" content="A 3D Starship launch simulation that runs in the browser. Watch the full flight from liftoff to landing, choose a barge landing at sea or a double catch by two launch towers, switch cameras, fly around, or walk around the launch site. Dark start screen with two large pictures. Also called a rocket launch simulator or space flight demo.">',head,flags=re.S)
css='''<style>
#start{position:fixed;inset:0;z-index:1000;overflow:auto;background:#05080d;color:#f2f5f8;font:16px/1.45 "Segoe UI",system-ui,sans-serif}
#start .in{max-width:1080px;margin:auto;padding:24px 16px 28px}
#start h1{font-size:clamp(30px,7vw,48px);line-height:1.05;margin:0 0 6px;letter-spacing:.02em}
#start p{margin:0 0 18px;color:#b7c2ce;max-width:60ch}
#start .pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:12px}
#start .pick button{position:relative;padding:0;border:0;border-radius:12px;overflow:hidden;aspect-ratio:16/9;background:#16202c center/cover;text-align:left;width:100%}
#start .pick b{position:absolute;left:0;right:0;bottom:0;padding:40px 14px 12px;font-size:19px;background:linear-gradient(transparent,#05080de6)}
#start .pick small{display:block;font-weight:400;font-size:14px;color:#dbe3ea}
#start .more{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0 18px}
#start .more button,#start label{min-height:46px;padding:10px 16px;font-size:16px;border-radius:10px;background:#1a2531;border:1px solid #33424f;color:#f2f5f8}
#start .more button{flex:1 1 200px}
#start fieldset{border:0;padding:0;margin:0 0 14px;display:flex;flex-wrap:wrap;gap:8px}
#start legend{padding:0 0 8px;color:#b7c2ce;font-size:15px}
#start label{cursor:pointer;flex:1 1 90px;text-align:center}#start label:has(:checked){background:#d9482b;border-color:#d9482b}
#start label input{position:absolute;opacity:0}
#start :focus-visible,#start label:has(:focus-visible){outline:3px solid #ffb199;outline-offset:2px}
#load{position:fixed;inset:0;z-index:1001;display:none;place-content:center;gap:14px;background:#05080d;color:#f2f5f8;font:18px/1.45 "Segoe UI",system-ui,sans-serif;text-align:center;padding:24px}
#load i{display:block;width:min(320px,80vw);height:8px;border-radius:4px;background:#22303d;overflow:hidden;margin:auto}
#load i s{display:block;height:100%;width:0;background:#d9482b}
#load button{justify-self:center;min-height:46px;padding:10px 18px;font-size:16px;display:none}
@media(max-width:600px){[role=toolbar]{flex-wrap:wrap!important;justify-content:flex-end!important;left:8px!important;right:8px!important;top:8px!important}}
@media(prefers-reduced-motion:no-preference){#load i s{transition:width .2s}}
</style>
'''
head=head.replace('</head>',css+'</head>',1)
body='''
<div id="start"><div class="in">
<h1>Starship</h1>
<p>The full flight, from liftoff to landing, drawn live on your device. Pick how it ends. It takes 12 minutes, and you can jump along the timeline at any point.</p>
<div class="pick">
<button data-go="anim=1&autoplay=1&landing=barge&ui=0" style="background-image:url(barge.jpg)"><b>Barge landing<small>Booster caught at the tower, ship lands at sea</small></b></button>
<button data-go="anim=1&autoplay=1&landing=tower&ui=0" style="background-image:url(catch.jpg)"><b>Double catch<small>Two towers catch both at the same moment</small></b></button>
</div>
<div class="more">
<button data-go="look=1">Look over the rocket</button>
<button id="walk" data-go="walk=1">Walk around the launch site</button>
</div>
<fieldset><legend>Picture quality</legend>
<label><input type="radio" name="q" value="performance">Performance</label>
<label><input type="radio" name="q" value="high">High</label>
<label><input type="radio" name="q" value="ultra">Ultra</label></fieldset>
<p>Phones do best on Performance, held sideways. The first load is about 21 MB. Reload the page to come back here.</p>
</div></div>
<div id="load" role="status"><span id="msg">Loading</span><i><s></s></i><button id="again">Back to the start</button></div>
<script>{
const $=(i)=>document.getElementById(i),TOTAL=__TOTAL__;
const phone=matchMedia('(pointer: coarse)').matches;
if(phone)$('walk').remove();
let q=null;try{q=localStorage.getItem('starship.quality')}catch{}
if(!q)q=phone?'performance':'high';
(document.querySelector('[name=q][value="'+q+'"]')||document.querySelector('[name=q]')).checked=true;
const fail=(t)=>{$('load').style.display='grid';$('msg').textContent=t;$('again').style.display='block'};
$('again').onclick=()=>location.reload();
async function go(scene){
  if(!document.createElement('canvas').getContext('webgl2'))return fail('This device did not offer WebGL 2, so the 3D scene cannot run here.');
  q=document.querySelector('[name=q]:checked').value;
  try{localStorage.setItem('starship.quality',q)}catch{}
  self.__starship='?'+scene+'&quality='+q;
  $('start').style.display='none';$('load').style.display='grid';
  const bar=document.querySelector('#load s');
  try{
    let code=null;
    try{
      const r=await fetch('viewer.js');if(!r.ok)throw new Error('HTTP '+r.status);
      const rd=r.body.getReader(),parts=[];let n=0;
      for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;const p=Math.min(100,Math.round(n/TOTAL*100));bar.style.width=p+'%';$('msg').textContent='Loading '+p+'%'}
      code=await new Blob(parts).text();
    }catch(e){console.warn('plain script load',e)}
    $('msg').textContent='Building the launch site. This can take a minute on a phone.';
    await new Promise(r=>setTimeout(r,60));
    let err=null;addEventListener('error',e=>{err=err||e.message});
    const s=document.createElement('script');
    if(code){s.textContent=code;document.body.append(s);code=null}
    else await new Promise((ok,no)=>{s.src='viewer.js';s.onload=ok;s.onerror=()=>no(new Error('viewer.js did not load'));document.body.append(s)});
    const t0=Date.now();
    (function wait(){const b=self.BRAIN;
      if(b&&b.ready){$('load').style.display='none';
        // no H key on a phone: a tap brings hidden graphics back
        if(phone)document.getElementById('c').addEventListener('click',()=>{if(b.anim&&b.anim.graphicsShown&&!b.anim.graphicsShown())b.anim.showGraphics(true)});
        return}
      if((b&&b.error)||(err&&!b))return fail('The scene could not start: '+((b&&b.error)||err));
      if(Date.now()-t0>240000)return fail('The scene is taking too long on this device. Try Performance quality.');
      setTimeout(wait,200)})();
  }catch(e){fail('Loading failed: '+e.message)}
}
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>go(b.dataset.go);
}</script>
</body>
</html>
'''.replace('__TOTAL__',str(len(js.encode())))
open(out+'/index.html','w',encoding='utf8').write(head+body)
