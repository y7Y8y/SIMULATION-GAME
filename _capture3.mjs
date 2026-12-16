import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const URL = 'http://localhost:4174/';
const OUT = '/home/user/SIMULATION-GAME';
const files = [];

const pngCheck = (file) => {
  if (!fs.existsSync(file)) return { ok: false, why: 'absent' };
  const d = fs.readFileSync(file);
  const sig = d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47;
  const w = d.readUInt32BE(16);
  const h = d.readUInt32BE(20);
  return { ok: sig && d.length > 1500 && w > 40 && h > 20, why: `sig=${sig} ${d.length}o ${w}x${h}` };
};

process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({
  executablePath: exe,
  args: chromium.args.filter((a) => a !== '--single-process'),
  headless: true,
  timeout: 60000,
});
const context = await browser.newContext({
  viewport: { width: 430, height: 900 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
await context.addInitScript(() => {
  try {
    localStorage.clear();
  } catch {}
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const pill = () => page.locator('.action-pill');
const shot = async (name, locator) => {
  const file = `${OUT}/${name}.png`;
  if (locator) await locator.screenshot({ path: file });
  else await page.screenshot({ path: file });
  const info = pngCheck(file);
  console.log(info.ok ? 'PASS' : 'FAIL', name, '—', info.why);
  files.push({ name, ...info });
};
const cardVisible = () => page.locator('.social-card').isVisible().catch(() => false);

await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1600);

// ── localisation pixels : Tom (violet) = carte ; Alex (bleu) = recentrage
await page.screenshot({ path: `${OUT}/_loc.png` });
const loc = JSON.parse(execFileSync('python3', [`${OUT}/_locate.py`, `${OUT}/_loc.png`]).toString());
console.log('localisation:', JSON.stringify(loc));

let card = false;
let hit = null;
if (loc.purple) {
  const [fx, fy] = loc.purple;
  const box = await page.locator('#game-canvas').boundingBox();
  // petit scan autour du centroïde (le corps exact varie d'une frame à l'autre)
  const tries = [
    [fx, fy], [fx, fy - 0.02], [fx, fy + 0.02], [fx - 0.02, fy], [fx + 0.02, fy],
    [fx, fy - 0.04], [fx + 0.015, fy - 0.03], [fx - 0.015, fy - 0.03],
  ];
  for (const [tx, ty] of tries) {
    await page.mouse.click(box.x + box.width * tx, box.y + box.height * ty);
    await page.waitForTimeout(200);
    if (await cardVisible()) {
      card = true;
      hit = [tx, ty];
      break;
    }
  }
}
console.log('carte sociale:', card ? `ouverte @ ${hit[0].toFixed(3)},${hit[1].toFixed(3)}` : 'INTROUVABLE');

if (card) {
  await shot('cap-14-card-open'); // carte ancrée visible sur le Sim

  // Un pick = un bouton d'action visible (onglets : amical/drôle/romantique/
  // méchant). On cherche d'abord « Plaisanter », sinon « Discuter ».
  const tryPick = async () => {
    for (const label of ['Plaisanter', 'Discuter', 'Complimenter']) {
      const btn = page.locator('.social-card button.sc-action:not(.locked)', { hasText: label });
      if ((await btn.count()) > 0) {
        await btn.first().click();
        console.log('pick sur', label);
        return true;
      }
    }
    return false;
  };
  const scanTabs = async () => {
    for (let t = 0; t < 4; t++) {
      await page.locator('.sc-tab').nth(t).click();
      await page.waitForTimeout(150);
      if (await tryPick()) return true;
    }
    return false;
  };

  // 1er pick → conversation ou (si déjà en conversation) premier en file
  await scanTabs();
  await page.waitForTimeout(600);
  let strip = await page.locator('.action-strip').innerHTML().catch(() => '');
  console.log('pick1 — p-social:', strip.includes('p-social'), '| p-queue:', strip.includes('p-queue'), '| q-more:', strip.includes('q-more'));
  await shot('cap-9-social1-pill', pill());

  // 2e pick → UNE pastille de file en plus, SANS +N accolé
  if (await cardVisible()) {
    await scanTabs();
    await page.waitForTimeout(400);
    strip = await page.locator('.action-strip').innerHTML().catch(() => '');
    console.log('pick2 — p-social:', strip.includes('p-social'), '| p-queue:', strip.includes('p-queue'), '| q-more:', strip.includes('q-more'), '| +N collé:', /\+\d/.test(strip));
    await shot('cap-10-social2-pill', pill());
  }

  // déplié avec cette file courte
  await pill().click({ position: { x: 3, y: 18 } }).catch(() => {});
  await page.waitForTimeout(400);
  const exp = await page.locator('.action-pill.expanded').count();
  console.log('déplié:', exp === 1 ? 'oui' : 'NON');
  await shot('cap-11-expanded-pill', pill());
  await pill().click({ position: { x: 3, y: 18 } }).catch(() => {});
  await page.waitForTimeout(300);

  // scène : bulles avec glyphe + conversation
  await shot('cap-12-social-scene');
}

await browser.close();
console.log('── RÉCAP v3 ──');
let allOk = true;
for (const f of files) {
  console.log(f.ok ? 'OK ' : 'KO ', f.name, f.why);
  if (!f.ok) allOk = false;
}
console.log('pageerrors:', errors.length ? errors.slice(0, 3) : 'aucune');
const carteOk = card || files.some((f) => f.name === 'cap-12-social-scene');
console.log(allOk && carteOk ? 'PRODUCTION v3 OK' : 'PRODUCTION v3 PARTIELLE');
process.exit(allOk && carteOk ? 0 : 1);
