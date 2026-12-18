import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const URL = 'http://localhost:4174/';
process.env.LD_LIBRARY_PATH = '/tmp/al2023/lib' + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
const exe = await chromium.executablePath();
const browser = await pw.launch({ executablePath: exe, args: chromium.args.filter((a) => a !== '--single-process'), headless: true, timeout: 60000 });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(7000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const r = {};
const nb = async (sel) => page.locator(sel).count();

await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1200);

// Seed d'une sauvegarde À PARTIR DU JEU (lot complet — un objet vide
// casserait la scène) : pagehide → saveNow, puis satisfaction =3000.
await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
await page.waitForTimeout(800);
await page.evaluate(async () => {
  const db = await new Promise((res, rej) => {
    const rq = indexedDB.open('simulation-game', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('saves');
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  const rec = await new Promise((res, rej) => {
    const tx = db.transaction('saves', 'readonly');
    const rq = tx.objectStore('saves').get('autosave');
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  const save = JSON.parse(rec.data);
  save.sims[0].satisfaction = 3000;
  await new Promise((res, rej) => {
    const tx = db.transaction('saves', 'readwrite');
    tx.objectStore('saves').put({ id: 'autosave', data: JSON.stringify(save), at: Date.now() }, 'autosave');
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
});
await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);
// Traqueur : stack à chaque création d'un détail de souhait
await page.evaluate(() => {
  window.__adds = [];
  const snap = (n) => (new Error('x').stack || '').split('\n').slice(1, 7).join(' | ');
  const origAppend = Element.prototype.append;
  Element.prototype.append = function (...args) {
    for (const a of args) {
      if (a && a.classList && a.classList.contains('wish-detail')) window.__adds.push(snap());
    }
    return origAppend.apply(this, args);
  };
  const origAC = Element.prototype.appendChild;
  Element.prototype.appendChild = function (n) {
    if (n && n.classList && n.classList.contains('wish-detail')) window.__adds.push(snap());
    return origAC.call(this, n);
  };
});

// Rangée : total3000 +3 souhaits (régénérés au chargement)
r.E3_total_seed = (await page.locator('.wishes-total').innerText()).replace(/\D/g, '') === '3000';
r.E3_wish3 = await page.locator('.wish-chip').count() === 3;

// ★ tap → panneau Aspirations minimal (points + bouton cadeau)
await page.locator('.wishes-total').tap();
await page.waitForTimeout(400);
r.E3_asp = await nb('.aspiration-card') === 1;
r.E3_asp_titre = (await page.locator('.asp-title').innerText()).trim() === 'Aspirations';
r.E3_asp_pts = (await page.locator('.asp-pts').innerText()).includes('3000');
r.E3_asp_gift = (await page.locator('.asp-gift').count()) === 1;
r.E3_detail0 = (await nb('.wish-detail')) === 0;
console.log('DEBUG avant capture:', JSON.stringify({ detail: await nb('.wish-detail'), asp: await nb('.aspiration-card'), backdrop: await nb('.aspiration-backdrop') }));
await page.screenshot({ path: 'etape3-aspirations.png', timeout: 25000 });
console.log('DEBUG après capture:', JSON.stringify(await page.evaluate(() => ({ adds: window.__adds, d: document.querySelectorAll('.wish-detail').length, a: document.querySelectorAll('.aspiration-card').length }))));

// Cadeau → boutique : DEUX catégories,5 potions +3 traits
await page.locator('.asp-gift').tap();
await page.waitForTimeout(400);
r.E3_shop = await nb('.shop-card') === 1;
r.E3_asp_ferme = (await nb('.aspiration-card')) === 0;
const cats = await page.locator('.sh-cat').allInnerTexts();
// (CSS uppercase : innerText rend POTIONS|TRAITS → comparaison insensible)
r.E3_cats = cats.map((c) => c.trim().toLowerCase()).join('|') === 'potions|traits';
r.E3_potions = await page.locator('.shop-card .sh-list').first().locator('.sh-row').count();
r.E3_traits = await page.locator('.shop-card .sh-list').nth(1).locator('.sh-row').count();
r.E3_anciens = (await page.locator('.sh-label').allInnerTexts())
  .some((t) => t.includes('Plante') || t.includes('Réverbère') || t.includes('Banc') || t.includes('zen') || t.includes('Étoile'));
await page.screenshot({ path: 'etape3-boutique.png', timeout: 25000 });

// Achat potion de joie (200) : total3000 →2800, toast d'achat
await page.locator('.shop-card .sh-row').first().tap();
await page.waitForTimeout(500);
r.E3_pts_2800 = (await page.locator('.sh-pts').innerText()).replace(/\D/g, '') === '2800';
r.E3_toast = (await page.locator('.toast').count()) >= 1;

// Achat trait « Sans urgence » (2000) :2800 →800 + « Acquis »
const rowUrg = page.locator('.sh-row', { hasText: 'Sans urgence' });
await rowUrg.tap();
await page.waitForTimeout(500);
r.E3_pts_800 = (await page.locator('.sh-pts').innerText()).replace(/\D/g, '') === '800';
r.E3_acquis = (await rowUrg.locator('.sh-cost').innerText()).includes('Acquis');

// Trop cher (Immaculé3000 >800) : aria-disabled, le tap ne change rien
const rowImm = page.locator('.sh-row', { hasText: 'Immaculé' });
r.E3_disabled = (await rowImm.getAttribute('aria-disabled')) === 'true';
await rowImm.tap({ force: true }).catch(() => {});
await page.waitForTimeout(400);
r.E3_imm_noop = (await page.locator('.sh-pts').innerText()).replace(/\D/g, '') === '800';

// Fermeture → la rangée affiche le nouveau total
await page.locator('.sh-close').tap();
await page.waitForTimeout(400);
r.E3_strip_800 = (await page.locator('.wishes-total').innerText()).replace(/\D/g, '') === '800';

r.pageerrors = errs;
console.log(JSON.stringify(r, null, 1));
const ok = r.E3_total_seed && r.E3_wish3 && r.E3_asp && r.E3_asp_titre && r.E3_asp_pts &&
  r.E3_asp_gift && r.E3_detail0 && r.E3_shop && r.E3_asp_ferme && r.E3_cats && r.E3_potions === 5 &&
  r.E3_traits === 3 && !r.E3_anciens && r.E3_pts_2800 && r.E3_toast && r.E3_pts_800 &&
  r.E3_acquis && r.E3_disabled && r.E3_imm_noop && r.E3_strip_800 && errs.length === 0;
console.log(ok ? 'SHOP2 PASS' : 'SHOP2 FAIL');
await browser.close();
process.exit(ok ? 0 : 1);
