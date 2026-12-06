// 同步引擎:恢复联网后按采集时间戳顺序自动回传;失败标红记重试次数;冲突挂起等人工选择。
import { getDB, putQueueItem, addAudit, relinkAnnotations } from './db';
import * as server from './server';

export const syncEvents = new EventTarget();
const emit = () => syncEvents.dispatchEvent(new Event('change'));

let online = typeof navigator === 'undefined' ? true : navigator.onLine;
let syncing = false;

export const isOnline = () => online;

export function setOnline(v) {
  online = v;
  emit();
  if (v) syncNow(); // 恢复联网 → 自动回传
}

// 监听真实网络事件(系统级断网/恢复)
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => setOnline(true));
  window.addEventListener('offline', () => setOnline(false));
}

async function pushOne(item) {
  return item.type === 'review' ? server.pushReview(item) : server.pushRecord(item, false);
}

export async function syncNow() {
  if (!online || syncing) return;
  syncing = true;
  try {
    const db = await getDB();
    const items = (await db.getAll('queue'))
      .filter(i => i.status === 'pending' || i.status === 'failed')
      .sort((a, b) => a.collectedAt - b.collectedAt); // 按采集时间顺序回传
    for (const stale of items) {
      if (!online) break;
      const fresh = await db.get('queue', stale.id);
      if (!fresh || (fresh.status !== 'pending' && fresh.status !== 'failed')) continue;
      await putQueueItem({ ...fresh, status: 'syncing' });
      emit();
      try {
        const res = await pushOne(fresh);
        if (res.status === 409) {
          await putQueueItem({ ...fresh, status: 'conflict', serverSnapshot: res.server });
          await addAudit({ recordId: fresh.id, by: '系统', action: '检测到冲突', detail: `服务器已是 v${res.server.version}(${res.server.updatedBy} 修改)` });
        } else {
          const serverVersion = res.record ? res.record.version : (fresh.serverVersion || fresh.baseVersion || 1);
          await putQueueItem({ ...fresh, status: 'synced', syncedAt: Date.now(), serverVersion, lastError: null });
          await addAudit({ recordId: fresh.id, by: fresh.collectedBy, action: '回传成功', detail: `服务器版本 v${serverVersion}` });
        }
      } catch (e) {
        const retryCount = (fresh.retryCount || 0) + 1;
        await putQueueItem({ ...fresh, status: 'failed', retryCount, lastError: e.message });
        await addAudit({ recordId: fresh.id, by: '系统', action: '回传失败', detail: `第 ${retryCount} 次重试:${e.message}` });
      }
      emit();
    }
  } finally {
    syncing = false;
  }
}

// 冲突处理:keep = 'local' | 'remote'
export async function resolveConflict(item, keep, by) {
  const db = await getDB();
  const fresh = await db.get('queue', item.id);
  if (!fresh || fresh.status !== 'conflict') return;
  if (keep === 'local') {
    const res = await server.pushRecord(fresh, true); // 强制覆盖服务器
    await relinkAnnotations(fresh.id, fresh.payload.actionCode, res.record.version, by);
    await putQueueItem({ ...fresh, status: 'synced', syncedAt: Date.now(), serverVersion: res.record.version, resolvedBy: by, resolution: '保留本地' });
    await addAudit({ recordId: fresh.id, by, action: '冲突处理', detail: `保留本地(采集时间 ${fmtTs(fresh.collectedAt)}),覆盖服务器 → v${res.record.version}` });
  } else {
    const sv = fresh.serverSnapshot;
    await relinkAnnotations(fresh.id, fresh.payload.actionCode, sv.version, by);
    await putQueueItem({ ...fresh, status: 'synced', syncedAt: Date.now(), serverVersion: sv.version, resolvedBy: by, resolution: '保留服务器' });
    await addAudit({ recordId: fresh.id, by, action: '冲突处理', detail: `保留服务器 v${sv.version}(${sv.updatedBy} 修改),本地修改作废` });
  }
  emit();
}

// 批量处理:按时间新的优先(采集时间 vs 服务器修改时间)
export async function resolveAllNewest(by) {
  const db = await getDB();
  const conflicts = (await db.getAll('queue')).filter(i => i.status === 'conflict');
  for (const c of conflicts) {
    const keep = c.collectedAt >= (c.serverSnapshot?.updatedAt || 0) ? 'local' : 'remote';
    await resolveConflict(c, keep, by);
  }
}

export async function resolveAll(keep, by) {
  const db = await getDB();
  const conflicts = (await db.getAll('queue')).filter(i => i.status === 'conflict');
  for (const c of conflicts) await resolveConflict(c, keep, by);
}

export async function retryOne(id) {
  const db = await getDB();
  const item = await db.get('queue', id);
  if (item && item.status === 'failed') {
    await putQueueItem({ ...item, status: 'pending' });
    emit();
    syncNow();
  }
}

// 弱网环境下每 30 秒自动重试一轮
setInterval(() => { if (online) syncNow(); }, 30000);

function fmtTs(ts) {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false });
}
