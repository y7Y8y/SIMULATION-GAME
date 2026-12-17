import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const URL = 'http://localhost:4174/';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(7000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const r = {};
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);

// une action en cours (Discuter)
const box = await page.locator('#game-canvas').boundingBox();
await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
await page.waitForTimeout(350);
const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
if ((await b.count()) > 0) await b.first().click();
await page.waitForTimeout(400);
if (await page.locator('.social-card').isVisible().catch(() => false)) { await page.locator('.sc-close').click().catch(() => {}); }
await page.waitForTimeout(300);

// 1 · tap pastille → feuille + caméra remonte
await page.locator('.action-strip .p-social, .action-strip .p-current, .action-strip .p-queue').first().tap();
await page.waitForTimeout(600);
r.S1_feuille = await page.locator('.file-sheet').isVisible().catch(() => false);
r.S1_lignes = await page.locator('.file-sheet .fs-ligne').count();
r.S1_cam_up = await page.locator('#game-canvas.scene-up').count() === 1;

// 2 · ✕ grise retire (la feuille reste ouverte, rebuilt)
const n0 = r.S1_lignes;
await page.locator('.file-sheet .fs-x').first().tap();
await page.waitForTimeout(400);
const n1 = await page.locator('.file-sheet .fs-ligne').count();
const sheet1 = await page.locator('.file-sheet').count();
r.S2_x_retire = n1 < n0;
// lignes restantes → feuille ouverte ; liste vide → feuille fermée
r.S2_feuille_reste = n1 > 0 ? sheet1 === 1 : sheet1 === 0;

// 3 · tap scène = fermer + caméra redescend
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(700);
r.S3_ferme = (await page.locator('.file-sheet').count()) === 0;
r.S3_cam_down = (await page.locator('#game-canvas.scene-up').count()) === 0;

// 4 · visage = anneaux (expanded), scène referme
await page.locator('.sim-face-btn').tap();
await page.waitForTimeout(500);
r.S4_visage_anneaux = await page.locator('.sim-card.expanded').count() === 1;
r.S4_cam_up = await page.locator('#game-canvas.scene-up').count() === 1;
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(600);
r.S4_scene_replie = (await page.locator('.sim-card.expanded').count()) === 0;

// 5 · nom « Léa › » = fiche (profil)
await page.locator('.sim-name').tap();
await page.waitForTimeout(450);
r.S5_nom_fiche = await page.locator('.sim-card.expanded').count() === 1;
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(400);

// 6 · badge = changer de Sim (2 sims au départ)
const nom0 = await page.locator('.sim-name').innerText();
const badge = page.locator('.sim-count');
if ((await badge.count()) > 0 && (await badge.innerText()).trim()) {
  await badge.tap();
  await page.waitForTimeout(450);
  const nom1 = await page.locator('.sim-name').innerText();
  r.S6_badge_switch = nom1 !== nom0;
} else r.S6_badge_switch = 'badge absent';

// 7 · tailles réduites (pastille + anneau)
r.S7_pitem_h = await page.evaluate(() => Math.round(document.querySelector('.p-item')?.getBoundingClientRect().height ?? 0));
r.S7_ring = await page.evaluate(() => Math.round(document.querySelector('.need-ring')?.getBoundingClientRect().width ?? 0));

console.log('RÉSULTATS:', JSON.stringify(r));
console.log('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
const ok = r.S1_feuille && r.S1_cam_up && r.S2_x_retire && r.S2_feuille_reste && r.S3_ferme && r.S3_cam_down && r.S4_visage_anneaux && r.S4_scene_replie && r.S5_nom_fiche && r.S6_badge_switch === true;
console.log('V59 →', ok ? 'PASS' : 'FAIL');
await browser.close();
