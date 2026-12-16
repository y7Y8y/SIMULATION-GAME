import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const L = (...a) => console.log('·', ...a);

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const context = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await context.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await context.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));

try {
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);
  const box = await page.locator('#game-canvas').boundingBox();

  // 12 clics rapides au sol
  for (let i = 0; i < 12; i++) {
    await page.mouse.click(box.x + box.width * (0.25 + (i % 6) * 0.09), box.y + box.height * (0.62 + (i % 3) * 0.05));
    await page.waitForTimeout(40);
  }
  const s1 = await page.evaluate(() => ({
    caps: document.querySelectorAll('.action-strip .p-queue').length,
    more: document.querySelector('.action-strip .q-more')?.textContent ?? null,
    current: document.querySelectorAll('.action-strip .p-current').length,
  }));
  L('après 12 clics:', JSON.stringify(s1));

  // ouvrir/fermer carte ×6 (localisation pixel à l'ouverture seulement)
  const { execFileSync } = await import('node:child_process');
  let ouvertures = 0;
  for (let i = 0; i < 6; i++) {
    await page.screenshot({ path: `${OUT}/_loc.png` });
    let loc;
    try { loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString()); } catch { break; }
    if (!loc.purple) break;
    await page.mouse.click(box.x + box.width * loc.purple[0], box.y + box.height * loc.purple[1]);
    await page.waitForTimeout(220);
    if (await page.locator('.social-card').isVisible().catch(() => false)) {
      ouvertures++;
      await page.locator('.sc-close').click().catch(async () => { await page.mouse.click(6, 250); });
      await page.waitForTimeout(120);
    }
  }
  const leftovers = await page.evaluate(() => ({
    cards: document.querySelectorAll('.social-card').length,
    backdrops: document.querySelectorAll('.social-backdrop').length,
  }));
  L('ouvertures carte:', ouvertures, '| leftovers:', JSON.stringify(leftovers));

  // déplier/replier ×5
  for (let i = 0; i < 5; i++) {
    await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
    await page.waitForTimeout(110);
  }
  const expandedFinal = await page.locator('.action-pill.expanded').count();
  L('état déplié final (impair = déplié):', expandedFinal);

  // autonomie cycle ×3
  const autos = [];
  for (let i = 0; i < 3; i++) {
    await page.locator('.auto-row').click({ force: true }).catch((e) => L('auto click fail', e.message.slice(0, 60)));
    await page.waitForTimeout(140);
    autos.push((await page.locator('.auto-row').textContent().catch(() => '?')).trim());
  }
  L('autonomie:', autos.join(' → '));

  // switch Sim ×2
  const noms = [];
  for (let i = 0; i < 3; i++) {
    noms.push((await page.locator('.sim-name').textContent().catch(() => '?')).trim());
    await page.locator('.sim-face-btn').click().catch(() => {});
    await page.waitForTimeout(180);
  }
  L('switch Sim:', noms.join(' → '));

  // vitesse : tap horloge ×2
  const vitesses = [];
  for (let i = 0; i < 3; i++) {
    vitesses.push((await page.locator('.speed-pill').textContent().catch(() => '?')).trim());
    await page.locator('.clock-card').click().catch(() => {});
    await page.waitForTimeout(140);
  }
  L('vitesse:', vitesses.join(' → '));

  await page.screenshot({ path: `${OUT}/audit-4-stress.png` });
  L('pageerrors:', errs.length ? errs.slice(0, 5) : 'aucune');
} catch (e) {
  console.log('STRESS ÉCHEC:', e.message.slice(0, 200));
  process.exitCode = 1;
}
await browser.close();
