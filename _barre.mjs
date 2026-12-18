// Capture rapide : barre glyphes + popup info ouverte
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
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
const box = await page.locator('#game-canvas').boundingBox();
const localiser = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png`, timeout: 20000 });
  try { return JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return {}; }
};
// 2 picks → conversation + file
for (let i = 0; i < 2; i++) {
  const loc = await localiser();
  if (!loc.purple) break;
  await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
  await page.waitForTimeout(320);
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if (await b.count()) await b.first().click().catch(() => {});
  await page.waitForTimeout(280);
  await page.locator('.sc-close').click().catch(() => {});
  await page.waitForTimeout(220);
}
const labels = await page.locator('.action-line .p-label, .action-strip .p-label').count();
console.log('libellés dans la barre:', labels, '(attendu 0)');
// tap disque conversation → popup
await page.locator('.p-social .p-disc').tap();
await page.waitForTimeout(400);
const pop = await page.evaluate(() => {
  const p = document.querySelector('.action-pop');
  if (!p) return null;
  const r = p.getBoundingClientRect();
  return { titre: p.querySelector('.ap-titre')?.textContent, x: Math.round(r.x), y: Math.round(r.y), boutons: [...p.querySelectorAll('.ap-btn')].map((b) => b.textContent) };
});
console.log('POPUP:', JSON.stringify(pop));
await page.screenshot({ path: `${OUT}/barre-glyphes.png`, clip: { x: 0, y: 0, width: 430, height: 320 }, timeout: 20000 });
console.log('capture: barre-glyphes.png');
await browser.close();
