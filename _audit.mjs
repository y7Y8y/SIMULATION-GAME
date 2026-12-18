import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);
const findings = [];
const F = (p, id, titre, detail) => {
  findings.push({ p, id, titre, detail });
  console.log(`[${p}] ${id} — ${titre} :: ${detail}`);
};

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const pageErrors = [];

async function newGame(vp) {
  const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await context.addInitScript(() => { try { localStorage.clear(); } catch {} });
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(`[${vp.width}x${vp.height}] ${e.message}`));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);
  return { context, page };
}

const mesures = (page) => page.evaluate(() => {
  const pill = document.querySelector('.action-pill');
  const strip = document.querySelector('.action-strip');
  const right = document.querySelector('.hud-right');
  const day = document.querySelector('.clock-day');
  const time = document.querySelector('.clock-time');
  const more = document.querySelector('.action-strip .q-more');
  const p = pill?.getBoundingClientRect();
  const r = right?.getBoundingClientRect();
  const m = more?.getBoundingClientRect();
  return {
    chevauchement: p && r ? Math.round(p.right - r.left) : 0,
    debordementPx: strip ? strip.scrollWidth - strip.clientWidth : 0,
    plusN_present: !!more,
    plusN_visible: m ? m.right <= innerWidth && m.left >= 0 : false,
    plusN_coupe: m && p ? m.right > p.right + 1 : false,
    jourH: day ? day.scrollHeight : 0,
    timeH: time ? time.scrollHeight : 0,
    socialX: document.querySelectorAll('.p-social .p-x').length,
    socialPresent: document.querySelectorAll('.p-social').length,
    queueCaps: document.querySelectorAll('.p-queue').length,
    stripSW: strip?.scrollWidth ?? 0,
    stripCW: strip?.clientWidth ?? 0,
  };
});

const ouvrirCarte = async (page) => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  for (const [tx, ty] of [[loc.purple[0], loc.purple[1]], [loc.purple[0], loc.purple[1] - 0.02], [loc.purple[0], loc.purple[1] + 0.02], [loc.purple[0] - 0.02, loc.purple[1]]]) {
    await page.mouse.click(box.x + box.width * tx, box.y + box.height * ty);
    await page.waitForTimeout(200);
    if (await page.locator('.social-card').isVisible().catch(() => false)) return true;
  }
  return false;
};

const pick = async (page, label) => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: label });
  if ((await b.count()) > 0) { await b.first().click({ timeout: 3000 }).catch(() => {}); return true; }
  return false;
};

// ═══ 1 · REPRO : beaucoup d'actions (430) ═══
{
  const { context, page } = await newGame({ width: 430, height: 900 });
  const box = await page.locator('#game-canvas').boundingBox();
  for (let i = 0; i < 6; i++) {
    await page.mouse.click(box.x + box.width * (0.3 + i * 0.07), box.y + box.height * 0.72);
    await page.waitForTimeout(70);
  }
  await page.waitForTimeout(400);
  const m = await mesures(page);
  L('A · repro 430:', JSON.stringify(m));
  await page.screenshot({ path: `${OUT}/audit-1-bcp-actions-430.png` });
  if (m.debordementPx > 0) F('P1', 'A1', 'Barre rogne le contenu (replié)', `strip dépasse de ${m.debordementPx}px (overflow:hidden coupe capsules ET +N)`);
  if (m.queueCaps >= 2 && (m.plusN_coupe || !m.plusN_visible)) F('P1', 'A2', 'Compteur +N coupé/invisible avec file longue', `présent=${m.plusN_present} visible=${m.plusN_visible} coupé=${m.plusN_coupe}`);
  if (m.chevauchement > 0) F('P1', 'A3', 'Pastille chevauche la colonne horloge', `${m.chevauchement}px`);
  if (m.jourH > 18 || m.timeH > 18) F('P2', 'A4', 'Horloge passée à la ligne (écrasée par la pastille)', `jourH=${m.jourH} timeH=${m.timeH} (>18 = wrap)`);
  if (m.socialPresent > 0 && m.socialX === 0) F('P1', 'A5', 'Conversation en cours non annulable', 'chip .p-social sans .p-x ; commande cancelSocial inexistante (grep src = aucun)');
  await context.close();
}

// ═══ 2 · PROGRAMMATION MULTIPLIEE (compteurs après chaque pick) ═══
{
  const { context, page } = await newGame({ width: 430, height: 900 });
  const carte = await ouvrirCarte(page);
  L('B · carte ouverte:', carte);
  if (carte) {
    const compte = async (étiquette) => {
      // fermer la carte (le backdrop couvrirait la pastille) puis déplier
      await page.locator('.sc-close').click().catch(() => {});
      await page.waitForTimeout(200);
      await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
      await page.waitForTimeout(250);
      const n = parseInt((await page.locator('.queue-count').textContent().catch(() => '0')) || '0', 10);
      await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
      await page.waitForTimeout(150);
      L(`B · ${étiquette} → N en file =`, n);
      return n;
    };
    const pickSure = async (label) => {
      if (!(await page.locator('.social-card').isVisible().catch(() => false))) {
        await ouvrirCarte(page);
      }
      await pick(page, label);
    };
    const n0 = await compte('état initial');
    await pickSure('Discuter'); await page.waitForTimeout(300);
    const n1 = await compte('après pick1');
    await pickSure('Discuter'); await page.waitForTimeout(300);
    const n2 = await compte('après pick2');
    await pickSure('Discuter'); await page.waitForTimeout(300);
    const n3 = await compte('après pick3');
    await page.screenshot({ path: `${OUT}/audit-2-programmation.png` });
    if (!(n1 >= n0 + 1)) F('P0', 'B1', 'Pick1 n\'ajoute rien en file', `${n0} → ${n1}`);
    if (!(n2 >= n1 + 1)) F('P0', 'B2', 'Pick2 n\'ajoute rien en file (« pas possible de programmer plusieurs »)', `${n1} → ${n2}`);
    if (!(n3 >= n2 + 1)) F('P0', 'B3', 'Pick3 n\'ajoute rien en file', `${n2} → ${n3}`);
    if (n1 >= n0 + 1 && n2 >= n1 + 1 && n3 >= n2 + 1) L('B · programmation multiple FONCTIONNELLE (compteurs 1→2→3)');
  } else {
    F('P1', 'B0', 'Carte sociale introuvable pendant audit', 'localisation tenue échouée');
  }
  await context.close();
}

