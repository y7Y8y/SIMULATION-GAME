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
const info=await p.evaluate(()=>{
  // forcer l'état idle : vider la file + annuler la sociale via le HUD n'existe pas —
  // on cherchera dans l'état courant d'abord.
  const idle=document.querySelector('.qz-idle');
  const r=idle?.getBoundingClientRect();
  const cx = r ? r.left - 8 : 278;
  const cy = r ? r.top + r.height/2 : 790;
  const stack=document.elementsFromPoint(cx,cy).slice(0,6).map(e=>({
    cls: typeof e.className==='string'?e.className:e.tagName,
    tag: e.tagName,
    rect: (()=>{const q=e.getBoundingClientRect();return[Math.round(q.x),Math.round(q.y),Math.round(q.width),Math.round(q.height)];})(),
    html: (e.outerHTML||'').slice(0,160),
  }));
  return {idleRect:r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null, probe:[Math.round(cx),Math.round(cy)], stack,
    zfile: (()=>{const q=document.querySelector('.z-file')?.getBoundingClientRect();return q?[Math.round(q.x),Math.round(q.y),Math.round(q.width),Math.round(q.height)]:null;})()};
});
console.log(JSON.stringify(info,null,1));
await b.close();
