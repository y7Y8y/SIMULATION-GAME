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

// Ouvre le mode besoins (poignée)
await page.locator('.sim-grab').tap();
await page.waitForTimeout(600);
r.E1_mode = await page.locator('.sim-card.expanded.mode-besoins').count() === 1;

// 6 barres, libellés, ordre du cahier (L R L R L R)
const rows = page.locator('.need-row');
r.E1_nb = await rows.count();
const labels = [];
for (let i = 0; i < r.E1_nb; i++) labels.push((await rows.nth(i).locator('.need-label').innerText()).trim());
r.E1_libelles = labels.join('|');
// Grille2 colonnes ×3 lignes : même y par paire, x croissant
const boxes = [];
for (let i = 0; i < r.E1_nb; i++) boxes.push(await rows.nth(i).boundingBox());
r.E1_grille2x3 =
  r.E1_nb === 6 &&
  boxes[0] && boxes[1] && boxes[2] && boxes[3] && boxes[4] && boxes[5] &&
  Math.abs(boxes[0].y - boxes[1].y) < 4 && boxes[0].x < boxes[1].x &&
  Math.abs(boxes[2].y - boxes[3].y) < 4 && boxes[2].y > boxes[0].y + 10 &&
  Math.abs(boxes[4].y - boxes[5].y) < 4 && boxes[4].y > boxes[2].y + 10;
// Barres :6 remplissages, états initiaux (tous ≥50 → vert)
r.E1_barres = await page.locator('.need-bar-fill').count();
r.E1_vert = await page.locator('.need-row[data-state="vert"]').count();
const w0 = await page.locator('.need-bar-fill').first().evaluate((e) => parseFloat(e.style.width || '0'));
r.E1_largeur = w0 > 50; // faim initiale80 %
// Pas d'ancien anneau / bulle
r.E1_sans_anneau = (await page.locator('.need-ring, .need-bubble').count()) === 0;

// Tap « Faim » → le Sim part remplir (file/trajectoire visible)
await rows.first().tap();
await page.waitForTimeout(1200);
r.E1_tap_action = await page.locator('.action-strip:not([hidden])').count() === 1;
// Vue repliée : l'indice est toujours là
await page.screenshot({ path: 'etape1-besoins.png', timeout: 25000 });
// ADAPTÉ (spec mobile) : plus de libellé SOUS LES PASTILLES en replié — le
// nom de l'action se lit dans la liste dépliée (feuille file).
await page.locator('.z-file').tap();
await page.waitForTimeout(550);
const noms = await page.locator('.fs-lib').allInnerTexts();
r.E1_tap_texte = noms.some((t) => t.trim().length > 0);
await page.touchscreen.tap(20, 120); // tap scène : fermer (spéc étape5)
await page.waitForTimeout(450);
r.E1_indice = ((await page.locator('.sim-hint').innerText()) || '').trim().length > 0;
r.E1_replie = (await page.locator('.sim-card.expanded').count()) === 0;
await page.screenshot({ path: 'etape1-replie.png', timeout: 25000 });

r.pageerrors = errs;
console.log(JSON.stringify(r, null, 1));
const ok = r.E1_mode && r.E1_nb === 6 &&
  r.E1_libelles === 'Faim|Social|Vessie|Divertissement|Hygiène|Énergie' &&
  r.E1_grille2x3 && r.E1_barres === 6 && r.E1_vert === 6 && r.E1_largeur &&
  r.E1_sans_anneau && r.E1_tap_action && r.E1_tap_texte &&
  r.E1_indice && r.E1_replie && errs.length === 0;
console.log(ok ? 'NEEDTAP PASS' : 'NEEDTAP FAIL');
await browser.close();
process.exit(ok ? 0 : 1);
