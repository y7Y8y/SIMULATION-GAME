/** Probe R2-1 · bandeau souhaits : rendu en mode besoins, points, chips,
 *  aria, aucune pageerror — capture r2-1-souhaits.png (390×844). */
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1800);

// Mode besoins (tap zone portrait)
await page.locator('.z-portrait').tap();
await page.waitForTimeout(650);

const etat = () => page.evaluate(() => ({
  wishesVisible: !!document.querySelector('.wishes') && getComputedStyle(document.querySelector('.wishes')).display !== 'none',
  pts: document.querySelector('.wish-pts b')?.textContent ?? '',
  chips: [...document.querySelectorAll('.wish-chip')].map((c) => c.getAttribute('aria-label')),
  listRole: document.querySelector('.wishes')?.getAttribute('aria-label') ?? '',
  card: document.querySelector('.sim-card')?.className ?? '',
}));

const s1 = await etat();
L('besoins', JSON.stringify(s1));

// Repli puis rouverture : la signature ne doit pas casser le rendu
await page.locator('.sim-grab').tap();
await page.waitForTimeout(500);
await page.locator('.z-portrait').tap();
await page.waitForTimeout(650);
const s2 = await etat();
L('reouverture', JSON.stringify(s2));

await page.screenshot({ path: `${OUT}/r2-1-souhaits.png`, timeout: 20000 });

const ok =
  s1.wishesVisible &&
  Number(s1.pts) >= 0 &&
  s1.chips.length >= 3 &&
  s1.chips.length <= 4 &&
  s1.listRole === 'Souhaits' &&
  s2.chips.length >= 3 &&
  errs.length === 0;
console.log(ok ? 'WISH PASS' : 'WISH FAIL', 'pageerrors=' + JSON.stringify(errs));
await browser.close();
process.exit(ok ? 0 : 1);
