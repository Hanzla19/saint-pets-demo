import { launch } from './launch.mjs';
import fs0 from 'fs'; fs0.mkdirSync('screenshots', { recursive: true }); import fs from 'fs';
const browser = await launch();
const URL = 'http://127.0.0.1:5100';
const problems = [];
async function open(name, w, h, mobile = false) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`[${name}] console.${m.type()}: ${m.text().slice(0, 220)}`); });
  page.on('pageerror', (e) => problems.push(`[${name}] pageerror: ${e.message.slice(0, 220)}`));
  page.on('requestfailed', (r) => { if (!/photos\/|brand\//.test(r.url())) problems.push(`[${name}] requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !/\/photos\/|\/brand\//.test(r.url())) problems.push(`[${name}] HTTP ${r.status()} ${r.url()}`); });
  return page;
}
for (const [name, w, h, mobile] of [['desktop', 1440, 900, false], ['mobile', 390, 844, true]]) {
  const page = await open(name, w, h, mobile);
  await page.goto(URL + '/', { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 10000 }).catch(() => problems.push(`[${name}] splash never removed`));
  await new Promise((r) => setTimeout(r, 3500)); // let the 3D scene and counters settle
  await page.screenshot({ path: `screenshots/${name}-hero.png` });
  const info = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, canvases: document.querySelectorAll('canvas').length,
    canvasSize: [...document.querySelectorAll('canvas')].map((c) => `${c.width}x${c.height}`), h1: document.querySelector('h1')?.textContent,
    fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family).filter((v, i, a) => a.indexOf(v) === i),
    pageHeight: document.documentElement.scrollHeight,
  }));
  console.log(name, JSON.stringify(info));
  // walk down the page taking a viewport screenshot per section
  const ids = ['members', 'how-it-works', 'plans', 'benefits', 'contact', 'all-animals', 'faq'];
  for (const id of ids) {
    await page.evaluate((i) => document.getElementById(i)?.scrollIntoView({ block: 'start' }), id);
    await new Promise((r) => setTimeout(r, 1800));
    await page.screenshot({ path: `screenshots/${name}-${id}.png` });
  }
  await page.close();
}
fs.writeFileSync('screenshots/problems-home.txt', problems.join('\n'));
console.log('PROBLEMS:', problems.length); console.log([...new Set(problems)].slice(0, 25).join('\n'));
await browser.close();
