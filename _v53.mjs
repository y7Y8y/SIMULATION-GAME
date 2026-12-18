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
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));

await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);

const fileReelle = () => page.evaluate(() => {
  const caps = document.querySelectorAll('.action-strip .p-queue').length;
  const more = document.querySelector('.action-strip .q-more');
  const n = caps + (more ? parseInt((more.textContent || '0').replace('+', ''), 10) || 0 : 0);
  return { n, caps, more: more?.textContent ?? null };
});

const ouvrirCarte = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  let loc;
  try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return false; }
  if (!loc.purple) return false;
  const box = await page.locator('#game-canvas').boundingBox();
  for (const [tx, ty] of [[loc.purple[0], loc.purple[1]], [loc.purple[0], loc.purple[1] - 0.02]]) {
    await page.mouse.click(box.x + box.width * tx, box.y + box.height * ty);
    await page.waitForTimeout(230);
    if (await page.locator('.social-card').isVisible().catch(() => false)) return true;
  }
  return false;
};

const pick = async (label) => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: label });
  if ((await b.count()) > 0) { await b.first().click({ timeout: 3000 }); return true; }
  return false;
};

// ══════════ Q · file de 10 → +N → supprimer 5 ══════════
let carte = await ouvrirCarte();
L('Q · carte:', carte);
for (let i = 0; i < 10; i++) {
  if (!(await page.locator('.social-card').isVisible().catch(() => false))) await ouvrirCarte(page);
  let ok = false;
  for (const l of ['Discuter', 'Complimenter', 'Plaisanter']) if (await pick(l)) { ok = true; break; }
  if (!ok) L(`Q · pick ${i + 1} RATÉ`);
  await page.waitForTimeout(320);
}
const avant = await fileReelle();
L('Q · après 10 picks:', JSON.stringify(avant));

// tap sur « +N » → dépliage
const qmore = page.locator('.q-more');
const qvisible = await qmore.isVisible().catch(() => false);
L('Q · +N visible:', qvisible);
if (qvisible) await qmore.click();
await page.waitForTimeout(350);
const expanded = await page.locator('.action-pill.expanded').count();
const countTxt = (await page.locator('.queue-count').textContent().catch(() => '?')).trim();
const items = await page.locator('.queue-list .p-item').count();
L('Q · déplié:', expanded, '| count:', countTxt, '| items:', items);
await page.screenshot({ path: `${OUT}/queue10-expanded.png` });

// supprimer 5 (compte lu juste avant : une promotion peut retirer une
// entrée sans clic — piège connu, on mesure la différence)
const countAvantSuppr = parseInt((await page.locator('.queue-count').textContent().catch(() => '0')) || '0', 10);
for (let i = 0; i < 5; i++) {
  const x = page.locator('.queue-list .p-x');
  if ((await x.count()) === 0) break;
  await x.first().click();
  await page.waitForTimeout(280);
}
const countApres = (await page.locator('.queue-count').textContent().catch(() => '?')).trim();
const itemsApres = await page.locator('.queue-list .p-item').count();
await page.screenshot({ path: `${OUT}/queue10-after5.png` });
// replier puis compter via la pastille repliée
await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
await page.waitForTimeout(300);
const final = await fileReelle();
L('Q · après suppression de 5:', countApres, '| items:', itemsApres, '| replié:', JSON.stringify(final));
const supprimés = countAvantSuppr - parseInt(countApres, 10);
// Tolérance promotion : l'action en COURS peut se terminer pendant les
// clics et retirer une entrée sans clic (queue.shift) — pas un bug, le
// mécanisme ✕ est mesuré au clic exact par _qdel (−1 par clic).
const qPass =
  avant.n >= 9 && expanded === 1 &&
  items === parseInt(countTxt, 10) &&
  supprimés >= 5 && supprimés <= 6 &&
  itemsApres === parseInt(countApres, 10) &&
  final.n === parseInt(countApres, 10);
L('Q →', qPass ? 'PASS' : 'FAIL');

// fermer la carte si encore ouverte
if (await page.locator('.social-card').isVisible().catch(() => false)) {
  await page.locator('.sc-close').click().catch(() => {});
  await page.waitForTimeout(200);
}

// ══════════ C1 · carte ancrée à gauche (marche du focus vers la droite) ══════════
const box = await page.locator('#game-canvas').boundingBox();
await page.mouse.click(box.x + box.width * 0.9, box.y + box.height * 0.62);
await page.waitForTimeout(2600);
await page.mouse.click(box.x + box.width * 0.95, box.y + box.height * 0.68);
await page.waitForTimeout(2800);

// clic sur le SIM NON-focus (l'autre couleur de tenue)
let ouverte = false;
await page.screenshot({ path: `${OUT}/_loc.png` });
let loc;
try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { loc = {}; }
const ordre = loc.blue && loc.purple ? [['purple', loc.purple], ['blue', loc.blue]] : [];
for (const [nom, p] of ordre) {
  L('C1 · tentative clic', nom, p.map((v) => v.toFixed(2)).join(','));
  await page.mouse.click(box.x + box.width * p[0], box.y + box.height * p[1]);
  await page.waitForTimeout(320);
  if (await page.locator('.social-card').isVisible().catch(() => false)) { ouverte = true; L('C1 · carte ouverte via', nom); break; }
}
if (ouverte) {
  const r = await page.evaluate(() => {
    const c = document.querySelector('.social-card').getBoundingClientRect();
    return { left: Math.round(c.left), right: Math.round(c.right), w: Math.round(c.width), innerW: innerWidth };
  });
  L('C1 · carte (ancre gauche):', JSON.stringify(r));
  await page.screenshot({ path: `${OUT}/card-left-${process.argv[2] || 'run'}.png` });
} else {
  L('C1 · carte non ouverte (partenaire hors portée) — branche droit testée en priorité');
}

// ══════════ C2 · re-clamp au redimensionnement ══════════
if (ouverte) {
  await page.setViewportSize({ width: 340, height: 852 });
  await page.waitForTimeout(450);
  // le rendu social re-clamp à l'éventuelle resize (ou pas…) — on mesure
  const r2 = await page.evaluate(() => {
    const c = document.querySelector('.social-card').getBoundingClientRect();
    return { left: Math.round(c.left), right: Math.round(c.right), innerW: innerWidth };
  });
  const contenu = r2.left >= 8 && r2.right <= r2.innerW - 8;
  L('C2 · après resize 340:', JSON.stringify(r2), contenu ? '→ DEDANS' : '→ EN DEHORS');
  await page.screenshot({ path: `${OUT}/card-resize-${process.argv[2] || 'run'}.png` });
}

// ══════════ C3 · branche gauche du clamp (ancre forcée près du bord) ══════════
if (ouverte) {
  await page.setViewportSize({ width: 430, height: 900 });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const c = document.querySelector('.social-card');
    c.style.left = '30px'; // centre à 30 → bord réel ≈ −64 (coupé, comme IMG_6191)
    window.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(250);
  const r3 = await page.evaluate(() => {
    const c = document.querySelector('.social-card').getBoundingClientRect();
    return { left: Math.round(c.left), right: Math.round(c.right), innerW: innerWidth };
  });
  const contenu3 = r3.left >= 8 && r3.right <= r3.innerW - 8;
  L('C3 · ancre forcée à gauche:', JSON.stringify(r3), contenu3 ? '→ DEDANS' : '→ EN DEHORS');
  await page.screenshot({ path: `${OUT}/card-left-${process.argv[2] || 'run'}.png` });
}

L('pageerrors:', errs.length ? errs.slice(0, 5) : 'aucune');
await browser.close();
