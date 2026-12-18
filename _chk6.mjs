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
//1 · état idle (filet droit) — capture du bloc
for(let i=0;i<20;i++){ await p.waitForTimeout(2000); if(await p.evaluate(()=>!!document.querySelector('.qz-idle'))) break; }
await p.screenshot({path:'/home/user/SIMULATION-GAME/_fix-filet.png', clip:{x:0,y:700,width:390,height:144}});
//2 · boutique : descriptions dépliées
await p.locator('.wishes-total').tap(); await p.waitForTimeout(450);
await p.locator('.asp-gift').tap(); await p.waitForTimeout(500);
await p.screenshot({path:'/home/user/SIMULATION-GAME/_fix-boutique.png'});
const d=await p.evaluate(()=>[...document.querySelectorAll('.sh-desc')].map(e=>({t:e.textContent,ovf:e.scrollWidth>e.clientWidth+1,lines:Math.round(e.getBoundingClientRect().height/15)})));
console.log(JSON.stringify(d,null,1));
await b.close();
