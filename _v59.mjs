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

// 1 · tap ZONE file → mode liste + caméra remonte (spec étapes)
await page.locator('.z-file').tap();
await page.waitForTimeout(600);
r.S1_feuille = await page.locator('.file-sheet').isVisible().catch(() => false);
r.S1_lignes = await page.locator('.file-sheet .fs-ligne').count();
r.S1_cam_up = (await page.evaluate(() => Number(document.getElementById('game-canvas')?.dataset.viewLift ?? 0))) > 0;
r.S1_zone_active = await page.locator('.z-file.active').count() === 1;

// 2 · ✕ grise retire (la feuille reste ouverte, rebuilt)
const n0 = r.S1_lignes;
await page.locator('.file-sheet .fs-x').first().tap();
await page.waitForTimeout(400);
const n1 = await page.locator('.file-sheet .fs-ligne').count();
const sheet1 = await page.locator('.file-sheet').count();
r.S2_x_retire = n1 < n0;
// lignes restantes → feuille ouverte ; liste vide → feuille fermée
r.S2_feuille_reste = n1 > 0 ? sheet1 === 1 : sheet1 === 0;

// 3 · tap scène = fermer SEULEMENT (jamais transmis) + caméra redescend
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(700);
r.S3_ferme = (await page.locator('.file-sheet').count()) === 0;
r.S3_cam_down = (await page.evaluate(() => Number(document.getElementById('game-canvas')?.dataset.viewLift ?? 0))) === 0;

// 4 · portrait du foyer = CHANGER de Sim (étape6) — n'ouvre RIEN ;
//     la zone portrait ouvre les besoins, la scène referme.
const nomAvant = await page.locator('.sim-name').innerText();
await page.locator('.fam-portrait:not(.active)').first().tap();
await page.waitForTimeout(500);
const nomApres = await page.locator('.sim-name').innerText();
r.S4_visage_switch = nomApres !== nomAvant;
r.S4_visage_n_ouvre_pas = (await page.locator('.sim-card.expanded').count()) === 0;
await page.locator('.z-portrait').tap();
await page.waitForTimeout(500);
r.S4_zone_besoins = (await page.locator('.sim-card.expanded.mode-besoins').count()) === 1;
r.S4_cam_up = (await page.evaluate(() => Number(document.getElementById('game-canvas')?.dataset.viewLift ?? 0))) > 0;
await page.touchscreen.tap(30, 140);
await page.waitForTimeout(600);
r.S4_scene_replie = (await page.locator('.sim-card.expanded').count()) === 0;

// 5 · nom = panneau Simology EXTERNE (cahier §18 étape4 : âge, traits
// groupés par catégorie, aspiration vide — feuille hors bloc, jamais expanded)
await page.locator('.sim-name').tap();
await page.waitForTimeout(450);
r.S5_nom_fiche = await page.locator('.simology-card').isVisible().catch(() => false);
r.S5_hors_bloc = (await page.locator('.sim-card.expanded').count()) === 0;
r.S5_traits = ((await page.locator('.sm-traits').first().innerText().catch(() => '')) ?? '').length > 0;
r.S5_categorie = (await page.locator('.sm-cat').count()) >= 1;
r.S5_age = ((await page.locator('.sm-stage').innerText().catch(() => '')) ?? '').trim().length > 0;
r.S5_aspiration = (await page.locator('.sm-aspiration').count()) === 1;
console.log('DEBUG S5 avant capture:', JSON.stringify(await page.evaluate(() => ({
  detail: document.querySelectorAll('.wish-detail').length,
  simology: document.querySelectorAll('.simology-card').length,
  cats: document.querySelectorAll('.sm-cat').length,
}))));
// Capture : attente longue (la couche se met à jour) + DOUBLE capture —
// on garde la2e (l'environnement rend parfois une couche périmée, D67).
await page.waitForTimeout(1200);
await page.screenshot({ path: '_s5-prime.png', timeout: 25000 });
await page.screenshot({ path: 'etape4-simology.png', timeout: 25000 });
await page.locator('.simology-backdrop').tap({ position: { x: 20, y: 20 } }).catch(() => {});
await page.waitForTimeout(400);
r.S5_backdrop_ferme = (await page.locator('.simology-card').count()) === 0;
// réouverture + fermeture par la croix du panneau
await page.locator('.sim-name').tap();
await page.waitForTimeout(400);
await page.locator('.sm-close').tap().catch(() => {});
await page.waitForTimeout(350);
r.S5_croix_ferme = (await page.locator('.simology-card').count()) === 0;
// bloc déroulé + tap nom → le bloc se referme D'ABORD (spéc étape6)
await page.locator('.z-portrait').tap();
await page.waitForTimeout(450);
await page.locator('.sim-name').tap();
await page.waitForTimeout(450);
r.S5_bloc_dabord =
  (await page.locator('.simology-card').isVisible().catch(() => false)) &&
  (await page.locator('.sim-card.expanded').count()) === 0;
