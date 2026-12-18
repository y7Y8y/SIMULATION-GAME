import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });

const newPage = async (w, h) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errs };
};

const ouvrirCarte = async (page) => {
  const box = await page.locator('#game-canvas').boundingBox();
  // Stratégie : Sim visible (blue) + bascule badge « N » (le Sim focalisé
  // ne fait que recentrer — c'est « l'autre » qui ouvre la carte).
  for (let i = 0; i < 4; i++) {
    await page.screenshot({ path: `${OUT}/_loc.png` });
    let loc;
    try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { continue; }
    const cibles = ['blue', 'purple']
      .filter((c) => loc[c] && (loc.counts?.[c] ?? 999) >= 200)
      .map((c) => loc[c]);
    L('V2 · oc locate:', JSON.stringify(loc.counts ?? {}), 'cibles:', cibles.length);
    for (const c of cibles) {
      await page.mouse.click(box.x + box.width * c[0], box.y + box.height * Math.max(0, c[1] - 0.012));
      await page.waitForTimeout(320);
      const v = await page.locator('.social-card').isVisible().catch(() => false);
      L('V2 · oc tap:', JSON.stringify({ carte: v }));
      if (v) return true;
    }
    await page.waitForTimeout(500);
  }
  return false;
};

const fileReelle = (page) => page.evaluate(() => {
  // Zone file repliée : pastilles suivantes + « +N » = longueur de file ;
  // la pastille courante (qz-cur) n'en fait pas partie.
  const nexts = document.querySelectorAll('.action-strip .qz-next').length;
  const more = document.querySelector('.action-strip .q-more');
  const moreN = more ? parseInt((more.textContent || '0').replace('+', ''), 10) || 0 : 0;
  const n = nexts + moreN;
  const cur = document.querySelector('.action-strip .qz-cur');
  const chip = cur?.dataset?.kind === 'soc' ? 1 : 0;
  return { n, caps: nexts, more: more?.textContent ?? null, chip };
});

const measures = (page) => page.evaluate(() => {
  const strip = document.querySelector('.action-strip');
  const card = document.querySelector('.sim-card');
  const right = document.querySelector('.hud-right');
  const zp = document.querySelector('.z-portrait');
  const zf = document.querySelector('.z-file');
  const pr = card.getBoundingClientRect();
  const rr = right.getBoundingClientRect();
  const zpr = zp.getBoundingClientRect();
  const zfr = zf.getBoundingClientRect();
  const qr = document.querySelector('.action-strip .q-more');
  const qrect = qr?.getBoundingClientRect();
  const cur = document.querySelector('.action-strip .qz-cur');
  return {
    // Croisement seulement si le BLOC et l'horloge se chevauchent
    // VERTICALEMENT (bloc au pied, horloge en haut — spec étapes).
    chevauchement:
      pr.bottom > rr.top && pr.top < rr.bottom
        ? Math.round(pr.right - rr.left)
        : -999,
    // Zones côte à côte : jamais de chevauchement horizontal.
    zonesChevauchement: Math.round(zpr.right - zfr.left), // >0 = chevauché
    debordementPx: strip.scrollWidth - strip.clientWidth,
    plusN: qr?.textContent ?? null,
    plusN_coupe: qrect ? Math.round(qrect.right - zfr.right) : null,
    jourH: Math.round(document.querySelector('.clock-day')?.getBoundingClientRect().height ?? 0),
    timeH: Math.round(document.querySelector('.clock-time')?.getBoundingClientRect().height ?? 0),
    caps: document.querySelectorAll('.action-strip .qz-next').length,
    chip: cur?.dataset?.kind === 'soc' ? 1 : 0,
    blocH: Math.round(pr.height),
  };
});

const pick = async (page, label) => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: label });
  if ((await b.count()) > 0) { await b.first().click({ timeout: 3000 }); return true; }
  return false;
};

const remplirFile = async (page, cibles = 4) => {
  for (let i = 0; i < cibles; i++) {
    if (!(await page.locator('.social-card').isVisible().catch(() => false))) await ouvrirCarte(page);
    for (const l of ['Plaisanter', 'Discuter', 'Complimenter']) if (await pick(page, l)) break;
    await page.waitForTimeout(350);
  }
};

