import { openDB } from 'idb';

// 本地库:基准库 / 待同步队列 / 批注 / 审计日志
// IndexedDB 容量由浏览器按磁盘配额分配,200 条待同步记录(每条 < 2KB)只占几百 KB,余量充足。
let dbPromise = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB('field-training-db', 1, {
      upgrade(db) {
        db.createObjectStore('benchmarks', { keyPath: 'code' });      // 动作基准库
        db.createObjectStore('queue', { keyPath: 'id' });             // 待同步队列(对照记录 + 审核结论)
        db.createObjectStore('annotations', { keyPath: 'id' });       // 批注,按动作编号+版本关联
        db.createObjectStore('audit', { keyPath: 'aid', autoIncrement: true }); // 审计日志
      }
    });
  }
  return dbPromise;
}

export async function addAudit(entry) {
  const db = await getDB();
  await db.add('audit', { ...entry, ts: Date.now() });
}

export async function getAuditFor(recordId) {
  const db = await getDB();
  const all = await db.getAll('audit');
  return all.filter(a => a.recordId === recordId).sort((a, b) => a.ts - b.ts);
}

export async function getQueue() {
  const db = await getDB();
  return (await db.getAll('queue')).sort((a, b) => a.collectedAt - b.collectedAt);
}

export async function putQueueItem(item) {
  const db = await getDB();
  await db.put('queue', item);
}

export async function getAnnotations(actionCode) {
  const db = await getDB();
  const all = await db.getAll('annotations');
  return all.filter(a => a.actionCode === actionCode).sort((a, b) => a.ts - b.ts);
}

export async function relinkAnnotations(recordId, actionCode, version, by) {
  // 冲突选定保留版本后,把该记录关联动作编号下的批注挂回对应版本
  const db = await getDB();
  const all = await db.getAll('annotations');
  const tx = db.transaction('annotations', 'readwrite');
  for (const a of all) {
    if (a.recordId === recordId || (a.actionCode === actionCode && a.recordId == null)) {
      await tx.store.put({ ...a, recordId, version });
    }
  }
  await tx.done;
  await addAudit({ recordId, by, action: '批注重挂', detail: `批注已挂回版本 v${version}` });
}

export async function storageEstimate() {
  if (navigator.storage?.estimate) {
    const { usage, quota } = await navigator.storage.estimate();
    return { usage, quota };
  }
  return null;
}
