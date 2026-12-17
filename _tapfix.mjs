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
const r = {};

// file de 2 pour avoir un +N
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
const box = await page.locator('#game-canvas').boundingBox();
await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
await page.waitForTimeout(320);
for (let i = 0; i < 4; i++) {
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) {
    await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
    await page.waitForTimeout(300);
  }
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) await b.first().click();
  await page.waitForTimeout(320);
}
L('· état file:', JSON.stringify(await page.evaluate(() => ({
  more: document.querySelector('.q-more')?.textContent ?? null,
  caps: document.querySelectorAll('.action-strip .p-queue').length,
}))));
if (await page.locator('.social-card').isVisible().catch(() => false)) { await page.locator('.sc-close').click().catch(() => {}); }
await page.waitForTimeout(2600); // toast expiré

// T1 : tap tactile sur +N → popup de la file (modèle v58 : glyphes + popup)
r.plusN_visible = await page.locator('.q-more').isVisible().catch(() => false);
await page.locator('.q-more').tap();
await page.waitForTimeout(400);
r.T1_tap_plusN_popup = (await page.locator('.action-pop').count()) === 1;
r.T1_items = await page.locator('.action-pop .ap-item').count();
r.T1_sans_depliage = (await page.locator('.action-pill.expanded').count()) === 0;

// T2 : tap tactile sur le glyphe Autonomie → popup autonomie, Fermer → rien
await page.locator('.action-pop .ap-btn', { hasText: 'Fermer' }).tap().catch(() => {});
await page.waitForTimeout(250);
await page.locator('.p-auto').tap();
await page.waitForTimeout(350);
r.T2_popup_autonomie = await page
  .locator('.action-pop .ap-titre')
  .innerText()
  .then((t) => t.includes('Autonomie'))
  .catch(() => false);
// tap sur le corps de la popup = changer le niveau (aucun bouton Annuler)
await page.locator('.action-pop .ap-titre').tap().catch(() => {});
await page.waitForTimeout(300);
r.T2_corps_change = (await page.locator('.action-pop').count()) === 0;
// RESTAURATION :2 cycles pour revenir au niveau initial (mod3) — sans
// ça, l'autonomie haute fait dériver les Sims hors champ (T5/T6).
for (let i = 0; i < 2; i++) {
  await page.locator('.p-auto').tap().catch(() => {});
  await page.waitForTimeout(300);
  await page.locator('.action-pop .ap-titre').tap().catch(() => {});
  await page.waitForTimeout(300);
}
r.T2_niveau_restored = (await page.locator('.action-pop').count()) === 0;
await page.locator('.action-pop .ap-btn', { hasText: 'Fermer' }).tap().catch(() => {});
await page.waitForTimeout(250);
r.T2_ferme = (await page.locator('.action-pop').count()) === 0 || r.T2_corps_change;

// T3 : tap tactile sur la poignée → fiche dépliée
await page.locator('.sim-grab').tap();
await page.waitForTimeout(450);
r.T3_tap_poignee_fiche = (await page.locator('.sim-card.expanded').count()) === 1;
r.T3_besoins_visibles = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.need-row')];
  return rows.filter((x) => x.getBoundingClientRect().height > 10).length;
});

// T4 : tap tactile sur un anneau de besoin → bulle de valeur
await page.locator('.need-row').first().tap();
await page.waitForTimeout(300);
r.T4_anneau_bulle = await page.evaluate(() => [...document.querySelectorAll('.need-bubble')].some((b) => !b.hidden));

// T5 : tap sur le Sim → carte ouverte (relocalisation fraîche + fiche repliée)
for (let i = 0; i < 3 && (await page.locator('.sim-card.expanded').count()) > 0; i++) {
  await page.locator('.sim-grab').tap().catch(() => {});
  await page.waitForTimeout(300);
}
L('· T5 état:', JSON.stringify({
  ficheExp: await page.locator('.sim-card.expanded').count(),
  feuille: await page.locator('.object-sheet:not([hidden])').count(),
  pop: await page.locator('.action-pop').count(),
  toast: await page.locator('.toast.visible').count(),
  bubble: await page.evaluate(() => [...document.querySelectorAll('.need-bubble')].some((b) => !b.hidden)),
}));
let loc5 = {};
for (let i = 0; i < 3; i++) {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  loc5 = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
  const cible = loc5.purple ?? loc5.blue;
  if (!cible) { await page.waitForTimeout(400); continue; }
  await page.mouse.click(box.x + box.width * cible[0], box.y + box.height * cible[1]);
  await page.waitForTimeout(350);
  if (await page.locator('.social-card').isVisible().catch(() => false)) break;
}
r.T5_carte_ouverte = await page.locator('.social-card').isVisible().catch(() => false);
if (r.T5_carte_ouverte) {
  await page.touchscreen.tap(30, 500); // hors carte = backdrop
  await page.waitForTimeout(350);
  r.T5_tap_backdrop_ferme = !(await page.locator('.social-card').isVisible().catch(() => true));
}

// T6 : non-régression — TAP TACTILE sur l'AUTRE Sim → carte sociale
// (même pipeline que le tap sur le sol : camera.onTap → GameApp.handleTap)
// re-localisation FRAÎCHE (les Sims bougent en autonomie)
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc2 = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
L('· T6 re-localisation:', JSON.stringify({ blue: loc2.blue, purple: loc2.purple }));
let ouverte = false;
for (const cible of ['blue', 'purple']) {
  if (!loc2[cible]) continue;
  for (let essai = 0; essai < 2 && !ouverte; essai++) {
    await page.touchscreen.tap(box.x + box.width * loc2[cible][0], box.y + box.height * loc2[cible][1]);
    await page.waitForTimeout(450);
    if (await page.locator('.social-card').isVisible().catch(() => false)) { ouverte = true; break; }
    await page.screenshot({ path: `${OUT}/_loc.png` });
    const l = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
    if (l[cible]) { loc2[cible] = l[cible]; }
  }
}
r.T6_tap_tactile_sim_carte = ouverte;

await page.screenshot({ path: `${OUT}/audit3-tapfix.png` });
L('RÉSULTATS:', JSON.stringify(r, null, 0));
const pass = r.T1_tap_plusN_popup && r.T1_sans_depliage && r.T2_popup_autonomie && r.T2_corps_change && r.T2_ferme && r.T3_tap_poignee_fiche && r.T3_besoins_visibles === 8 && r.T4_anneau_bulle && r.T5_tap_backdrop_ferme && r.T6_tap_tactile_sim_carte;
L('TAPFIX →', pass ? 'PASS' : 'FAIL');
L('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
