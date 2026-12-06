/**
 * 端到端冒烟测试（Playwright）
 * 运行前先启动 dev server：npm run dev，然后 npm run smoke
 *
 * 覆盖：
 *  1. 介质卡片与液氨「喷淋稀释」显隐
 *  2. 草稿保留
 *  3. 易燃液体防护等级校验（非正压式禁止提交）
 *  4. 离线提交进入待同步队列、界面待传条数
 *  5. 恢复在线自动补传、clientId 幂等去重（不生成两条）
 *  6. 调度二级确认回填结论 → 处置员端显示已确认
 *  7. 调度已改结论的记录补传 → 服务器版本覆盖本地 + 重新确认提示
 */
import { chromium } from 'playwright'

const BASE = 'http://127.0.0.1:5188'
let passed = 0
function check(name, cond) {
  if (!cond) throw new Error(`断言失败: ${name}`)
  console.log(`  ✓ ${name}`)
  passed++
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
page.on('pageerror', (e) => console.log('[pageerror]', e.message))

// 首次打开前清理本地存储与模拟服务端持久数据，保证可重复执行
// （仅执行一次，避免后续 reload 把测试构造的离线队列清掉）
await page.goto(BASE)
await page.evaluate(() => {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('hazmat.'))
    .forEach((k) => localStorage.removeItem(k))
})

async function sign() {
  const canvas = page.locator('.signature-wrap canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 12, box.y + box.height - 40)
  await page.mouse.down()
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(box.x + 12 + i * 14, box.y + box.height - 40 - Math.sin(i / 2) * 22)
  }
  await page.mouse.up()
  await page.waitForTimeout(150)
}

async function fillCheckItems(protectionValue) {
  const items = page.locator('.check-item')
  const n = await items.count()
  for (let i = 0; i < n; i++) {
    const item = items.nth(i)
    if (await item.locator('select').count()) {
      if (protectionValue) await item.locator('select').selectOption(protectionValue)
    } else {
      await item.getByRole('button', { name: '已做' }).click()
    }
  }
}

async function gotoHome() {
  await page.goto(`${BASE}/#/m`)
  await page.waitForSelector('.media-card')
}

// ---------- 1. 首页与介质配置 ----------
console.log('1. 介质卡片与字段显隐')
await gotoHome()
check('首页展示 3 种事故介质', (await page.locator('.media-card').count()) === 3)

await page.locator('.media-card:has-text("液氨")').click()
await page.waitForSelector('.check-item')
check(
  '液氨自动出现「喷淋稀释」项',
  (await page.locator('.check-item').allInnerTexts()).join('|').includes('喷淋稀释'),
)

// ---------- 2. 草稿保留 ----------
console.log('2. 草稿保留')
await page.getByPlaceholder('请输入现场处置人姓名').fill('草稿测试员')
await page.locator('.check-item').first().getByRole('button', { name: '已做' }).click()
await page.locator('.app-header .back-btn').click()
await page.waitForSelector('.media-card')
await page.locator('.media-card:has-text("液氨")').click()
await page.waitForSelector('.restore-tip')
check(
  '重新进入后恢复草稿与已填姓名',
  (await page.getByPlaceholder('请输入现场处置人姓名').inputValue()) === '草稿测试员',
)
check('草稿恢复提示出现', (await page.locator('.restore-tip').innerText()).includes('已恢复'))
// 清除草稿，避免影响后续
page.once('dialog', (d) => d.accept())
await page.getByRole('button', { name: '清除重填' }).click()
await page.locator('.app-header .back-btn').click()
await page.waitForSelector('.media-card')

