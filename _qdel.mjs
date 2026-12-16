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
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);
const ouvrir = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  let loc; try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return false; }
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
  await page.waitForTimeout(250);
  return page.locator('.social-card').isVisible().catch(() => false);
};
const pick = async () => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) { await b.first().click(); return true; } return false;
};
await ouvrir();
for (let i = 0; i < 7; i++) { if (!(await page.locator('.social-card').isVisible().catch(() => false))) await ouvrir(); await pick(); await page.waitForTimeout(320); }
await page.locator('.q-more').click().catch(() => {});
await page.waitForTimeout(350);
const nb = async () => (await page.locator('.queue-count').textContent().catch(() => '?')).trim();
console.log('· départ:', await nb());
for (let i = 0; i < 6; i++) {
  const x = page.locator('.queue-list .p-x');
  const c = await x.count();
  if (c === 0) { console.log(`· clic ${i + 1}: plus de ✕`); break; }
  await x.first().click();
  await page.waitForTimeout(320);
  console.log(`· clic ${i + 1}: ✕ cliqués=${c} → ${await nb()}`);
}
console.log('· pageerrors:', errs.length ? errs : 'aucune');
await browser.close();