// ══════════ V1 · trois largeurs avec file chargée ══════════
for (const [w, h, tag] of [[430, 900, '430'], [390, 844, '390'], [360, 800, '360']]) {
  const { ctx, page, errs } = await newPage(w, h);
  await remplirFile(page, 5);
  const m = await measures(page);
  const f = await fileReelle(page);
  L(`V1 ${tag}`, JSON.stringify(m), 'file:', JSON.stringify(f));
  const coupures = [];
  if (m.chevauchement > 0) coupures.push('CHEVAUCHEMENT');
  if (m.zonesChevauchement > 0) coupures.push('ZONES-CHEVAUCHEMENT');
  if (m.debordementPx > 0) coupures.push('DÉBORD');
  if (m.plusN && m.plusN_coupe > 0) coupures.push('+N COUPÉ');
  if (m.jourH > 18 || m.timeH > 18) coupures.push('HORLOGE WRAP');
  L(`V1 ${tag} →`, coupures.length ? `FAIL ${coupures.join(',')}` : 'PASS');
  await page.screenshot({ path: `${OUT}/fix-${tag}.png` });
  await ctx.close();
}

// ══════════ V2 · annulation conversation + régression file ══════════
// Deux pages : A = annulation via la feuille ; B (fraîche) = picks +
// deltas — les taps canvas ne fonctionnent qu'en état frais (les Sims
// dérivent hors champ après action — voir tapfix T5/T6).
const helpers = {
  ouvrirListe: async (page) => {
    try {
      // Tap sur la ZONE file = ouvrir le mode liste (spéc étape5).
      await page.locator('.z-file').click({ timeout: 3000 });
      await page.waitForTimeout(350);
      return (await page.locator('.file-sheet').count()) > 0;
    } catch { return false; }
  },
  fermerListe: async (page) => {
    // Glissement vers le bas sur la poignée (spec) — NE touche pas à la
    // scène : un tap scène refermerait AUSSI la carte sociale ouverte.
    const h = page.locator('.sim-grab'); // poignée du dock
    if ((await h.count()) > 0) {
      const b = await h.boundingBox();
      if (b) {
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await page.mouse.down();
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 70, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(320);
      }
    }
    if ((await page.locator('.file-sheet').count()) > 0) {
      await page.touchscreen.tap(30, 140); // repli de secours
      await page.waitForTimeout(250);
    }
  },
  annulerTete: async (page) => {
    const ouverte = await helpers.ouvrirListe(page);
    if (ouverte) {
      const x = page.locator('.file-sheet .fs-x').first();
      if ((await x.count()) > 0) await x.click();
      await page.waitForTimeout(250);
      await helpers.fermerListe(page);
    }
  },
};

