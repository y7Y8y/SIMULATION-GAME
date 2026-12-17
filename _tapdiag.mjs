import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';
const OUT = '/home/user/SIMULATION-GAME';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(7000);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const box = await page.locator('#game-canvas').boundingBox();
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
console.log('loc:', JSON.stringify(loc));
const px = box.x + box.width * loc.purple[0], py = box.y + box.height * loc.purple[1];
const hit = await page.evaluate(([x, y]) => {
  const el = document.elementFromPoint(x, y);
  return el ? `${el.tagName}#${el.id}.${el.className}` : null;
}, [px, py]);
console.log('elementFromPoint au point du tap:', hit);
await page.touchscreen.tap(px, py);
await page.waitForTimeout(500);
const etat = await page.evaluate(() => {
  const c = document.querySelector('.social-card');
  if (!c) return { carte: false };
  const r = c.getBoundingClientRect();
  const cs = getComputedStyle(c);
  return {
    carte: true,
    rect: [r.x, r.y, r.width, r.height].map(Math.round),
    display: cs.display, visibility: cs.visibility, opacity: cs.opacity,
    hidden: c.hidden, cls: c.className,
    top: c.style.top, left: c.style.left,
  };
});
console.log('carte après tap:', JSON.stringify(etat));
console.log('playwright isVisible:', await page.locator('.social-card').isVisible().catch(() => 'ERR'));
console.log('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