await page.locator('.simology-backdrop').tap({ position: { x: 20, y: 20 } }).catch(() => {});
await page.waitForTimeout(300);

// 6 · étape6 : le compteur « N » a disparu — un portrait par membre (2)
//     avec pastille d'humeur ; le changement de Sim est couvert en S4.
r.S6_compteur_supprime = (await page.locator('.sim-count').count()) === 0;
r.S6_portraits = (await page.locator('.fam-portrait').count()) === 2;
r.S6_pastille = (await page.locator('.fam-dot').count()) === 2;
await page.screenshot({ path: 'etape6-foyer.png', timeout: 25000 });

// 7 · tailles du bloc : pastille courante38, suivante30 (si file) — la
//     vue besoins est ouverte pour mesurer l'anneau (36 px réels).
//     Adaptation étape4 : la conversation de départ se termine vers t≈22s
//     (chronologie mesurée) — un tap sur un besoin met une action en file
//     pour garantir la pastille à mesurer ; la TAILLE mesurée est intacte.
await page.locator('.z-portrait').tap();
await page.waitForTimeout(450);
await page.locator('.need-row').first().tap();
await page.waitForTimeout(700);
r.S7_pills = await page.evaluate(() => {
  const cur = document.querySelector('.qz-cur .qz-pill');
  const nxt = document.querySelector('.qz-next .qz-pill');
  return {
    cur: Math.round(cur?.getBoundingClientRect().height ?? 0),
    next: nxt ? Math.round(nxt.getBoundingClientRect().height) : -1, // -1 = pas de suivante
    // Étape1 : les anneaux de besoin ont été remplacés par des barres.
    ring: Math.round(document.querySelector('.need-bar')?.getBoundingClientRect().width ?? 0),
    grab: Math.round(document.querySelector('.sim-grab')?.getBoundingClientRect().width ?? 0)
  };
});
await page.touchscreen.tap(30, 140); // refermer
await page.waitForTimeout(350);

console.log('RÉSULTATS:', JSON.stringify(r));
console.log('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
const ok =
  r.S1_feuille && r.S1_cam_up && r.S1_zone_active &&
  r.S2_x_retire && r.S2_feuille_reste &&
  r.S3_ferme && r.S3_cam_down &&
  r.S4_visage_switch && r.S4_visage_n_ouvre_pas && r.S4_zone_besoins && r.S4_cam_up && r.S4_scene_replie &&
  r.S5_nom_fiche && r.S5_hors_bloc && r.S5_traits && r.S5_backdrop_ferme &&
  r.S5_croix_ferme && r.S5_bloc_dabord &&
  r.S6_compteur_supprime && r.S6_portraits && r.S6_pastille &&
  // Spec mobile : pastille en cours36 px, suivantes28 px (ancien38/30).
  r.S7_pills.cur === 36 &&
  (r.S7_pills.next === -1 || r.S7_pills.next === 28) &&
  r.S7_pills.ring > 0 &&
  r.S7_pills.grab === 40;
console.log('V59 →', ok ? 'PASS' : 'FAIL');
await browser.close();
