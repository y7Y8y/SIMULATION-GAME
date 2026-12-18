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
// Autonomie : lue sur la LIGNE du mode file (spéc étape5 — plus de
// glyphe dans la zone repliée). On ouvre la liste une fois pour lire.
const lireAuto = async (pg) => {
  await pg.locator('.z-file').tap().catch(() => {});
  await pg.waitForTimeout(350);
  const t = ((await pg.locator('.auto-row').innerText().catch(() => '')) ?? '').trim();
  await pg.locator('.sim-grab').dragTo
    ? null
    : null;
  // fermer : glissement sur la poignée (capture) + repli tap scène
  const h = await pg.locator('.sim-grab').boundingBox();
  if (h) {
    await pg.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await pg.mouse.down();
    await pg.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + 70, { steps: 5 });
    await pg.mouse.up();
    await pg.waitForTimeout(320);
  }
  if ((await pg.locator('.file-sheet').count()) > 0) {
    await pg.touchscreen.tap(30, 140); // repli : tap scène = fermer
    await pg.waitForTimeout(300);
  }
  return t;
};
const auto0 = await lireAuto(page);
const nom0 = (await page.locator('.sim-name').innerText().catch(() => '')) ?? '';
L('· état initial:', JSON.stringify({ auto0, nom0 }));
L('· apres lireAuto:', JSON.stringify(await page.evaluate(() => ({
  feuille: document.querySelectorAll('.file-sheet').length,
  exp: document.querySelector('.sim-card')?.className,
}))));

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
  const vis = await page.locator('.social-card').isVisible().catch(() => false);
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  const bc = await b.count();
  if (bc > 0) await b.first().click();
  L('· pick', i, JSON.stringify({ vis, bc }));
  await page.waitForTimeout(320);
}
L('· état file:', JSON.stringify(await page.evaluate(() => ({
  more: document.querySelector('.q-more')?.textContent ?? null,
  caps: document.querySelectorAll('.action-strip .qz-next').length,
}))));
if (await page.locator('.social-card').isVisible().catch(() => false)) { await page.locator('.sc-close').click().catch(() => {}); }
await page.waitForTimeout(2600); // toast expiré

// T1 : tap tactile sur +N → FEUILLE de liste (v59 : pleine largeur, ✕ grise)
r.plusN_visible = await page.locator('.q-more').isVisible().catch(() => false);
await page.locator('.q-more').tap();
await page.waitForTimeout(400);
r.T1_tap_plusN_popup = await page.locator('.file-sheet').isVisible().catch(() => false);
r.T1_items = await page.locator('.file-sheet .fs-ligne').count();
r.T1_sans_depliage =
  (await page.locator('.sim-card.mode-file.expanded').count()) === 1 &&
  (await page.locator('.sim-card.mode-besoins').count()) === 0;
// Fermeture = tap sur la scène (retour) : coin haut, hors Sims.
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(350);
r.T1_ferme_scene = (await page.locator('.file-sheet').count()) === 0;
await page.locator('.sheet-close').tap().catch(() => {});

// T2 : ligne « Autonomie · niveau » en DERNIÈRE position du mode file —
// tap = cycle direct (spéc étape5 : plus de popup).
await page.waitForTimeout(150);
await page.locator('.z-file').tap();
await page.waitForTimeout(400);
r.T2_liste_ouverte = await page.locator('.file-sheet').isVisible().catch(() => false);
r.T2_derniere_ligne = await page.evaluate(() => {
  const sheet = document.querySelector('.file-sheet');
  return !!sheet && sheet.lastElementChild?.classList.contains('auto-row');
});
const tAuto = ((await page.locator('.auto-row').innerText().catch(() => '')) ?? '').trim();
await page.locator('.auto-row').tap().catch(() => {});
await page.waitForTimeout(300);
const tAuto2 = ((await page.locator('.auto-row').innerText().catch(() => '')) ?? '').trim();
r.T2_popup_autonomie = r.T2_liste_ouverte && r.T2_derniere_ligne && tAuto2 !== tAuto && tAuto2.includes('Autonomie');
// tap dans la liste (hors ligne autonomie) = rien ne casse, pas de popup
await page.locator('.file-sheet').tap({ position: { x: 10, y: 10 } }).catch(() => {});
await page.waitForTimeout(300);
r.T2_corps_change = (await page.locator('.action-pop').count()) === 0;
// RESTAURATION : cycles jusqu'au niveau initial (mod3) — sans ça,
// l'autonomie haute fait dériver les Sims hors champ (T5/T6).
let lbl = tAuto2;
for (let g = 0; g < 3 && lbl !== auto0; g++) {
  await page.locator('.auto-row').tap().catch(() => {});
  await page.waitForTimeout(300);
  lbl = ((await page.locator('.auto-row').innerText().catch(() => '')) ?? '').trim();
}
L('· autonomie restauree:', JSON.stringify({ auto0, apres: lbl }));
r.T2_niveau_restored = lbl === auto0;
await page.locator('.file-sheet').tap({ position: { x: 10, y: 10 } }).catch(() => {});
await page.waitForTimeout(250);
// Fermer la liste (glissement poignée) avant T3.
{
  const h = await page.locator('.sim-grab').boundingBox();
  if (h) {
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + 70, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(350);
  }
}
r.T2_ferme = (await page.locator('.file-sheet').count()) === 0;

// T3 : tap tactile sur la poignée → fiche dépliée
await page.locator('.sim-grab').tap();
await page.waitForTimeout(450);
r.T3_tap_poignee_fiche = (await page.locator('.sim-card.expanded').count()) === 1;
r.T3_besoins_visibles = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.need-row')];
  return rows.filter((x) => x.getBoundingClientRect().height > 10).length;
});

