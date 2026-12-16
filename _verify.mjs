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
  await page.screenshot({ path: `${OUT}/_loc.png` });
  let loc;
  try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return false; }
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  for (const [tx, ty] of [[loc.purple[0], loc.purple[1]], [loc.purple[0], loc.purple[1] - 0.02]]) {
    await page.mouse.click(box.x + box.width * tx, box.y + box.height * ty);
    await page.waitForTimeout(220);
    if (await page.locator('.social-card').isVisible().catch(() => false)) return true;
  }
  return false;
};

const fileReelle = (page) => page.evaluate(() => {
  const caps = document.querySelectorAll('.action-strip .p-queue').length;
  const more = document.querySelector('.action-strip .q-more');
  const n = caps + (more ? parseInt((more.textContent || '0').replace('+', ''), 10) || 0 : 0);
  const chip = document.querySelectorAll('.action-strip .p-social').length;
  return { n, caps, more: more?.textContent ?? null, chip };
});

const measures = (page) => page.evaluate(() => {
  const strip = document.querySelector('.action-strip');
  const pill = document.querySelector('.action-pill');
  const right = document.querySelector('.hud-right');
  const pr = pill.getBoundingClientRect();
  const rr = right.getBoundingClientRect();
  const qr = document.querySelector('.action-strip .q-more');
  const qrect = qr?.getBoundingClientRect();
  return {
    // positif = la pastille DÉBORDE sur l'horloge ; négatif = écart
    chevauchement: Math.round(pr.right - rr.left),
    debordementPx: strip.scrollWidth - strip.clientWidth,
    plusN: qr?.textContent ?? null,
    plusN_coupe: qrect ? Math.round(qrect.right - pr.right) : null,
    jourH: Math.round(document.querySelector('.clock-day')?.getBoundingClientRect().height ?? 0),
    timeH: Math.round(document.querySelector('.clock-time')?.getBoundingClientRect().height ?? 0),
    caps: document.querySelectorAll('.action-strip .p-queue').length,
    chip: document.querySelectorAll('.action-strip .p-social').length,
    pSocialX: document.querySelectorAll('.action-strip .p-social .p-x').length,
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
for (const [w, h, tag] of [[430, 900, '430'], [393, 852, '393'], [360, 640, '360']]) {
  const { ctx, page, errs } = await newPage(w, h);
  await remplirFile(page, 5);
  const m = await measures(page);
  const f = await fileReelle(page);
  L(`V1 ${tag}`, JSON.stringify(m), 'file:', JSON.stringify(f));
  const coupures = [];
  if (m.chevauchement > 0) coupures.push('CHEVAUCHEMENT');
  if (m.debordementPx > 0) coupures.push('DÉBORD');
  if (m.plusN && m.plusN_coupe > 0) coupures.push('+N COUPÉ');
  if (m.jourH > 18 || m.timeH > 18) coupures.push('HORLOGE WRAP');
  L(`V1 ${tag} →`, coupures.length ? `FAIL ${coupures.join(',')}` : 'PASS');
  await page.screenshot({ path: `${OUT}/fix-${tag}.png` });
  await ctx.close();
}

// ══════════ V2 · annulation conversation + régression file ══════════
{
  const { ctx, page, errs } = await newPage(430, 900);
  const log = [];

  // 1. chip d'ouverture (autonomie) présente avec ✕ ?
  let f = await fileReelle(page);
  log.push(['init', JSON.stringify(f)]);
  const x1 = await page.locator('.action-strip .p-social .p-x').count();
  L('V2 · chip initiale avec ✕:', x1 === 1);

  // 2. annuler via ✕
  await page.locator('.action-strip .p-social .p-x').click();
  await page.waitForTimeout(250);
  f = await fileReelle(page);
  log.push(['après ✕ autonomie', JSON.stringify(f)]);

  // 3. relancer une conversation (Discuter)
  await ouvrirCarte(page);
  await pick(page, 'Discuter');
  await page.waitForTimeout(350);
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) await ouvrirCarte(page);
  await pick(page, 'Discuter');
  await page.waitForTimeout(350);
  f = await fileReelle(page);
  log.push(['après pick (discussion lancée ou en file)', JSON.stringify(f)]);
  const x2 = await page.locator('.action-strip .p-social .p-x').count();
  await page.screenshot({ path: `${OUT}/fix-cancel-chip.png` });

  // 4. annuler MA conversation
  const chipAvant = await page.locator('.action-strip .p-social').count();
  if (x2 >= 1) {
    await page.locator('.action-strip .p-social .p-x').click();
    await page.waitForTimeout(250);
  }
  const chipApres = await page.locator('.action-strip .p-social').count();
  log.push([`chip avant/après ✕: ${chipAvant}/${chipApres}`, '']);

  // 5. régression programmation : baseline puis 3 picks → +1,+2,+3
  //    (la carte reste ouverte après un pick — pas de réouverture pixel)
  await ouvrirCarte(page);
  const n0 = (await fileReelle(page)).n;
  const seq = [];
  for (let i = 0; i < 3; i++) {
    if (!(await page.locator('.social-card').isVisible().catch(() => false))) {
      L('V2 · carte fermée inopinément, réouverture…');
      await ouvrirCarte(page);
    }
    await pick(page, 'Discuter');
    await page.waitForTimeout(400);
    seq.push((await fileReelle(page)).n - n0);
  }
  log.push([`file : n0=${n0}, deltas`, JSON.stringify(seq)]);

  for (const [k, v] of log) L('V2 ·', k, v);
  L('V2 →', chipApres === 0 && x2 === 1 && seq.join('') === '123' ? 'PASS' : 'FAIL');
  await ctx.close();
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
