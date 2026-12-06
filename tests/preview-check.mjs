import { chromium } from 'playwright'

const BASE = 'http://127.0.0.1:5199'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

await page.goto(`${BASE}/#/m`, { waitUntil: 'networkidle' })
await page.waitForSelector('.media-card')

// MSW worker 与种子数据在生产构建中可用
const apiOk = await page.evaluate(async () => (await (await fetch('/api/records')).json()).code === 0)
const seedCount = await page.evaluate(async () => (await (await fetch('/api/records')).json()).data.length)

// 桌面端也能渲染
await page.goto(`${BASE}/#/d`, { waitUntil: 'networkidle' })
await page.waitForSelector('.data-table')
const dashboardRows = await page.locator('tr.clickable').count()

console.log(JSON.stringify({ apiOk, seedCount, dashboardRows, errors }, null, 2))
if (!apiOk || seedCount < 2 || dashboardRows < 2 || errors.length) {
  console.log('PROD BUILD CHECK FAILED')
  process.exit(1)
}
console.log('PROD BUILD CHECK PASSED')
await browser.close()
