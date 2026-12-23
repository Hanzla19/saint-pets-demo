import { launch } from './launch.mjs';
import fs0 from 'fs'; fs0.mkdirSync('screenshots', { recursive: true });
import fs from 'fs';
const browser = await launch();
const msgs = [];
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); });
page.on('console', (m) => msgs.push(`${m.type()}: ${m.text().slice(0, 240)}`)); page.on('pageerror', (e) => msgs.push('PAGEERROR: ' + e.message.slice(0, 240)));
const probe = await (async () => { const p2 = await browser.newPage(); await p2.goto('about:blank'); const r = await p2.evaluate(() => ({ cores: navigator.hardwareConcurrency, mem: navigator.deviceMemory, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches })); await p2.close(); return r; })();
console.log('sandbox defaults (without override):', JSON.stringify(probe));
await page.goto('http://127.0.0.1:5100/', { waitUntil: 'networkidle0', timeout: 60000 });
await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 10000 });
await new Promise((r) => setTimeout(r, 4000));
const info = await page.evaluate(async () => {
  const c = document.querySelector('canvas');
  let frames = 0; const t0 = performance.now(); await new Promise((res) => { const f = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return { canvas: c ? `${c.width}x${c.height}` : null, fpsSoftwareGL: Math.round(frames / 2), role: document.querySelector('[role=img][aria-label*="3D"]')?.getAttribute('aria-label')?.slice(0, 60) };
});
console.log('3D:', JSON.stringify(info));
await page.screenshot({ path: 'screenshots/3d-hero-center.png' });
// head tracking: move the pointer to opposite corners and compare the canvas region
await page.mouse.move(1300, 100); await new Promise((r) => setTimeout(r, 1500)); await page.screenshot({ path: 'screenshots/3d-hero-topright.png' });
await page.mouse.move(150, 800); await new Promise((r) => setTimeout(r, 1500)); await page.screenshot({ path: 'screenshots/3d-hero-bottomleft.png' });
console.log('CONSOLE (unique):'); console.log([...new Set(msgs)].filter((m) => !/404/.test(m)).slice(0, 15).join('\n') || '(nothing besides expected 404s)');
await browser.close();
