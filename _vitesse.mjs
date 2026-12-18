import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const URL = 'http://localhost:4174/';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(7000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const r = {};
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);

//4 boutons dans l'horloge, dans l'ordre, à droite de l'heure
const btns = page.locator('.speed-btn');
r.V5_nb = await btns.count();
const labels = await btns.allInnerTexts();
r.V5_labels = labels.map((t) => t.trim()).join('|') === 'Pause|×1|×2|×3';
r.V5_droite = await page.evaluate(() => {
  const t = document.querySelector('.clock-text')?.getBoundingClientRect();
  const g = document.querySelector('.speed-group')?.getBoundingClientRect();
  return !!t && !!g && g.left >= t.right - 1;
});
// un seul actif (défaut ×1) + aria-pressed
r.V5_actif0 = (await page.locator('.speed-btn.active').count()) === 1;
r.V5_actif1 = ((await page.locator('.speed-btn.active').innerText()).trim()) === '×1';
r.V5_pressed = (await page.locator('.speed-btn.active').getAttribute('aria-pressed')) === 'true';

// tap ×2 → surlignage
await page.locator('.speed-btn', { hasText: '×2' }).tap();
await page.waitForTimeout(400);
r.V5_x2 = ((await page.locator('.speed-btn.active').innerText()).trim()) === '×2';
console.log('DEBUG avant captures:', JSON.stringify(await page.evaluate(() => ({
  detail: document.querySelectorAll('.wish-detail').length,
  active: document.querySelector('.speed-btn.active')?.textContent ?? 'none',
  clock: document.querySelector('.clock-time')?.textContent ?? '',
}))));
await page.screenshot({ path: 'etape5-vitesse.png', timeout: 25000 });
await page.screenshot({ path: '_v5-second.png', timeout: 25000 });
console.log('DEBUG après captures:', JSON.stringify(await page.evaluate(() => ({
  detail: document.querySelectorAll('.wish-detail').length,
  active: document.querySelector('.speed-btn.active')?.textContent ?? 'none',
}))));

// tap Pause → surlignage pause
await page.locator('.speed-btn').first().tap();
await page.waitForTimeout(400);
r.V5_pause = ((await page.locator('.speed-btn.active').innerText()).trim()) === 'Pause';
r.V5_un_seul = (await page.locator('.speed-btn.active').count()) === 1;

r.pageerrors = errs;
console.log(JSON.stringify(r, null, 1));
const ok = r.V5_nb === 4 && r.V5_labels && r.V5_droite && r.V5_actif0 && r.V5_actif1 &&
  r.V5_pressed && r.V5_x2 && r.V5_pause && r.V5_un_seul && errs.length === 0;
console.log(ok ? 'VITESSE PASS' : 'VITESSE FAIL');
await browser.close();
process.exit(ok ? 0 : 1);
