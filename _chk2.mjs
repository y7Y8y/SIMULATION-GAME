import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const URL='http://localhost:4174/';
process.env.LD_LIBRARY_PATH='/tmp/al2023/lib'+(process.env.LD_LIBRARY_PATH?':'+process.env.LD_LIBRARY_PATH:'');
const exe=await chromium.executablePath();
const b=await pw.launch({executablePath:exe,args:chromium.args.filter(a=>a!=='--single-process'),headless:true,timeout:60000});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
await ctx.addInitScript(()=>{try{localStorage.clear();}catch{}});
const p=await ctx.newPage(); p.setDefaultTimeout(15000);
await p.goto(URL,{waitUntil:'networkidle',timeout:30000}); await p.waitForTimeout(1800);
const dump=await p.evaluate(()=>{
  const zf=document.querySelector('.z-file');
  const card=document.querySelector('.sim-card');
  return {
    zfile: zf?.outerHTML.slice(0,600),
    zfileW: Math.round(zf?.getBoundingClientRect().width??-1),
    cardKids: [...(card?.children??[])].map(c=>c.className),
    // éléments ronds dans le bloc
    rounds: [...(card?.querySelectorAll('*')??[])].filter(e=>{
      const r=e.getBoundingClientRect();
      return r.width>18&&r.width<60&&Math.abs(r.width-r.height)<4&&r.top>600;
    }).map(e=>({cls:e.className,w:Math.round(e.getBoundingClientRect().width),x:Math.round(e.getBoundingClientRect().x),txt:(e.textContent||'').slice(0,20)})),
    idle: document.querySelector('.qz-idle')?.textContent??null,
    strip: document.querySelector('.action-strip')?.outerHTML.slice(0,400),
  };
});
console.log(JSON.stringify(dump,null,1));
await b.close();