// ---------- 3. 易燃液体正压式校验 ----------
console.log('3. 易燃液体防护等级校验')
await page.locator('.media-card:has-text("易燃液体")').click()
await page.waitForSelector('.check-item')
check(
  '易燃液体不显示喷淋稀释',
  !(await page.locator('.check-item').allInnerTexts()).join('|').includes('喷淋稀释'),
)
await fillCheckItems('level_b') // 故意选非正压式
await page.getByPlaceholder('请输入现场处置人姓名').fill('测试员甲')
await sign()
await page.getByRole('button', { name: '签名提交' }).click()
check(
  '非正压式防护被拦截并提示',
  (await page.locator('.check-item .field-hint').allInnerTexts())
    .join('|')
    .includes('易燃液体事故必须选用'),
)
// 改为正压式后可提交
await page.locator('.check-item select').selectOption('positive_pressure')
await page.getByRole('button', { name: '签名提交' }).click()
await page.waitForURL(/\/m\/records\//)
check('在线提交成功并跳转详情', (await page.locator('.badge-pending').count()) >= 1)
await gotoHome()

// ---------- 4. 离线提交入待同步队列 ----------
console.log('4. 离线队列')
await page.locator('.switch').click()
await page.waitForSelector('.queue-banner')
check('头部显示离线状态', (await page.locator('.app-header .header-right').innerText()) === '离线')

await page.locator('.media-card:has-text("液氯")').click()
await page.waitForSelector('.check-item')
await fillCheckItems('positive_pressure')
await page.getByPlaceholder('请输入现场处置人姓名').fill('测试员乙')
await sign()
check(
  '离线时按钮显示离线提交',
  (await page.getByRole('button').filter({ hasText: '离线提交' }).count()) >= 1,
)
await page.getByRole('button').filter({ hasText: '离线提交' }).click()
await page.waitForURL(/\/m\/records\//)
check('详情显示待同步徽标', (await page.locator('.badge-queue').innerText()).includes('待同步'))

const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('hazmat.queue.v1')))
check('localStorage 队列中有 1 条待传', queued.length === 1)
const queuedClientId = queued[0].clientId

await gotoHome()
check(
  '悬浮条明确显示 1 条待传',
  (await page.locator('.queue-banner').innerText()).includes('1 条记录待传'),
)

// ---------- 5. 恢复在线自动补传 + 幂等去重 ----------
console.log('5. 自动补传与幂等')
await page.locator('.switch').click()
await page.waitForSelector('.queue-banner', { state: 'detached', timeout: 10000 })

const serverRecords1 = await page.evaluate(async () => {
  const r = await fetch('/api/records')
  return (await r.json()).data
})
const matches1 = serverRecords1.filter((r) => r.clientId === queuedClientId)
check('补传后服务器仅 1 条同 clientId 记录（无重复）', matches1.length === 1)
check('补传记录为待确认状态', matches1[0].status === 'pending')

// 用同一 clientId 再补传一次，验证服务端幂等
const dupResp = await page.evaluate(async (clientId) => {
  const r = await fetch('/api/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId,
      mediaType: 'liquid_chlorine',
      responderName: '测试员乙',
      items: {},
      createdAt: new Date().toISOString(),
      submittedAt: new Date().toISOString(),
    }),
  })
  return r.json()
}, queuedClientId)
check('重复补传返回 duplicated 标记', dupResp.duplicated === true)
const serverRecords2 = await page.evaluate(async () => (await (await fetch('/api/records')).json()).data)
check('重复补传后服务器仍只有 1 条', serverRecords2.filter((r) => r.clientId === queuedClientId).length === 1)

// ---------- 6. 调度二级确认 → 处置员可见 ----------
console.log('6. 二级确认闭环')
await page.getByRole('button', { name: '值班调度（桌面端）' }).click()
await page.waitForURL('**/#/d')
await page.waitForSelector('.data-table')
const rowJia = page.locator('tr.clickable', { hasText: '测试员甲' })
check('调度台能看到处置员甲的记录', (await rowJia.count()) === 1)
await rowJia.getByRole('button', { name: '二级确认' }).click()
await page.waitForSelector('.modal-mask')
await page.getByPlaceholder('请输入调度姓名').fill('王调度')
await page.locator('textarea').fill('处置流程规范，防护等级满足要求，予以确认通过。')
await page.getByRole('button', { name: '提交确认' }).click()
await page.waitForSelector('.modal-mask', { state: 'detached' })
check(
  '表格状态更新为已确认',
  (await rowJia.locator('.badge-confirmed').innerText()).includes('已确认'),
)

