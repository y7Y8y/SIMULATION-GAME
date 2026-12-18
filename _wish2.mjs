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

// Rangée toujours visible, près du portrait : total +3 souhaits
r.E2_strip = await page.locator('.wishes-strip').count() === 1;
r.E2_nb = await page.locator('.wish-chip').count();
r.E2_total = (await page.locator('.wishes-total').innerText()).replace(/\s/g, '').length > 0;
// Anciens éléments supprimés
r.E2_sans_puce = (await page.locator('.pts-chip').count()) === 0;
r.E2_sans_pane = (await page.locator('.wishes-pane, .wish-row').count()) === 0;
// ADAPTÉ (spec mobile) : les pastilles n'affichent plus de texte — le nom
// du souhait vit dans l'aria-label (le détail affiche le texte complet).
const chipLabels = () =>
  page.locator('.wish-chip').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
const labels0 = await chipLabels();
r.E2_pts = (await page.locator('.wish-chip-pts').first().innerText()).trim() === '+25';
await page.screenshot({ path: 'etape2-souhaits.png', timeout: 25000 });

// Tap souhait → détail + Passer
await page.locator('.wish-chip').first().tap();
await page.waitForTimeout(400);
r.E2_detail = await page.locator('.wish-detail').count() === 1;
r.E2_detail_libelle = (await page.locator('.wish-detail-label').innerText()).trim().length > 0;
r.E2_detail_pts = (await page.locator('.wish-detail-pts').innerText()).includes('+25');
await page.screenshot({ path: 'etape2-detail.png', timeout: 25000 });

// Passer → remplacement immédiat, gratuit (ne DÉPENSE jamais), toujours3.
// Un souhait peut se réaliser en même temps (+25 gagné pendant le jeu) :
// on compare donc les points avant/après au lieu d'exiger « 0 ».
const totalAvant = Number((await page.locator('.wishes-total').innerText()).replace(/\D/g, ''));
await page.locator('.wish-pass').tap();
await page.waitForTimeout(500);
r.E2_ferme = (await page.locator('.wish-detail').count()) === 0;
r.E2_toujours3 = await page.locator('.wish-chip').count() === 3;
const labels1 = await chipLabels();
r.E2_remplace = labels1.length === 3 && !labels1.includes(labels0[0]);
r.E2_total_txt = await page.locator('.wishes-total').innerText();
const totalApres = Number(r.E2_total_txt.replace(/\D/g, ''));
r.E2_total_zero = totalApres >= totalAvant; // gratuit : jamais de dépense

// Fermer par tap à côté si réouvert (backdrop)
await page.locator('.wish-chip').nth(1).tap();
await page.waitForTimeout(300);
await page.locator('.wish-detail-backdrop').tap({ position: { x: 20, y: 20 } });
await page.waitForTimeout(300);
r.E2_backdrop = (await page.locator('.wish-detail').count()) === 0;

r.pageerrors = errs;
console.log(JSON.stringify(r, null, 1));
const ok = r.E2_strip && r.E2_nb === 3 && r.E2_total && r.E2_sans_puce && r.E2_sans_pane &&
  r.E2_pts && r.E2_detail && r.E2_detail_libelle && r.E2_detail_pts && r.E2_ferme &&
  r.E2_toujours3 && r.E2_remplace && r.E2_total_zero && r.E2_backdrop && errs.length === 0;
console.log(ok ? 'WISH2 PASS' : 'WISH2 FAIL');
await browser.close();
process.exit(ok ? 0 : 1);