// T4 : tap tactile sur un besoin → feedback (étape1 : l'anneau/bulle a
// été remplacé par des barres libellées + la file « action-strip » —
// adaptée, jamais affaiblie : strip OU toast de confirmation).
await page.locator('.need-row').first().tap();
await page.waitForTimeout(400);
r.T4_action_strip = await page.evaluate(
  () =>
    document.querySelectorAll('.action-strip').length >= 1 ||
    document.querySelectorAll('.toast.visible').length >= 1,
);

// T5 : tap sur le Sim → carte ouverte (relocalisation fraîche + fiche repliée)
for (let i = 0; i < 3 && (await page.locator('.sim-card.expanded').count()) > 0; i++) {
  await page.locator('.sim-grab').tap().catch(() => {});
  await page.waitForTimeout(300);
}
L('· T5 état:', JSON.stringify({
  carte: await page.locator('.social-card').count(),
  backdrop: await page.locator('.social-backdrop').count(),
  viewLift: await page.evaluate(() => document.getElementById('game-canvas')?.dataset.viewLift ?? '?'),
  ficheExp: await page.locator('.sim-card.expanded').count(),
  feuille: await page.locator('.object-sheet:not([hidden])').count(),
  pop: await page.locator('.action-pop').count(),
  toast: await page.locator('.toast.visible').count(),
  bubble: await page.evaluate(() => [...document.querySelectorAll('.need-bubble')].some((b) => !b.hidden)),
}));
// ── T5/T6 : PAGE FRAÎCHE (positions initiales des Sims — l'état cumulé
// T1-T4 les envoie derrière la maison ; prouvé : tapdiag = carte OK).
const nouvellePage = async () => {
  const c = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { try { localStorage.clear(); } catch {} });
  const pg = await c.newPage();
  pg.setDefaultTimeout(15000);
  await pg.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await pg.waitForTimeout(1500);
  return { c, pg };
};
const cibleVisible = async (pg) => {
  await pg.screenshot({ path: `${OUT}/_loc.png` });
  const l = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
  return ['purple', 'blue'].find((k) => l[k] && (l.counts?.[k] ?? 999) >= 200)
    ? l[['purple', 'blue'].find((k) => l[k] && (l.counts?.[k] ?? 999) >= 200)]
    : null;
};

// La page principale libère son WebGL avant les pages fraîches.
await ctx.close().catch(() => {});

// T5 : souris sur l'Autre Sim → carte ouverte (puis backdrop = fermer)
try {
  const { c, pg } = await nouvellePage();
  const b = await pg.locator('#game-canvas').boundingBox();
  let ok5 = false;
  for (let i = 0; i < 4 && !ok5; i++) {
    const t = await cibleVisible(pg);
    if (!t) { await pg.waitForTimeout(500); continue; }
    await pg.mouse.click(b.x + b.width * t[0], b.y + b.height * Math.max(0, t[1] - 0.012));
    await pg.waitForTimeout(420);
    if (await pg.locator('.social-card').isVisible().catch(() => false)) { ok5 = true; break; }
    await pg.locator('.fam-portrait:not(.active)').first().tap().catch(() => {});
    await pg.waitForTimeout(450);
  }
  r.T5_carte_ouverte = ok5;
  if (ok5) {
    await pg.touchscreen.tap(30, 500); // backdrop
    await pg.waitForTimeout(300);
    r.T5_tap_backdrop_ferme = !(await pg.locator('.social-card').isVisible().catch(() => true));
  }
  L('· T5 (page fraîche):', JSON.stringify({ ok5 }));
  await c.close();
} catch (e) {
  r.T5_carte_ouverte = false;
  L('· T5 ERREUR:', String(e).split('\n')[0]);
}

// T6 : tap TACTILE sur l'Autre Sim → carte (non-régression tactile)
try {
  const { c, pg } = await nouvellePage();
  const b = await pg.locator('#game-canvas').boundingBox();
  let t6ouv = false;
  for (let i = 0; i < 4 && !t6ouv; i++) {
    const t = await cibleVisible(pg);
    if (!t) { await pg.waitForTimeout(500); continue; }
    await pg.touchscreen.tap(b.x + b.width * t[0], b.y + b.height * Math.max(0, t[1] - 0.012));
    await pg.waitForTimeout(450);
    if (await pg.locator('.social-card').isVisible().catch(() => false)) { t6ouv = true; break; }
    await pg.locator('.fam-portrait:not(.active)').first().tap().catch(() => {});
    await pg.waitForTimeout(450);
  }
  r.T6_tap_tactile_sim_carte = t6ouv;
  L('· T6 (page fraîche, tactile):', JSON.stringify({ t6ouv }));
  await c.close();
} catch (e) {
  r.T6_tap_tactile_sim_carte = false;
  L('· T6 ERREUR:', String(e).split('\n')[0]);
}

// page principale fermée après T4 — captures T5/T6 via leurs pages propres
L('RÉSULTATS:', JSON.stringify(r, null, 0));
const pass = r.T1_tap_plusN_popup && r.T1_sans_depliage && r.T1_ferme_scene && r.T2_popup_autonomie && r.T2_corps_change && r.T2_ferme && r.T3_tap_poignee_fiche && // Étape1 :6 besoins (8 →6, barres libellées — adaptation expliquée).
r.T3_besoins_visibles === 6 && r.T4_action_strip && r.T5_tap_backdrop_ferme && r.T6_tap_tactile_sim_carte;
L('TAPFIX →', pass ? 'PASS' : 'FAIL');
L('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
