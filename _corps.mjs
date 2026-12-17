import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto('http://localhost:4174/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await page.locator('.p-auto').tap();
await page.waitForTimeout(400);
console.log('popup1:', await page.locator('.action-pop').count(), await page.locator('.ap-titre').innerText().catch(() => '?'));
const r = await page.evaluate(() => {
  const pop = document.querySelector('.action-pop');
  const t = document.querySelector('.action-pop .ap-titre');
  if (!pop || !t) return 'pas de popup';
  const cs = getComputedStyle(pop);
  const rect = t.getBoundingClientRect();
  const el = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
  return {
    display: cs.display, position: cs.position, z: cs.zIndex, pe: cs.pointerEvents,
    popRect: [pop.getBoundingClientRect().x, pop.getBoundingClientRect().y, pop.getBoundingClientRect().width, pop.getBoundingClientRect().height].map(Math.round),
    titreRect: [rect.x, rect.y, rect.width, rect.height].map(Math.round),
    hit: el ? `${el.tagName}.${el.className || el.id}` : null,
    host: pop.parentElement ? `${pop.parentElement.tagName}#${pop.parentElement.id}.${pop.parentElement.className}` : null,
  };
});
console.log('hit-test titre:', JSON.stringify(r));
// tap tactile réel
try {
  await page.locator('.action-pop .ap-titre').tap({ timeout: 5000 });
} catch (e) { console.log('TAP FAIL', e.message.split('\n')[0]); }
await page.waitForTimeout(600);
console.log('après TAP tactile (attendu 0):', await page.locator('.action-pop').count());
// sinon : clic souris
if ((await page.locator('.action-pop').count()) > 0) {
  await page.locator('.action-pop .ap-titre').click({ timeout: 5000 }).catch((e) => console.log('CLICK FAIL', e.message.split('\n')[0]));
  await page.waitForTimeout(400);
  console.log('après CLICK souris:', await page.locator('.action-pop').count());
}
await browser.close();
