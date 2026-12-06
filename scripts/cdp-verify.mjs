// CDP 端到端验证：启动无头 Chrome → 加载应用 → 截图 → 真实拖动第三条田埂 → 校验偏差消除 → 导出图版
// 用法: node scripts/cdp-verify.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import os from 'node:os';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SHOTS = join(ROOT, 'shots');
const DL = join(SHOTS, 'downloads');
mkdirSync(DL, { recursive: true });

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9356;
// Chrome 配置目录必须放在工作区之外，且每次运行独立，避免 IDB 水合污染初始脚本状态
const PROFILE = join(os.tmpdir(), `lz-cdp-profile-${process.pid}-${Date.now()}`);
mkdirSync(PROFILE, { recursive: true });
const APP_URL = 'http://127.0.0.1:5197/';

const logs = [];
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${PROFILE}`,
    '--window-size=1680,1000',
    APP_URL,
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);
chrome.stderr.on('data', (d) => {
  const s = d.toString();
  if (/CONSOLE|Uncaught|ERROR:|exception/i.test(s)) logs.push('[chrome] ' + s.trim());
});
process.on('exit', () => { try { chrome.kill(); } catch {} });
process.on('uncaughtException', (e) => { console.error('SCRIPT FAIL:', e); try { chrome.kill(); } catch {} process.exit(1); });

const getJson = async (path, opts) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`, opts);
  return r.json();
};
for (let i = 0; i < 60; i++) {
  try {
    await getJson('/json/version');
    break;
  } catch {
    await sleep(250);
  }
}

const list = await getJson('/json/list');
const target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) ?? list[0];
if (!target) {
  console.error('NO PAGE TARGET', list);
  process.exit(1);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let msgId = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.reject(new Error(JSON.stringify(m.error)));
    else p.resolve(m.result);
  } else if (m.method === 'Runtime.consoleAPICalled') {
    const text = (m.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
    logs.push(`[console.${m.params.type}] ${text}`);
  } else if (m.method === 'Runtime.exceptionThrown') {
    logs.push('[exception] ' + JSON.stringify(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text));
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
  return r.result.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, name), Buffer.from(r.data, 'base64'));
  console.log('shot saved:', name);
};
const mouse = async (type, x, y, buttons = 0) => {
  await send('Input.dispatchMouseEvent', {
    type, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100,
    button: type === 'mousePressed' || type === 'mouseReleased' ? 'left' : 'none',
    buttons, clickCount: type === 'mousePressed' ? 1 : 0,
  });
};

await send('Runtime.enable');
await send('Page.enable');
await send('Log.enable');
await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
await send('Page.reload', { ignoreCache: true });
await sleep(13000);

// ---------- 1. 初始状态 ----------
const s1 = await evalJs(`(() => {
  const w = window.__LZ;
  if (!w) return { hook: false };
  const p = w.store.project;
  return {
    hook: true,
    rootLen: document.getElementById('root').innerHTML.length,
    konvaCanvas: document.querySelectorAll('.konva-host canvas').length,
    cornerHandles: document.querySelectorAll('.corner-handle').length,
    toolButtons: document.querySelectorAll('.tool-btn').length,
    recordCards: document.querySelectorAll('.record-card').length,
    versionCards: document.querySelectorAll('.version-card').length,
    banner: document.querySelector('.deviation-banner')?.innerText?.replace(/\\n/g,' | ').slice(0, 260) || null,
    leftImg: document.querySelector('.photo-img')?.naturalWidth || 0,
    correctedImg: document.querySelector('.preview-img-wrap img')?.naturalWidth || 0,
    view: { scale: w.overlay.view.scale, x: w.overlay.view.x, y: w.overlay.view.y },
    r3First: p.ridges.find(r=>r.id==='ridge-r3').points[0],
    r3Mid: p.ridges.find(r=>r.id==='ridge-r3').points[12],
    trace3Mid: p.traces.find(t=>t.ridgeId==='ridge-r3').points[12],
    recStatus: p.records.find(r=>r.id==='rec-seed-r3')?.status,
  };
})()`);
console.log('INITIAL STATE:', JSON.stringify(s1, null, 2));
await shot('cdp-01-initial.png');

