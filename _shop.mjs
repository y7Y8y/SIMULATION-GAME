/** Probe R2-2 · boutique de récompenses (390×844) :
 *  chip ★ → mode souhaits → Boutique → achat plante (25 pts) → capture
 *  r2-2-boutique.png. Vérifie : feuille ouverte (bloc refermé),5 lignes,
 *  achetable vs trop cher, décrément des points, toast, aucune pageerror. */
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

const pts = async () => Number((await page.locator('.hp-pts b').textContent().catch(() => '0')) ?? '0');

//1 · mode souhaits via le chip ★
await page.locator('.pts-chip').tap();
await page.waitForTimeout(600);
const ouvert = await page.locator('.sim-card').evaluate((c) => c.className);

//2 · attendre ≥25 pts (une réalisation de souhait — rapide en live)
let p = await pts();
for (let i = 0; i < 60 && p < 25; i++) {
  await page.waitForTimeout(1000);
  p = await pts();
}
L('points', p, 'mode', ouvert);

//3 · ouvrir la boutique
await page.locator('.shop-btn').tap();
await page.waitForTimeout(500);
const etat1 = await page.evaluate(() => ({
  card: document.querySelectorAll('.shop-card').length,
  rows: document.querySelectorAll('.sh-row').length,
  blockExpanded: document.querySelector('.sim-card')?.classList.contains('expanded') ?? false,
  planteOk: document.querySelector('.sh-row[aria-label^="Plante"]')?.getAttribute('aria-disabled'),
  zenOk: document.querySelector('.sh-row[aria-label^="Esprit zen"]')?.getAttribute('aria-disabled'),
  titre: document.querySelector('.sh-title')?.textContent ?? '',
}));
await page.screenshot({ path: `${OUT}/r2-2-boutique.png`, timeout: 20000 });
L('feuille', JSON.stringify(etat1));

//4 · achat de la plante (25 pts)
await page.locator('.sh-row[aria-label^="Plante"]').tap();
await page.waitForTimeout(500);
const etat2 = await page.evaluate(() => ({
  pts: document.querySelector('.sh-pts b')?.textContent ?? '',
  toast: document.querySelector('.toast')?.textContent ?? '',
  plante: document.querySelector('.sh-row[aria-label^="Plante"] .sh-cost')?.textContent ?? '',
}));
L('achat', JSON.stringify(etat2));

//5 · fermer (✕)
await page.locator('.sh-close').tap();
await page.waitForTimeout(400);
const fermee = await page.evaluate(() => document.querySelectorAll('.shop-card').length);

const ok =
  ouvert.includes('mode-souhaits') &&
  p >= 25 &&
  etat1.card === 1 && etat1.rows === 5 && etat1.blockExpanded === false &&
  etat1.planteOk === 'false' && etat1.zenOk === 'true' &&
  etat1.titre === 'Boutique' &&
  Number(etat2.pts) === p - 25 &&
  etat2.toast.includes('Plante verte acheté') &&
  etat2.plante === 'Acquis' &&
  fermee === 0 &&
  errs.length === 0;
console.log(ok ? 'SHOP PASS' : 'SHOP FAIL', JSON.stringify({ etat1, etat2, fermee, errs }));
await browser.close();
process.exit(ok ? 0 : 1);
