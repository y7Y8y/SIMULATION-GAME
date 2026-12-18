/** Probe disposition R2 · bloc du bas —390×844,4 captures :
 *  disp-1-replie | disp-2-besoins | disp-3-file | disp-4-souhaits.
 *  Vérifie : marges12/12, besoins =8 anneaux seuls + filet12/12,
 *  chip ★ en zone portrait, mode souhaits (lignes15 px + total),
 *  pastilles centrées en zone file, badge décalé, zéro pageerror. */
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';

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

const etat = () => page.evaluate(() => {
  const card = document.querySelector('.sim-card')?.getBoundingClientRect();
  const face = document.querySelector('.sim-face')?.getBoundingClientRect();
  const badge = document.querySelector('.sim-count')?.getBoundingClientRect();
  const zone = document.querySelector('.z-file')?.getBoundingClientRect();
  const pill = document.querySelector('.qz-cur .qz-pill')?.getBoundingClientRect()
    ?? document.querySelector('.qz-idle')?.getBoundingClientRect();
  const rows = [...document.querySelectorAll('.wish-row')];
  const label = rows[0] ? getComputedStyle(rows[0]).fontSize : '';
  return {
    mode: document.querySelector('.sim-card')?.className ?? '',
    margeG: card ? Math.round(card.left) : -1,
    margeD: card ? Math.round(window.innerWidth - card.right) : -1,
    anneaux: document.querySelectorAll('.need-row').length,
    stripAncien: document.querySelectorAll('.wish-chip, .wishes').length,
    chipPts: document.querySelector('.pts-chip b')?.textContent ?? null,
    chipVisible: !!document.querySelector('.pts-chip') && getComputedStyle(document.querySelector('.pts-chip')).display !== 'none',
    badgeHors: face && badge ? Math.round(badge.top - face.top) : null,
    badgeDroite: face && badge ? Math.round(badge.right - face.right) : null,
    filet: getComputedStyle(document.querySelector('.needs-wrap') ?? document.body).borderBottomWidth,
    centrage: zone && pill ? Math.round((pill.left + pill.right) / 2 - (zone.left + zone.right) / 2) : null,
    idle: document.querySelector('.qz-idle')?.textContent ?? null,
    wishRows: rows.length,
    wishTaille: label,
    total: document.querySelector('.wishes-head b')?.textContent ?? null,
    profil: document.querySelectorAll('.profil-card').length,
  };
});
const shot = async (nom) => {
  await page.screenshot({ path: `${OUT}/${nom}.png`, timeout: 20000 });
  L(nom, JSON.stringify(await etat()));
};

// 1 · replié (défaut)
await shot('disp-1-replie');

// 2 · mode besoins (zone portrait)
await page.locator('.z-portrait').tap();
await page.waitForTimeout(650);
const s2 = await etat();
await shot('disp-2-besoins');

// 3 · mode file (zone file)
await page.locator('.z-file').tap();
await page.waitForTimeout(650);
const s3 = await etat();
await shot('disp-3-file');

// 4 · mode souhaits (chip ★) — depuis le repli pour prouver la bascule
await page.locator('.sim-grab').tap();
await page.waitForTimeout(500);
await page.locator('.pts-chip').tap();
await page.waitForTimeout(650);
const s4 = await etat();
await shot('disp-4-souhaits');

// Mêmes règles : poignée depuis souhaits → bascule besoins, puis → fermer
await page.locator('.sim-grab').tap();
await page.waitForTimeout(500);
const s5 = await etat();
await page.locator('.sim-grab').tap();
await page.waitForTimeout(500);
const s6 = await etat();

const ok =
  s2.margeG === 12 && s2.margeD === 12 &&
  s2.badgeHors !== null && s2.badgeHors <= -8 && s2.badgeDroite >= 8 &&
  s2.mode.includes('mode-besoins') && s2.mode.includes('expanded') &&
  s2.anneaux === 8 && s2.stripAncien === 0 &&
  s2.filet === '1px' &&
  s3.mode.includes('mode-file') && s3.centrage !== null && Math.abs(s3.centrage) <= 10 &&
  s4.mode.includes('mode-souhaits') && s4.wishRows >= 3 && s4.wishRows <= 4 &&
  s4.wishTaille === '15px' && s4.total !== null &&
  s4.chipPts !== null &&
  s5.mode.includes('mode-besoins') &&
  !s6.mode.includes('expanded') &&
  errs.length === 0;
console.log(ok ? 'DISP PASS' : 'DISP FAIL', JSON.stringify({ s2, s3, s4, s5, s6, errs }));
await browser.close();
process.exit(ok ? 0 : 1);