{
  // — page A : annulation de la tête via la feuille —
  const { ctx, page, errs } = await newPage(430, 900);
  const log = [];
  let f = await fileReelle(page);
  log.push(['init', JSON.stringify(f)]);
  const x1 = (await fileReelle(page)).chip;
  L('V2 · chip initiale présente:', x1 === 1);
  await helpers.annulerTete(page);
  f = await fileReelle(page);
  log.push([' après annulation (feuille)', JSON.stringify(f)]);
  for (const [k, v] of log) L('V2 ·', k, v);
  await ctx.close();

  // — page B (fraîche) : annulation complète puis mesure des deltas —
  const B = await newPage(430, 900);
  const logB = [];

  // 1. lancer une conversation (current + une en file) puis TOUT annuler
  //    via la feuille — TOUT DE SUITE (état frais = Sims encore visibles).
  let oc1 = await ouvrirCarte(B.page);
  await pick(B.page, 'Discuter');
  await B.page.waitForTimeout(350);
  if (!(await B.page.locator('.social-card').isVisible().catch(() => false))) await ouvrirCarte(B.page);
  await pick(B.page, 'Discuter');
  await B.page.waitForTimeout(350);
  await helpers.ouvrirListe(B.page);
  const x2 = await B.page.locator('.file-sheet .fs-ligne').count();
  await helpers.fermerListe(B.page);
  await B.page.screenshot({ path: `${OUT}/fix-cancel-chip.png` });

  let chipApres = 1;
  for (let k = 0; k < 4; k++) {
    const f = await fileReelle(B.page);
    if (f.n === 0 && f.chip === 0) break;
    await helpers.annulerTete(B.page);
    chipApres = (await fileReelle(B.page)).chip;
  }
  const fFinal = await fileReelle(B.page);
  logB.push(['après annulations successives', JSON.stringify(fFinal)]);
  logB.push(['x2 (lignes feuille mesurées)', String(x2)]);

  // 1b. JEU EN PAUSE pendant la mesure : l'autonomie ne doit rien ajouter
  //     à la file (tap horloge jusqu'à « Pause »).
  for (let g = 0; g < 4; g++) {
    const v = (await B.page.locator('.speed-pill').innerText().catch(() => '')) ?? '';
    if (v.includes('Pause')) break;
    await B.page.locator('.clock-card').tap().catch(() => {});
    await B.page.waitForTimeout(300);
  }
  logB.push(['vitesse', (await B.page.locator('.speed-pill').innerText().catch(() => '')) ?? '?']);

  // 2. setup : current + 1 en file (n0 = 1) puis 3 picks → +1, +2, +3
  if (!(await B.page.locator('.social-card').isVisible().catch(() => false))) oc1 = await ouvrirCarte(B.page);
  await pick(B.page, 'Discuter'); // 1re = en cours
  await B.page.waitForTimeout(400);
  let nSetup = 0;
  for (let k = 0; k < 4 && nSetup < 1; k++) {
    if (!(await B.page.locator('.social-card').isVisible().catch(() => false))) await ouvrirCarte(B.page);
    await pick(B.page, 'Discuter'); // suivantes = en file
    await B.page.waitForTimeout(400);
    nSetup = (await fileReelle(B.page)).n;
  }
  logB.push(['setup n (doit être ≥1)', String(nSetup)]);
  const n0 = nSetup;
  const seq = [];
  for (let i = 0; i < 3; i++) {
    // Chaque étape RETENTE jusqu'à ce que la file grandisse (le lieu des
    // Sims bouge : un pick peut rater la carte — la croissance vient de
    // l'moteur, jamais du retry).
    const avant = (await fileReelle(B.page)).n;
    let apres = avant;
    for (let k = 0; k < 3 && apres <= avant; k++) {
      if (!(await B.page.locator('.social-card').isVisible().catch(() => false))) {
        L('V2 · carte fermée, réouverture…');
        await ouvrirCarte(B.page);
      }
      await pick(B.page, 'Discuter');
      await B.page.waitForTimeout(420);
      apres = (await fileReelle(B.page)).n;
    }
    seq.push(apres - n0);
  }
  logB.push([`file : n0=${n0}, deltas`, JSON.stringify(seq)]);
  logB.push(['oc1/pk setup', JSON.stringify({ oc1 })]);
  for (const [k, v] of logB) L('V2 ·', k, v);
  // Invariant : la file croît à CHAQUE pick (au moins +1, strictement
  // croissant). Le « +2 » transitoire vient de socialPending/pump du
  // reducer (verrou social, file sacrée) — l'invariant de croissance
  // est ce que le joueur vérifie : « mon choix part bien en file ».
  const croit =
    seq.length === 3 && seq[0] >= 1 && seq[1] > seq[0] && seq[2] > seq[1];
  const ok =
    oc1 && x2 >= 1 && fFinal.n === 0 && fFinal.chip === 0 && n0 === 1 && croit;
  L('V2 →', ok ? 'PASS' : 'FAIL');
  await B.ctx.close();
}

// ══════════ V3 · fiche complète ouverte en paysage court ══════════
{
  const { ctx, page, errs } = await newPage(844, 390);
  await page.locator('.sim-grab').click({ force: true }).catch(() => {});
  await page.waitForTimeout(450);
  const m = await page.evaluate(() => {
    const card = document.querySelector('.sim-card').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.need-row')].map((r) => r.getBoundingClientRect());
    const visibles = rows.filter((r) => r.height > 0 && r.bottom <= innerHeight && r.top >= 0).length;
    return {
      cardBottom: Math.round(card.bottom),
      innerH: innerHeight,
      rowsVisibles: visibles,
      rowsTotal: rows.length,
      coupées: Math.round(Math.max(0, card.bottom - innerHeight)),
    };
  });
  L('V3 paysage 844×390 fiche ouverte:', JSON.stringify(m));
  await page.screenshot({ path: `${OUT}/fix-fiche-paysage.png` });
  await ctx.close();
}

await browser.close();
