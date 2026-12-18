/** Captures livraison « spéc8 étapes » — 390×844,5 états :
 *  replié | besoins | file | simology | replié+nom long « Hygiène · urgent ».
 *  Enregistre aussi les valeurs caméra (dataset.viewLift) pour le rapport. */
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';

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

const etat = () => page.evaluate(() => ({
  lift: Number(document.getElementById('game-canvas')?.dataset.viewLift ?? 0),
  card: document.querySelector('.sim-card')?.className ?? '',
  cardH: Math.round(document.querySelector('.sim-card')?.getBoundingClientRect().height ?? 0),
  nom: document.querySelector('.sim-name')?.textContent ?? '',
  indice: document.querySelector('.sim-hint')?.textContent ?? '',
  simology: document.querySelectorAll('.simology-card').length,
  besoins: document.querySelectorAll('.need-row').length,
}));
const shot = async (nom) => {
  await page.screenshot({ path: `${OUT}/${nom}.png`, timeout: 20000 });
  L(nom, JSON.stringify(await etat()));
};

// 1 · replié (défaut)
await shot('spec8-1-replie');

// 2 · mode besoins (zone portrait)
await page.locator('.z-portrait').tap();
await page.waitForTimeout(650);
await shot('spec8-2-besoins');

// retour replié : tap scène (fermeture seule)
await page.touchscreen.tap(20, 120);
await page.waitForTimeout(450);

// setup file :2 discussions en file (état frais = Sims encore en place)
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
const box = await page.locator('#game-canvas').boundingBox();
for (let i = 0; i < 3; i++) {
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) {
    const cible = ['purple', 'blue'].find((k) => loc[k] && (loc.counts?.[k] ?? 999) >= 200);
    if (!cible) break;
    await page.mouse.click(box.x + box.width * loc[cible][0], box.y + box.height * Math.max(0, loc[cible][1] - 0.012));
    await page.waitForTimeout(350);
  }
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) await b.first().click();
  await page.waitForTimeout(350);
}
if (await page.locator('.social-card').isVisible().catch(() => false)) {
  await page.locator('.sc-close').click().catch(() => {});
}
await page.waitForTimeout(400);

// 3 · mode file (zone file)
await page.locator('.z-file').tap();
await page.waitForTimeout(600);
await shot('spec8-3-file');
await page.touchscreen.tap(20, 120);
await page.waitForTimeout(450);

// 4 · panneau Simology externe (tap sur le nom, cahier §18 étape4)
await page.locator('.sim-name').tap();
await page.waitForTimeout(500);
await shot('spec8-4-simology');
await page.locator('.simology-backdrop').tap({ position: { x: 20, y: 20 } }).catch(() => {});
await page.waitForTimeout(400);

// 5 · replié + nom long + indice « Hygiène · urgent »
// (mêmes initiales que le Sim focalisé → update() ne réécrit pas).
await page.evaluate(() => {
  const n = document.querySelector('.sim-name');
  if (n) n.innerHTML = 'Alexandra-Priscille <span class="name-chev">›</span>';
  const h = document.querySelector('.sim-hint');
  if (h) {
    h.textContent = 'Hygiène · urgent';
    h.dataset.state = 'rouge';
  }
});
await page.waitForTimeout(350);
await shot('spec8-5-replie-nomlong');

L('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
