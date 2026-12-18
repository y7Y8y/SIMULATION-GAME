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
const ouvrir = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  let loc; try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return false; }
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
  await page.waitForTimeout(300);
  return page.locator('.social-card').isVisible().catch(() => false);
};
const pick = async () => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) { await b.first().click(); return true; } return false;
};
await ouvrir();
for (let i = 0; i < 3; i++) { if (!(await page.locator('.social-card').isVisible().catch(() => false))) await ouvrir(); await pick(); await page.waitForTimeout(320); }
await page.locator('.sc-close').click().catch(() => {});
await page.waitForTimeout(200);

// état + hit-test au centre du +N
const info = await page.evaluate(() => {
  const m = document.querySelector('.q-more');
  if (!m) return { qmore: false };
  const r = m.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  return {
    qmore: true, rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) },
    topEl: top ? `${top.tagName}.${top.className}` : null,
    toast: document.querySelector('.toast')?.textContent ?? null,
    toastRect: (() => { const t = document.querySelector('.toast'); if (!t) return null; const tr = t.getBoundingClientRect(); return { x: Math.round(tr.x), y: Math.round(tr.y), w: Math.round(tr.width), h: Math.round(tr.height) }; })(),
    touchAction: getComputedStyle(document.querySelector('.action-pill')).touchAction,
    docPrevented: getComputedStyle(document.body).touchAction,
  };
});
console.log('· état:', JSON.stringify(info));
// essai 1 : tap immédiat (toast potentiellement visible)
await page.locator('.q-more').tap().catch((e) => console.log('· tap err', e.message.slice(0, 80)));
await page.waitForTimeout(500);
console.log('· après tap n°1 (toast?):', await page.evaluate(() => document.querySelectorAll('.action-pill.expanded').length));
// replier si déplié, attendre toast expire, réessayer
if (await page.locator('.action-pill.expanded').count()) await page.locator('.action-pill').click({ position: { x: 3, y: 18 } });
await page.waitForTimeout(2600); // toast expiré
console.log('· toast après attente:', await page.evaluate(() => document.querySelector('.toast')?.textContent ?? null));
await page.locator('.q-more').tap().catch((e) => console.log('· tap2 err', e.message.slice(0, 80)));
await page.waitForTimeout(500);
console.log('· après tap n°2 (sans toast):', await page.evaluate(() => document.querySelectorAll('.action-pill.expanded').length));
// essai 3 : mouse click (référence)
if (await page.locator('.action-pill.expanded').count()) await page.locator('.action-pill').click({ position: { x: 3, y: 18 } });
await page.waitForTimeout(300);
await page.locator('.q-more').click().catch(() => {});
await page.waitForTimeout(400);
console.log('· après mouse click:', await page.evaluate(() => document.querySelectorAll('.action-pill.expanded').length));
await browser.close();
