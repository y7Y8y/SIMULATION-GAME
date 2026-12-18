import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';

const pngCheck = (file) => {
  const d = fs.readFileSync(file);
  return {
    ok: d[0] === 0x89 && d.length > 1500 && d.readUInt32BE(16) > 40,
    why: `${d.length}o ${d.readUInt32BE(16)}x${d.readUInt32BE(20)}`,
    md5: execFileSync('md5sum', [file]).toString().slice(0, 12),
  };
};

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const context = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await context.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await context.newPage();

await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
const box = await page.locator('#game-canvas').boundingBox();
let card = false;
for (const [tx, ty] of [[loc.purple[0], loc.purple[1]], [loc.purple[0], loc.purple[1] - 0.02], [loc.purple[0], loc.purple[1] + 0.02]]) {
  await page.mouse.click(box.x + box.width * tx, box.y + box.height * ty);
  await page.waitForTimeout(200);
  if (await page.locator('.social-card').isVisible().catch(() => false)) { card = true; break; }
}
console.log('carte:', card);

const pick = async () => {
  const b = page.locator('.social-card button.sc-action:not(.locked)', { hasText: 'Discuter' });
  if ((await b.count()) > 0) { await b.first().click({ timeout: 3000 }).catch(() => {}); return true; }
  return false;
};

let done = false;
let count = '?';
for (let essai = 1; essai <= 5 && !done; essai++) {
  await pick(); await page.waitForTimeout(120);
  await pick(); await page.waitForTimeout(120);
  // déplier EN IMMÉDIAT (état transitoire piégé avant promotion)
  await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
  await page.waitForTimeout(200);
  count = (await page.locator('.queue-count').textContent().catch(() => '')) || '';
  console.log(`essai ${essai}: « ${count.trim()} »`);
  const n = parseInt(count, 10);
  if (!(n >= 2)) {
    // replier pour retenter
    await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
    await page.waitForTimeout(150);
    continue;
  }
  // laisser le toast s'effacer (2,4 s) PUIES revérifier le compteur —
  // le chat en cours (>10 s réelles) garde les entrées en file.
  await page.waitForTimeout(2700);
  const count2 = (await page.locator('.queue-count').textContent().catch(() => '')) || '';
  console.log(`  après toast: « ${count2.trim()} »`);
  if (!(parseInt(count2, 10) >= 2)) {
    await page.locator('.action-pill').click({ position: { x: 3, y: 18 } }).catch(() => {});
    await page.waitForTimeout(150);
    continue;
  }
  const file = `${OUT}/cap-10-expanded-2plus.png`;
  await page.locator('.action-pill').screenshot({ path: file });
  const info = pngCheck(file);
  const md9 = pngCheck(`${OUT}/cap-9-social1-pill.png`).md5;
  console.log('cap-10:', info.ok ? 'PASS' : 'FAIL', info.why, '| md5 ≠ cap-9:', info.md5 !== md9);
  done = info.ok && info.md5 !== md9;
}
await browser.close();
console.log(done ? `CAP-10 OK — « ${count.trim()} »` : 'CAP-10 ÉCHEC — état stable ≥2 non piégé');
process.exit(done ? 0 : 1);
