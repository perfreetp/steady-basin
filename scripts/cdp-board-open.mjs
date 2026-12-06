// 验证初始（偏差未修正）状态下的图版导出排版
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync, renameSync, statSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import os from 'node:os';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SHOTS = join(ROOT, 'shots');
const DL = join(SHOTS, 'downloads-open');
mkdirSync(DL, { recursive: true });
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9357;
const PROFILE = join(os.tmpdir(), `lz-open-${process.pid}-${Date.now()}`);
mkdirSync(PROFILE, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--remote-allow-origins=*',
  `--user-data-dir=${PROFILE}`, '--window-size=1680,1000', 'http://127.0.0.1:5197/',
], { stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { chrome.kill(); } catch {} });

const getJson = async (p) => (await fetch(`http://127.0.0.1:${PORT}${p}`)).json();
for (let i = 0; i < 60; i++) { try { await getJson('/json/version'); break; } catch { await sleep(250); } }
const list = await getJson('/json/list');
const target = list.find((t) => t.type === 'page') ?? list[0];
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
});
const send = (method, params = {}) => new Promise((resolve, reject) => { const mid = ++id; pending.set(mid, { resolve, reject }); ws.send(JSON.stringify({ id: mid, method, params })); });
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
  return r.result.value;
};

await send('Runtime.enable');
await send('Page.enable');
await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
await send('Page.reload', { ignoreCache: true });
await sleep(13000);

const state = await evalJs(`(() => ({
  banner: document.querySelector('.deviation-banner')?.innerText?.slice(0,120) || null,
  openRecords: window.__LZ.store.project.records.filter(r=>r.status==='open').length
}))()`);
console.log('OPEN STATE:', JSON.stringify(state));

const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(join(SHOTS, 'cdp-open-initial.png'), Buffer.from(shot.data, 'base64'));

const result = await evalJs(`(async () => { try { await window.__LZ.exportBoard(window.__LZ.store); return 'ok'; } catch (e) { return 'err:' + e.message; } })()`);
console.log('EXPORT:', result);
await sleep(4000);
const files = readdirSync(DL).filter((f) => f.endsWith('.png'));
console.log('FILES:', files);
if (files[0]) {
  const src = join(DL, files[0]);
  const dst = join(SHOTS, 'board-open-state.png');
  renameSync(src, dst);
  console.log('BOARD OPEN PNG bytes:', statSync(dst).size, '->', dst);
}
ws.close();
chrome.kill();
process.exit(0);
