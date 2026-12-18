import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';
const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const TAG = process.argv[2] || 'avant';
const L = (...a) => console.log('·', ...a);
const t0 = Date.now();
const T = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);
const box = await page.locator('#game-canvas').boundingBox();
const tap = (nx, ny) => page.touchscreen.tap(box.x + box.width * nx, box.y + box.height * ny);
const localiser = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  try { return JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return {}; }
};
let cote = 0;
async function ecart() {
  const loc = await localiser();
  if (loc.purple && loc.blue) {
    const dx = loc.purple[0] - loc.blue[0];
    if (Math.abs(dx) > 0.06) cote = Math.sign(dx);
    return { loc, gap: Math.hypot(dx, loc.purple[1] - loc.blue[1]) };
  }
  return { loc, gap: null };
}
const enConversation = () => page.locator('.action-strip .p-social').count().then((c) => c > 0);
const enMarche = () => page.locator('.action-strip .p-current').count().then((c) => c > 0);
async function marche(points) {
  for (const [nx, ny] of points) { await tap(nx, ny); await page.waitForTimeout(380); }
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(250);
    if (await enMarche()) {
      for (let j = 0; j < 110; j++) {
        await page.waitForTimeout(300);
        if (!(await enMarche())) { await page.waitForTimeout(400); return true; }
      }
      return false;
    }
  }
  return false;
}
const ouvrirCarte = async () => {
  for (let i = 0; i < 4; i++) {
    const loc = await localiser();
    if (!loc.purple) { await page.waitForTimeout(400); continue; }
    await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
    await page.waitForTimeout(350);
    if (await page.locator('.social-card').isVisible().catch(() => false)) return true;
  }
  return false;
};

// A · conversation de départ
if (await ouvrirCarte()) {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) await b.first().click();
  await page.waitForTimeout(450);
}
if (await page.locator('.social-card').isVisible().catch(() => false)) await page.locator('.sc-close').click().catch(() => {});
await ecart();
const tConv = Date.now();
L(T(), 'A · conversation:', await enConversation(), '| cote:', cote);

// B · éloignement (chaîne 2 taps vers le coin haut-droite, ~4-5 m) — vérifié par écart
const pLoin = cote >= 0 ? [[0.9, 0.45], [0.93, 0.32]] : [[0.1, 0.45], [0.07, 0.32]];
const okB = await marche(pLoin);
const mB = await ecart();
const convB = await enConversation();
const dtConv = ((Date.now() - tConv) / 1000).toFixed(1);
const valideB = mB.gap === null || mB.gap >= 0.34;
L(T(), 'B · arrivée:', okB, '| écart:', mB.gap === null ? 'HORS CHAMP' : mB.gap.toFixed(3), '| valide:', valideB);
L(T(), `B · conversation encore active:`, convB, `(depuis A: ${dtConv}s — timer ≈ 20-25s)`);
await page.screenshot({ path: `${OUT}/loin-${TAG}-depart.png` });
if (await enConversation()) {
  await page.locator('.action-strip .p-social .p-x').click().catch(() => {});
  await page.waitForTimeout(400);
}

// C · reposition écart 0,26-0,45 — bande d'herbe sûre y∈[0.66,0.74]
let mC = await ecart();
for (let i = 0; i < 7; i++) {
  if (mC.loc.purple && mC.loc.blue && mC.gap >= 0.26 && mC.gap <= 0.45) break;
  let pt;
  if (!mC.loc.purple || !mC.loc.blue) pt = cote >= 0 ? [0.6, 0.7] : [0.3, 0.72];
  else {
    const b = mC.loc.blue[0], p = mC.loc.purple[0];
    const dx = Math.sign(b - p) || 1;
    if (mC.gap < 0.26) pt = [Math.min(0.72, Math.max(0.12, b + dx * 0.17)), 0.7];
    else pt = [Math.min(0.72, Math.max(0.12, b - dx * 0.17)), 0.7];
  }
  await marche([pt]);
  mC = await ecart();
  L(T(), `C ·${i} · écart:`, mC.gap === null ? 'HORS CHAMP' : mC.gap.toFixed(3));
}
const cibleC = !!(mC.loc.purple && mC.loc.blue && mC.gap >= 0.26 && mC.gap <= 0.45);
L(T(), 'C · cible:', cibleC, '| active:', await enConversation());

// D · pick « Discuter » à distance
const carte = await ouvrirCarte();
let pickOk = false;
if (carte) {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) { await b.first().click(); pickOk = true; }
  await page.waitForTimeout(600);
}
const convImm = await enConversation();
const marchePick = await enMarche();
L(T(), `D · carte:${carte} pick:${pickOk} · conv IMMÉDIATE:`, convImm, '| marche vers le Sim:', marchePick);
await page.screenshot({ path: `${OUT}/loin-${TAG}-approche.png` });
if (marchePick) {
  for (let i = 0; i < 110; i++) { await page.waitForTimeout(300); if (!(await enMarche())) break; }
  await page.waitForTimeout(700);
  L(T(), 'D · après arrivée · conv:', await enConversation());
  await page.screenshot({ path: `${OUT}/loin-${TAG}-arrivee.png` });
}
L('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
