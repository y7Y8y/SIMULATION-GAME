import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const URL = 'http://localhost:4174/';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);
// remplir la file (2 picks)
const box = await page.locator('#game-canvas').boundingBox();
await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
await page.waitForTimeout(350);
for (let i = 0; i < 3; i++) {
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) {
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
    await page.waitForTimeout(300);
  }
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) await b.first().click();
  await page.waitForTimeout(320);
}
if (await page.locator('.social-card').isVisible().catch(() => false)) await page.locator('.sc-close').click().catch(() => {});
await page.waitForTimeout(400);
// 1 · liste ouverte
await page.locator('.action-strip .p-social, .action-strip .p-queue').first().tap();
await page.waitForTimeout(600);
await page.screenshot({ path: '/home/user/SIMULATION-GAME/dock-liste.png' });
// 2 · anneaux (tap scène puis visage)
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(500);
await page.locator('.sim-face-btn').tap();
await page.waitForTimeout(600);
await page.screenshot({ path: '/home/user/SIMULATION-GAME/dock-anneaux.png' });
// 3 · repli (état courant : pied seul)
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(600);
await page.screenshot({ path: '/home/user/SIMULATION-GAME/dock-replie.png' });
console.log('captures OK');
await browser.close();