// 回到处置员端查看
await page.locator('.desktop-topbar .role-switch button', { hasText: '现场处置员' }).click()
await page.waitForURL('**/#/m')
await page.goto(`${BASE}/#/m/records`)
await page.waitForSelector('.record-card')
await page.locator('.record-card', { hasText: '测试员甲' }).click()
await page.waitForSelector('.confirm-card')
check('处置员端显示已确认', (await page.locator('.badge-confirmed').first().innerText()).includes('已确认'))
check(
  '处置员端能看到调度回填结论',
  (await page.locator('.confirm-card').innerText()).includes('处置流程规范'),
)

// ---------- 7. 服务器版本覆盖冲突 ----------
console.log('7. 服务器版本覆盖与重新确认')
// 此时记录乙已补传至服务器（pending）。模拟「补传后设备又离线、本地副本仍在队列，
// 而调度在另一端先完成确认并改结论」的真实冲突场景：
// ① 先在服务器侧完成二级确认（记录必须已存在于服务器，否则会 404）
const confirmResp = await page.evaluate(async (clientId) => {
  const r = await fetch(`/api/records/${clientId}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      confirmResult: 'fail',
      conclusionText: '警戒标志设置不足，需补充二次警戒并重新确认。',
      dispatcherName: '王调度',
    }),
  })
  return r.json()
}, queuedClientId)
check('服务器侧调度确认成功', confirmResp.code === 0 && confirmResp.data.status === 'confirmed')

// ② 把本地副本重置为待同步（模拟补传未完成的现场设备）
await page.evaluate((clientId) => {
  localStorage.setItem('hazmat.simOffline.v1', '1')
  const records = JSON.parse(localStorage.getItem('hazmat.records.v1'))
  const target = records.find((r) => r.clientId === clientId)
  target.syncState = 'queued'
  target.status = 'pending'
  localStorage.setItem('hazmat.records.v1', JSON.stringify(records))
  localStorage.setItem(
    'hazmat.queue.v1',
    JSON.stringify([
      {
        clientId,
        payload: {
          clientId,
          mediaType: target.mediaType,
          location: target.location,
          responderName: target.responderName,
          items: target.items,
          signature: target.signature,
          createdAt: target.createdAt,
          submittedAt: target.submittedAt,
        },
        queuedAt: new Date().toISOString(),
      },
    ]),
  )
}, queuedClientId)
await page.reload()
await page.waitForSelector('.queue-banner')
check('重载后恢复为离线且仍有 1 条待传', (await page.locator('.queue-banner').innerText()).includes('1 条'))

// ③ 恢复在线 → 自动补传，发现服务器已确认 → 服务器版本覆盖本地
await page.locator('.switch').click()
await page.waitForSelector('.queue-banner', { state: 'detached', timeout: 10000 })
await page.goto(`${BASE}/#/m/records`)
await page.waitForSelector('.record-card')
const cardYi = page.locator('.record-card', { hasText: '测试员乙' })
check(
  '列表提示服务器已更新、待重新确认',
  (await cardYi.innerText()).includes('服务器版本已覆盖本地'),
)
await cardYi.click()
await page.waitForSelector('.override-card')
check(
  '详情展示覆盖提示与调度的整改结论',
  (await page.locator('.override-card').innerText()).includes('重新确认') &&
    (await page.locator('.confirm-card').innerText()).includes('二次警戒'),
)
await page.getByRole('button', { name: '我已知晓，重新确认' }).click()
await page.waitForURL(/\/m\/records$/)
await page.waitForSelector('.record-card')
check(
  '重新确认后覆盖提示消除、状态为已确认',
  !(await page.locator('.record-card', { hasText: '测试员乙' }).innerText()).includes('待重新确认'),
)
const queueAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('hazmat.queue.v1') || '[]'))
check('队列最终清空', queueAfter.length === 0)
const finalRecords = await page.evaluate(async () => (await (await fetch('/api/records')).json()).data)
check('服务器始终只有 1 条乙记录', finalRecords.filter((r) => r.clientId === queuedClientId).length === 1)

await browser.close()
console.log(`\n全部通过：${passed} 项断言`)
