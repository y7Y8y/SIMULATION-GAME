// Robes : 360 portrait + paysage844×390 — noms longs, rognage + chevauchements
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';
const OUT = '/home/user/SIMULATION-GAME';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
async function tester(vp, tag) {
  const browser = await pw.launch({ executablePath: exe, args: (await import('@sparticuz/chromium')).default.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.goto('http://localhost:4174/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1300);
  const box = await page.locator('#game-canvas').boundingBox();
  const loc = async () => {
    await page.screenshot({ path: `${OUT}/_loc.png`, timeout: 20000 });
    try { return JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return {}; }
  };
  // file avec nom long : « Se disputer » (locked? peut-être dispo) sinon Discuter
  for (let i = 0; i < 3; i++) {
    const l = await loc();
    if (!l.purple) break;
    await page.mouse.click(box.x + box.width * l.purple[0], box.y + box.height * l.purple[1]);
    await page.waitForTimeout(320);
    let b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Se disputer' });
    if (!(await b.count())) b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
    if (await b.count()) await b.first().click().catch(() => {});
    await page.waitForTimeout(280);
    await page.locator('.sc-close').click().catch(() => {});
    await page.waitForTimeout(220);
  }
  await page.evaluate(() => document.querySelector('.action-pill')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(350);
  const l2 = await loc();
  if (l2.purple) await page.mouse.click(box.x + box.width * l2.purple[0], box.y + box.height * l2.purple[1]);
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
    const inter = (a, b) => { if (!a || !b) return 0; const ox = Math.max(0, Math.min(a[0]+a[2], b[0]+b[2]) - Math.max(a[0], b[0])); const oy = Math.max(0, Math.min(a[1]+a[3], b[1]+b[3]) - Math.max(a[1], b[1])); return Math.round(ox*oy); };
    const labels = [...document.querySelectorAll('.p-label')].map((el) => ({ t: (el.textContent||'').slice(0,26), rogne: el.scrollWidth > el.clientWidth + 1, sw: el.scrollWidth, cw: el.clientWidth }));
    const pastille = r(document.querySelector('.action-pill.expanded') || document.querySelector('.action-pill'));
    const carte = r(document.querySelector('.social-card'));
    const fiche = r(document.querySelector('.sim-card, .fiche'));
    return { labels, pastille, carte, fiche, pastilleXcarte: inter(pastille, carte), pastilleXfiche: inter(pastille, fiche), carteXfiche: inter(carte, fiche) };
  });
  console.log(tag, JSON.stringify(m));
  await page.screenshot({ path: `${OUT}/robe-${tag}.png`, timeout: 20000 });
  await browser.close();
}
await tester({ width: 360, height: 800 }, '360');
console.log('capture: robe-360.png');
