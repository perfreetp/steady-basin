import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
await page.evaluate(() => { const ed = window.__editor; ed.setView('top'); });
await page.waitForTimeout(800);
await page.screenshot({ path: '.smoke/top.png' });
// 近距离看 f2
await page.evaluate(() => {
  const ed = window.__editor;
  ed.camera.target.set(33, 0, -32);
  ed.camera.beta = 1.1; ed.camera.radius = 40;
});
await page.waitForTimeout(800);
await page.screenshot({ path: '.smoke/f2close.png' });
await browser.close();
