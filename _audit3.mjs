import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';
const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);

const ouvrirCarte = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  let loc; try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return false; }
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
  await page.waitForTimeout(300);
  return page.locator('.social-card').isVisible().catch(() => false);
};

// 1. carte sociale : glyphes des boutons (les 4 onglets)
if (await ouvrirCarte()) {
  const tabs = page.locator('.sc-tab');
  const n = await tabs.count();
  const etats = [];
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    await page.waitForTimeout(220);
    const btns = await page.evaluate(() =>
      [...document.querySelectorAll('.social-card .sc-action')].map((b) => ({
        label: b.textContent?.trim(),
        svg: b.querySelectorAll('svg').length,
        cadenas: b.querySelector('svg rect[rx="1.2"]') ? true : false,
      })),
    );
    etats.push({ tab: i, btns });
  }
  L('CARTE onglets/boutons:', JSON.stringify(etats));
  await tabs.nth(0).click();
  await page.screenshot({ path: `${OUT}/audit3-carte.png` });
}

// 2. file de3 → tap TACTILE sur +N → dépliage ?
const pick = async (label) => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: label });
  if ((await b.count()) > 0) { await b.first().click(); return true; } return false;
};
for (let i = 0; i < 3; i++) {
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) await ouvrirCarte();
  for (const l of ['Discuter', 'Complimenter']) if (await pick(l)) break;
  await page.waitForTimeout(320);
}
if (await page.locator('.social-card').isVisible().catch(() => false)) { await page.locator('.sc-close').click().catch(() => {}); await page.waitForTimeout(200); }
const etatAvant = await page.evaluate(() => ({
  expanded: document.querySelectorAll('.action-pill.expanded').length,
  more: document.querySelector('.q-more')?.textContent ?? null,
}));
L('FICHIER avant tap:', JSON.stringify(etatAvant));
// TAP tactile réel sur le +N
if (await page.locator('.q-more').isVisible().catch(() => false)) {
  await page.locator('.q-more').tap();
} else {
  await page.locator('.action-pill').tap({ position: { x: 3, y: 18 } });
}
await page.waitForTimeout(400);
const etatApres = await page.evaluate(() => ({
  expanded: document.querySelectorAll('.action-pill.expanded').length,
  count: document.querySelector('.queue-count')?.textContent ?? null,
  items: document.querySelectorAll('.queue-list .p-item').length,
  x: document.querySelectorAll('.queue-list .p-x').length,
}));
L('FICHIER après tap tactile:', JSON.stringify(etatApres));
await page.screenshot({ path: `${OUT}/audit3-tap-plusn.png` });

// 3. fiche dépliée : glyphes des besoins (anneau social)
await page.locator('.action-pill').tap({ position: { x: 3, y: 18 } }).catch(() => {});
await page.waitForTimeout(250);
await page.locator('.sim-grab').click({ force: true }).catch(() => {});
await page.waitForTimeout(450);
const besoins = await page.evaluate(() =>
  [...document.querySelectorAll('.need-row')].map((r) => ({
    label: r.querySelector('.need-label')?.textContent ?? r.textContent?.trim().slice(0, 14),
    svg: r.querySelectorAll('svg').length,
  })),
);
L('BESOINS:', JSON.stringify(besoins));
await page.screenshot({ path: `${OUT}/audit3-besoins.png` });

L('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
