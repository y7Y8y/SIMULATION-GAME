import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const context = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await context.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await context.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));

await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);

// file réelle = pastilles visibles + « +N » (pas de dépliage, pas de backdrop)
const fileReelle = () => page.evaluate(() => {
  const caps = document.querySelectorAll('.action-strip .p-queue').length;
  const more = document.querySelector('.action-strip .q-more');
  const n = caps + (more ? parseInt((more.textContent || '0').replace('+', ''), 10) || 0 : 0);
  const toast = (document.querySelector('.toast')?.textContent || '').trim();
  const chip = document.querySelectorAll('.action-strip .p-social').length;
  return { n, caps, more: more?.textContent ?? null, toast, chip };
});

const ouvrirCarte = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  for (const [tx, ty] of [[loc.purple[0], loc.purple[1]], [loc.purple[0], loc.purple[1] - 0.02], [loc.purple[0], loc.purple[1] + 0.02]]) {
    await page.mouse.click(box.x + box.width * tx, box.y + box.height * ty);
    await page.waitForTimeout(200);
    if (await page.locator('.social-card').isVisible().catch(() => false)) return true;
  }
  return false;
};

const pick = async (label) => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: label });
  const c = await b.count();
  if (c > 0) {
    await b.first().click({ timeout: 3000 });
    return true;
  }
  return false;
};

let carte = await ouvrirCarte();
L('carte:', carte);
const etats = [];
etats.push(['initial', await fileReelle()]);

for (let i = 1; i <= 4; i++) {
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) {
    carte = await ouvrirCarte();
    L(`  (carte reouverte pour pick${i}: ${carte})`);
  }
  for (const label of ['Plaisanter', 'Discuter', 'Complimenter']) {
    if (await pick(label)) { L(`pick${i} cliqué sur ${label}`); break; }
  }
  await page.waitForTimeout(450);
  etats.push([`après pick${i}`, await fileReelle()]);
}

for (const [k, v] of etats) L(k, JSON.stringify(v));
await page.screenshot({ path: `${OUT}/audit-2-programmation.png` });
L('pageerrors:', errs.length ? errs : 'aucune');
await browser.close();
