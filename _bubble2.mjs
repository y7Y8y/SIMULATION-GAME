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
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);

// 1. mécanisme SVG → Image → canvas (identique à bubbleTexture)
const meca = await page.evaluate(async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#1a1d28" stroke-width="1.4" stroke-linecap="round"><path d="M3 4.2h10v6.4H7.4L4.4 13v-2.4H3z"/></svg>`;
  const img = new Image();
  const ok = await new Promise((res) => {
    img.onload = () => res(true);
    img.onerror = () => res(false);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    setTimeout(() => res(false), 2000);
  });
  if (!ok) return { ok: false };
  const c = document.createElement('canvas'); c.width = 96; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#f2f4fa'; x.fillRect(6, 6, 84, 64);
  x.drawImage(img, 26, 14, 44, 44);
  const d = x.getImageData(26, 14, 44, 44).data;
  let dark = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 100 && d[i + 3] > 100) dark++;
  return { ok: true, darkPixels: dark, natural: `${img.naturalWidth}x${img.naturalHeight}` };
});
console.log('· mécanisme SVG→canvas:', JSON.stringify(meca));

// 2. conversation + capture ciblée sur les Sims
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
console.log('· sims:', JSON.stringify(loc));
const box = await page.locator('#game-canvas').boundingBox();
await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
await page.waitForTimeout(350);
const cardOk = await page.locator('.social-card').isVisible().catch(() => false);
console.log('· carte:', cardOk);
const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
let pickOk = false;
if (cardOk && (await b.count()) > 0) { await b.first().click(); pickOk = true; }
await page.waitForTimeout(600);
if (cardOk) { await page.locator('.sc-close').click().catch(() => {}); }
await page.waitForTimeout(3000); // conversation active, icône chargée
const social = await page.evaluate(() => !!document.querySelector('.action-strip .p-social'));
console.log('· pick:', pickOk, '| p-social:', social);
await page.screenshot({ path: `${OUT}/audit3-bulle2.png` });
await browser.close();