// ---------- 2. 真实鼠标拖动第三条田埂向北 ~58 世界单位 ----------
const rect = await evalJs(`(() => {
  const r = document.querySelector('.konva-host').getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
})()`);
const drag = await evalJs(`(() => {
  const w = window.__LZ;
  const o = w.overlay;
  const r = w.store.project.ridges.find((x) => x.id === 'ridge-r3');
  const pt = r.points.find((p) => p.x > 250 && p.x < 360) ?? r.points[8];
  const v = o.view;
  return { sx: pt.x * v.scale + v.x, sy: pt.y * v.scale + v.y, dyScreen: -58 * v.scale };
})()`);
const x0 = rect.left + drag.sx;
const y0 = rect.top + drag.sy;
const y1 = y0 + drag.dyScreen;
console.log('drag client coords:', { x0, y0, y1, rect });

await mouse('mouseMoved', x0, y0, 0);
await sleep(150);
await mouse('mousePressed', x0, y0, 1);
await sleep(120);
for (let i = 1; i <= 14; i++) {
  await mouse('mouseMoved', x0, y0 + ((y1 - y0) * i) / 14, 1);
  await sleep(28);
}
await sleep(120);
await mouse('mouseReleased', x0, y1, 0);
await sleep(1500);

const s2 = await evalJs(`(() => {
  const w = window.__LZ;
  const p = w.store.project;
  const r3 = p.ridges.find((r) => r.id === 'ridge-r3');
  const rec = p.records.find((r) => r.id === 'rec-seed-r3');
  const mk = p.marks.find((m) => m.id === 'mark-seed-r3');
  return {
    r3MidY: r3.points[12].y,
    trace3MidY: p.traces.find((t) => t.ridgeId === 'ridge-r3').points[12].y,
    recStatus: rec?.status,
    markStatus: mk?.status,
    banner: document.querySelector('.deviation-banner')?.innerText?.replace(/\\n/g, ' | ').slice(0, 220) || null,
    toasts: [...document.querySelectorAll('.toast')].map((t) => t.innerText),
    openBanner: !!document.querySelector('.deviation-banner.alert'),
    okBanner: !!document.querySelector('.deviation-banner.ok'),
  };
})()`);
console.log('AFTER DRAG:', JSON.stringify(s2, null, 2));
await shot('cdp-02-resolved.png');

// ---------- 3. 切到版本页并截图 ----------
await evalJs(`window.__LZ.store.setRightTab('versions')`);
await sleep(500);
await shot('cdp-03-versions.png');
await evalJs(`window.__LZ.store.setRightTab('objects')`);
await sleep(400);
await shot('cdp-04-objects.png');
await evalJs(`window.__LZ.store.setRightTab('records')`);
await sleep(300);

// ---------- 4. 图版导出（走真实 UI 按钮的同一动作） ----------
const boardResult = await evalJs(`(async () => {
  try { await window.__LZ.exportBoard(window.__LZ.store); return 'export-ok'; }
  catch (e) { return 'export-err: ' + (e && e.message ? e.message : String(e)); }
})()`);
console.log('BOARD EXPORT:', boardResult);
await sleep(3500);
const files = existsSync(DL) ? readdirSync(DL) : [];
console.log('DOWNLOAD DIR:', files);
const png = files.find((f) => f.endsWith('.png'));
if (png) console.log('BOARD PNG bytes:', (await import('node:fs')).statSync(join(DL, png)).size);
await shot('cdp-05-after-export.png');

console.log('PAGE LOGS:\n' + logs.join('\n'));
ws.close();
chrome.kill();
process.exit(0);
