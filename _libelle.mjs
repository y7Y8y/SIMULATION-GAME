// Sonde <45s : feuille objet → libellé « … — en route » déplié → mesure rognage
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const OUT = '/home/user/SIMULATION-GAME';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(7000);
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
const box = await page.locator('#game-canvas').boundingBox();
// déplier la pastille d'abord
await page.evaluate(() => document.querySelector('.action-pill')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await page.waitForTimeout(300);
// ouvrir la feuille d'un objet (candidats: poubelle, banc, arbre)
let sheet = false;
for (const [nx, ny] of [[0.47, 0.36], [0.21, 0.69], [0.6, 0.55], [0.3, 0.5]]) {
  await page.mouse.click(box.x + box.width * nx, box.y + box.height * ny);
  await page.waitForTimeout(450);
  if (await page.locator('.object-sheet').isVisible().catch(() => false)) { sheet = true; break; }
}
console.log('feuille objet:', sheet);
if (sheet) {
  const labelAvant = await page.locator('.object-sheet .object-name').innerText().catch(() => '?');
  console.log('objet:', labelAvant);
  await page.locator('.object-action').first().click().catch(() => {});
  // mesurer dès que le libellé « en route » apparaît
  let m = null;
  for (let i = 0; i < 14; i++) {
    await page.waitForTimeout(300);
    m = await page.evaluate(() => {
      const lab = [...document.querySelectorAll('.p-current .p-label')].find((el) => (el.textContent || '').includes('en route'));
      if (!lab) return null;
      const r = lab.getBoundingClientRect();
      const clock = document.querySelector('.clock-card')?.getBoundingClientRect();
      const pill = document.querySelector('.action-pill')?.getBoundingClientRect();
      return {
        texte: lab.textContent,
        rogne: lab.scrollWidth > lab.clientWidth + 1,
        sw: lab.scrollWidth, cw: lab.clientWidth,
        lignes: Math.round(r.height / 18),
        pill: pill ? [Math.round(pill.x), Math.round(pill.y), Math.round(pill.width)] : null,
        toucheHorloge: !!(clock && pill && pill.right > clock.left && pill.bottom > clock.top && pill.top < clock.bottom),
      };
    });
    if (m) break;
  }
  console.log('MESURE:', JSON.stringify(m));
  // même élément réel, texte long exact de la capture joueur
  if (m) {
    const m2 = await page.evaluate(() => {
      const lab = [...document.querySelectorAll('.p-current .p-label')].find((el) => (el.textContent || '').includes('en route'));
      if (!lab) return null;
      lab.textContent = 'Télévision — en route';
      const r = lab.getBoundingClientRect();
      const clock = document.querySelector('.clock-card')?.getBoundingClientRect();
      const pill = document.querySelector('.action-pill')?.getBoundingClientRect();
      return {
        texte: lab.textContent,
        visibleIntegralement: lab.scrollHeight <= lab.clientHeight + 1,
        sw: lab.scrollWidth, cw: lab.clientWidth,
        hauteurPx: Math.round(r.height),
        pillDroite: pill ? Math.round(pill.right) : null,
        toucheHorloge: !!(clock && pill && pill.right > clock.left && pill.bottom > clock.top && pill.top < clock.bottom),
      };
    });
    console.log('MESURE LONG:', JSON.stringify(m2));
    await page.screenshot({ path: `${OUT}/libelle-long.png`, clip: { x: 0, y: 0, width: 360, height: 220 }, timeout: 20000 });
  }
  await page.screenshot({ path: `${OUT}/libelle-en-route.png`, clip: { x: 0, y: 0, width: 360, height: 200 }, timeout: 20000 });
  console.log('capture: libelle-en-route.png');
}
await browser.close();
