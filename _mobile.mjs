/** Corrections mobiles — captures + audit de troncature :
 *  · mob-carte-sociale.png (390) — carte sociale ouverte (5 onglets)
 *  · mob-360.png — replié à360 px, prénom « Alexandre » + indice
 *    « Hygiène · urgent »
 *  · audit à360 /390 /430 : AUCUN texte tronqué (scrollWidth ≤ clientWidth,
 *    pas d'ellipsis), zone file ≤92 px, portraits34/52. */
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1800);

const AUDIT = () =>
  page.evaluate(() => {
    const bad = [];
    const sels = [
      '.sim-name', '.mood-word', '.sim-hint', '.qz-idle', '.wish-chip-pts',
      '.sc-nom', '.sc-palier', '.sc-action span', '.fs-lib', '.q-more', '.qz-label',
      '.sh-desc', '.sh-label', '.sh-cost', '.sh-title',
    ];
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.scrollWidth > el.clientWidth + 1) {
          bad.push(`${sel} overflow ${el.scrollWidth}>${el.clientWidth} « ${(el.textContent || '').slice(0, 26)} »`);
        }
        if (getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
          bad.push(`${sel} ellipsis`);
        }
      }
    }
    const zr = document.querySelector('.z-file')?.getBoundingClientRect();
    const zf = Math.round(zr?.width ?? -1);
    const zfH = Math.round(zr?.height ?? -1);
    const faces = [...document.querySelectorAll('.fam-face')].map((f) => Math.round(f.getBoundingClientRect().width));
    return {
      bad,
      zf,
      zfH,
      faces,
      nom: document.querySelector('.sim-name')?.textContent ?? '',
      hint: document.querySelector('.sim-hint')?.textContent ?? '',
      tabs: document.querySelectorAll('.sc-tab').length,
    };
  });

const injecter = () =>
  page.evaluate(() => {
    const n = document.querySelector('.sim-name');
    if (n) n.innerHTML = 'Alexandre <span class="name-chev">›</span>';
    const h = document.querySelector('.sim-hint');
    if (h) { h.textContent = 'Hygiène · urgent'; h.dataset.state = 'rouge'; }
  });

// —1 · carte sociale ouverte (locate des tenues, comme _spec8) —
let carte = false;
for (let essai = 0; essai < 5 && !carte; essai++) {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
  const box = await page.locator('#game-canvas').boundingBox();
  for (const cible of ['purple', 'blue']) {
    if (loc[cible] && (loc.counts?.[cible] ?? 0) >= 200) {
      await page.mouse.click(box.x + box.width * loc[cible][0], box.y + box.height * Math.max(0, loc[cible][1] - 0.012));
      await page.waitForTimeout(450);
      if (await page.locator('.social-card').isVisible().catch(() => false)) { carte = true; break; }
    }
  }
}
if (!carte) { console.log('MOBILE FAIL : carte sociale introuvable'); process.exit(1); }
// Onglets :5 (Amical… Farces) + cadenas visibles sur les verrouillés.
const tabsInfo = await page.evaluate(() => ({
  n: document.querySelectorAll('.sc-tab').length,
  locks: document.querySelectorAll('.sc-tab.lock').length,
  pointer: getComputedStyle(document.querySelector('.social-card'), '::after').content !== 'none',
}));
L('carte', JSON.stringify(tabsInfo));
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/mob-carte-sociale.png`, timeout: 20000 });
await page.locator('.sc-close').click().catch(() => {});
await page.waitForTimeout(400);

// —2 · audit390 (nom long injecté) —
await injecter();
await page.waitForTimeout(350);
const a390 = await AUDIT();
L('audit390', JSON.stringify(a390));

// —3 ·360 px : audit + capture —
await page.setViewportSize({ width: 360, height: 844 });
await page.waitForTimeout(600);
await injecter();
await page.waitForTimeout(350);
const a360 = await AUDIT();
L('audit360', JSON.stringify(a360));
await page.screenshot({ path: `${OUT}/mob-360.png`, timeout: 20000 });

// —4 ·430 px : audit —
await page.setViewportSize({ width: 430, height: 844 });
await page.waitForTimeout(600);
await injecter();
await page.waitForTimeout(350);
const a430 = await AUDIT();
L('audit430', JSON.stringify(a430));

// —5 · boutique ouverte : les descriptions ne doivent PAS être tronquées —
await page.locator('.wishes-total').tap();
await page.waitForTimeout(450);
await page.locator('.asp-gift').tap();
await page.waitForTimeout(450);
if (!(await page.locator('.shop-card').isVisible().catch(() => false))) {
  console.log('MOBILE FAIL : boutique introuvable');
  process.exit(1);
}
const b430 = await AUDIT();
L('boutique430', JSON.stringify(b430));
await page.setViewportSize({ width: 360, height: 844 });
await page.waitForTimeout(500);
const b360 = await AUDIT();
L('boutique360', JSON.stringify(b360));
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
const b390 = await AUDIT();
L('boutique390', JSON.stringify(b390));
await page.locator('.sh-close').tap().catch(() => {});

// — verdict —
const echecs = [];
for (const [nom, a] of [
  ['390', a390], ['360', a360], ['430', a430],
  ['boutique430', b430], ['boutique360', b360], ['boutique390', b390],
]) {
  if (a.bad.length) echecs.push(`${nom}: ${a.bad.join(' | ')}`);
  if (a.zf > 92) echecs.push(`${nom}: zone file ${a.zf} >92`);
  if (a.zfH < 40) echecs.push(`${nom}: filet de zone trop court (${a.zfH}px — arc « ( »)`);
  if (!(a.faces.includes(52) && a.faces.includes(34))) echecs.push(`${nom}: portraits ${JSON.stringify(a.faces)} (34/52 attendu)`);
  if (!a.nom.includes('Alexandre')) echecs.push(`${nom}: nom « ${a.nom} »`);
  if (a.hint !== 'Hygiène · urgent') echecs.push(`${nom}: indice « ${a.hint} »`);
}
if (tabsInfo.n !== 5) echecs.push(`onglets ${tabsInfo.n} ≠5`);
if (tabsInfo.locks < 1) echecs.push('aucun onglet cadenas');
if (!tabsInfo.pointer) echecs.push('pointeur carte→Sim absent');
if (errs.length) echecs.push(`pageerrors ${errs.length}: ${errs[0]}`);
if (echecs.length) { console.log('MOBILE FAIL :', echecs.join(' ;; ')); process.exit(1); }
console.log('MOBILE PASS (5 onglets, zone ≤92 + filet droit, portraits34/52, zéro troncature — bloc, carte ET boutique — à360/390/430)');
await browser.close();
