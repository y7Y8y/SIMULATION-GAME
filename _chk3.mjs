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
// autonomie OFF → plus d'action en cours après la conversation en cours
await p.locator('.auto-row').tap().catch(()=>{});
await p.waitForTimeout(400);
// cycle jusqu'à Off (le libellé affiche le niveau)
for (let i=0;i<4;i++){
  const t=await p.locator('.auto-row').innerText().catch(()=>'');
  if (/off|aucune/i.test(t)) break;
  await p.locator('.auto-row').tap().catch(()=>{});
  await p.waitForTimeout(300);
}
// annuler la sociale en cours si présente (tap ✕ de la ligne en cours? sinon attendre)
await p.waitForTimeout(22000);
const dump=await p.evaluate(()=>{
  const zf=document.querySelector('.z-file');
  const idle=document.querySelector('.qz-idle');
  const r=idle?.getBoundingClientRect();
  return {
    zfileHTML: zf?.outerHTML.slice(0,700),
    idle: idle?.textContent??null,
    idleRect: r?{x:Math.round(r.x),w:Math.round(r.width)}:null,
    pills: document.querySelectorAll('.qz-pill').length,
    auto: document.querySelector('.auto-row')?.textContent,
  };
});
console.log(JSON.stringify(dump,null,1));
await p.screenshot({path:'/home/user/SIMULATION-GAME/_idle.png'});
await b.close();