// ═══ 3 · PETITS/PAYSAGE : chevauchements + scans hors écran ═══
for (const vp of [{ width: 360, height: 640 }, { width: 844, height: 390 }]) {
  const { context, page } = await newGame(vp);
  const box = await page.locator('#game-canvas').boundingBox();
  for (let i = 0; i < 5; i++) {
    await page.mouse.click(box.x + box.width * (0.3 + i * 0.08), box.y + box.height * 0.75);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(300);
  const m = await mesures(page);
  L(`C · ${vp.width}x${vp.height}:`, JSON.stringify(m));
  await page.screenshot({ path: `${OUT}/audit-3-${vp.width}x${vp.height}.png` });
  if (m.chevauchement > 0) F('P1', `C1-${vp.width}`, 'Chevauchement pastille/horloge', `${vp.width}px → ${m.chevauchement}px`);
  if (m.jourH > 18) F('P2', `C2-${vp.width}`, 'Horloge wrap', `jourH=${m.jourH}`);
  if (m.debordementPx > 0) F('P1', `C3-${vp.width}`, 'Débordement barre', `${m.debordementPx}px`);
  // scan éléments HUD hors écran
  const hors = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('#hud *')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1 || b.top < -1) {
        bad.push(`${el.className || el.tagName}@${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
    }
    return bad.slice(0, 8);
  });
  if (hors.length) F('P2', `C4-${vp.width}`, 'Éléments HUD hors écran', hors.join(' | '));
  await context.close();
}

// ═══ 4 · STRESS : clics rapides, ouvertures/fermetures, panneaux ═══
{
  const { context, page } = await newGame({ width: 430, height: 900 });
  const box = await page.locator('#game-canvas').boundingBox();
  // clics rapides au sol ×12
  for (let i = 0; i < 12; i++) {
    await page.mouse.click(box.x + box.width * (0.25 + (i % 6) * 0.09), box.y + box.height * (0.62 + (i % 3) * 0.05));
    await page.waitForTimeout(40);
  }
  // ouvrir/fermer la carte ×6
  let ouvertures = 0;
  for (let i = 0; i < 6; i++) {
    if (await ouvrirCarte(page)) { ouvertures++; await page.locator('.sc-close').click().catch(async () => { await page.mouse.click(8, 300); }); await page.waitForTimeout(150); }
  }
  const leftovers = await page.evaluate(() => ({
    cards: document.querySelectorAll('.social-card').length,
    backdrops: document.querySelectorAll('.social-backdrop').length,
  }));
  L('D · ouvertures carte:', ouvertures, '| leftovers après fermeture:', JSON.stringify(leftovers));
  if (leftovers.cards || leftovers.backdrops) F('P1', 'D1', 'Fuites DOM après fermeture carte', JSON.stringify(leftovers));
  // déplier/replier ×4 + autonomie ×3 + switch sim ×2
  for (let i = 0; i < 4; i++) {
    await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
    await page.waitForTimeout(120);
  }
  const auto0 = await page.locator('.auto-row').textContent().catch(() => '');
  await page.locator('.auto-row').click({ force: true }).catch(() => {});
  await page.waitForTimeout(150);
  const auto1 = await page.locator('.auto-row').textContent().catch(() => '');
  L('D · autonomie cycle:', JSON.stringify(auto0), '→', JSON.stringify(auto1));
  if (auto0 === auto1) F('P2', 'D2', 'Cyclage autonomie sans effet visible', `« ${auto0} »`);
  const nom0 = await page.locator('.sim-name').textContent().catch(() => '');
  await page.locator('.sim-face-btn').click().catch(() => {});
  await page.waitForTimeout(200);
  const nom1 = await page.locator('.sim-name').textContent().catch(() => '');
  L('D · switch Sim:', nom0, '→', nom1);
  if (nom0 === nom1) F('P2', 'D3', 'Bascule de Sim sans effet', `${nom0}`);
  await page.screenshot({ path: `${OUT}/audit-4-stress.png` });
  await context.close();
}

// ═══ SYNTHÈSE ═══
console.log('\n════ AUDIT — SYNTHÈSE ════');
if (!findings.length) console.log('aucun défaut détecté (inhabituel)');
for (const f of findings.sort((a, b) => a.p.localeCompare(b.p))) console.log(`${f.p} | ${f.id} | ${f.titre} | ${f.detail}`);
console.log('pageerrors:', pageErrors.length ? pageErrors.slice(0, 5) : 'aucune');
await browser.close();
