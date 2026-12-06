// 冒烟测试：加载页面，收集控制台错误，截图，并驱动关键交互
import { chromium } from 'playwright-core';

const EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = 'http://localhost:5199/';

const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(4000);

const stats = await page.evaluate(() => document.querySelector('stats-panel')?.shadowRoot?.textContent?.replace(/\s+/g, ' ').slice(0, 400));
console.log('STATS:', stats);
console.log('ERRORS:', JSON.stringify(errors, null, 2));
await page.screenshot({ path: '.smoke/shot2.png' });
await browser.close();
