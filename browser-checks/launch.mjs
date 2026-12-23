import puppeteer from 'puppeteer-core';
/** Starts headless Chrome. Set CHROME_PATH to your Chrome/Chromium (macOS/Windows/Linux); on Linux x64 it falls back to a bundled build. */
export async function launch() {
  const gl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']; // software WebGL so the 3D scene renders anywhere
  if (process.env.CHROME_PATH) return puppeteer.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', ...gl], headless: 'shell' });
  const { default: chromium } = await import('@sparticuz/chromium');
  return puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, ...gl], headless: 'shell' });
}
