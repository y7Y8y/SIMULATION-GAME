import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const URL='http://localhost:4174/';
process.env.LD_LIBRARY_PATH='/tmp/al2023/lib'+(process.env.LD_LIBRARY_PATH?':'+process.env.LD_LIBRARY_PATH:'');
const exe=await chromium.executablePath();
const b=await pw.launch({executablePath:exe,args:chromium.args.filter(a=>a!=='--single-process'),headless:true,timeout:60000});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
await ctx.addInitScript(()=>{try{localStorage.clear();}catch{}});
const p=await ctx.newPage(); p.setDefaultTimeout(15000);
await p.goto(URL,{waitUntil:'networkidle',timeout:30000}); await p.waitForTimeout(1500);
// attendre l'état idle (la conversation auto se termine ~25 min de jeu)
let idle=false;
for(let i=0;i<20;i++){
  await p.waitForTimeout(2000);
  idle=await p.evaluate(()=>!!document.querySelector('.qz-idle'));
  if(idle) break;
}
const info=await p.evaluate(()=>{
  const idle=document.querySelector('.qz-idle');
  const r=idle.getBoundingClientRect();
  const cx=r.left-6, cy=r.top+r.height/2;
  const stack=document.elementsFromPoint(cx,cy).slice(0,5).map(e=>({
    cls: typeof e.className==='string'?e.className:'(svg)',
    tag: e.tagName,
    rect:(()=>{const q=e.getBoundingClientRect();return[Math.round(q.x),Math.round(q.y),Math.round(q.width),Math.round(q.height)];})(),
    html:(e.outerHTML||'').slice(0,220),
  }));
  const zf=document.querySelector('.z-file');
  const cs=getComputedStyle(zf,'::before'), cs2=getComputedStyle(zf,'::after');
  return {
    idleRect:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)},
    probe:[Math.round(cx),Math.round(cy)],
    zfileRect:(()=>{const q=zf.getBoundingClientRect();return[Math.round(q.x),Math.round(q.y),Math.round(q.width),Math.round(q.height)];})(),
    zfileBefore:{content:cs.content,border:cs.borderTopColor,w:cs.width},
    zfileAfter:{content:cs2.content},
    stripHTML: document.querySelector('.action-strip')?.outerHTML.slice(0,300),
    stack,
  };
});
console.log(JSON.stringify(info,null,1));
await p.screenshot({path:'/home/user/SIMULATION-GAME/_idle2.png'});
await b.close();
