import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { execFileSync } from 'node:child_process';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);
const t0 = Date.now(); const T = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);
const box = await page.locator('#game-canvas').boundingBox();
const tap = (nx, ny) => page.touchscreen.tap(box.x + box.width * nx, box.y + box.height * ny);
const localiser = async () => {
  await page.screenshot({ path: `${OUT}/_loc.png` });
  try { return JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { return {}; }
};
const enConversation = () => page.locator('.action-strip .p-social').count().then((c) => c > 0);
const enMarche = () => page.locator('.action-strip .p-current').count().then((c) => c > 0);
async function marche(nx, ny) {
  await tap(nx, ny);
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
// A · conversation au spawn (1,6 → instantané)
const loc0 = await localiser();
await page.mouse.click(box.x + box.width * loc0.purple[0], box.y + box.height * loc0.purple[1]);
await page.waitForTimeout(350);
const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
if ((await b.count()) > 0) await b.first().click();
await page.waitForTimeout(400);
await page.locator('.sc-close').click().catch(() => {});
const tConv = Date.now();
L(T(), 'A · conversation:', await enConversation());
// B · s'éloigner par pas d'herbe (bande y=0.7) jusqu'à écart ≥ 0,36
let conv = true;
for (let i = 0; i < 5 && conv; i++) {
  const loc = await localiser();
  if (!loc.purple || !loc.blue) break;
  const dx = loc.blue[0] - loc.purple[0];
  const gap = Math.hypot(dx, loc.blue[1] - loc.purple[1]);
  L(T(), `B ·${i} · écart:`, gap.toFixed(3), '| conv:', await enConversation());
  if (gap >= 0.36) break;
  const sens = Math.sign(dx) || 1;
  const b0 = loc.blue[0];
  const cands = [
    [Math.min(0.72, Math.max(0.12, b0 + sens * 0.18)), 0.7],
    [Math.min(0.74, Math.max(0.1, b0 + sens * 0.24)), 0.73],
    [Math.min(0.7, Math.max(0.14, b0 - sens * 0.05)), 0.66],
  ];
  let ok = false;
  for (const [cx, cy] of cands) {
    ok = await marche(cx, cy);
    if (ok) break;
    await tap(0.5, 0.78); // referme une éventuelle fiche ouverte
    await page.waitForTimeout(300);
  }
  L(T(), `B ·${i} · marche:`, ok);
  conv = await enConversation();
}
const convFinale = await enConversation();
const dt = ((Date.now() - tConv) / 1000).toFixed(1);
L(T(), 'B · FIN · conversation:', convFinale, `(depuis A: ${dt}s — timer ≈ 20-25s)`);
await page.screenshot({ path: `${OUT}/loin-apres-break.png` });
L('pageerrors:', errs.length ? errs.slice(0, 3) : 'aucune');
await browser.close();
