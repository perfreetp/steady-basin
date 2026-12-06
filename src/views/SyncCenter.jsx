import React, { useContext, useEffect, useState } from 'react';
import { AppCtx } from '../App';
import { getDB, getQueue, getAuditFor, putQueueItem, addAudit, storageEstimate } from '../db';
import { syncNow, retryOne, resolveConflict, resolveAllNewest, resolveAll, isOnline } from '../sync';
import * as server from '../server';

const STATUS_NAME = { pending: '待回传', syncing: '回传中', synced: '已回传', failed: '回传失败', conflict: '版本冲突' };
const FIELDS = [['athlete', '运动员'], ['actionCode', '动作编号'], ['sets', '组数'], ['load', '负重kg'], ['rpe', 'RPE'], ['conclusion', '对照结论'], ['note', '备注']];

// 同步中心:队列状态 / 自动回传 / 冲突逐条或批量处理 / 失败标红重试 / 审计轨迹 / 队医批注审核
export default function SyncCenter() {
  const { user, tick, refresh, setEditing, goTab } = useContext(AppCtx);
  const [queue, setQueue] = useState([]);
  const [conflictItem, setConflictItem] = useState(null);
  const [reviewItem, setReviewItem] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [history, setHistory] = useState([]);
  const [estimate, setEstimate] = useState(null);
  const [failRate, setFailRate] = useState(server.getFailRate());

  useEffect(() => {
    (async () => {
      setQueue(await getQueue());
      setEstimate(await storageEstimate());
    })();
  }, [tick]);

  useEffect(() => {
    if (!historyFor) return;
    getAuditFor(historyFor).then(setHistory);
  }, [historyFor, tick]);

  const conflicts = queue.filter(i => i.status === 'conflict');
  const pending = queue.filter(i => i.status === 'pending' || i.status === 'failed' || i.status === 'syncing');

  const genTest = async () => {
    // 容量自检:一次写入 200 条待同步记录
    for (let i = 0; i < 200; i++) {
      await putQueueItem({
        id: crypto.randomUUID(), type: 'record',
        payload: { athlete: `测试队员${i + 1}`, actionCode: 'SQ-01', sets: 4, load: 60, rpe: 6, conclusion: '达标', note: '容量自检记录' },
        collectedAt: Date.now() - (200 - i) * 60000, collectedBy: user.name,
        baseVersion: 0, status: 'pending', retryCount: 0
      });
    }
    await addAudit({ recordId: null, by: user.name, action: '容量自检', detail: '写入 200 条测试记录' });
    refresh();
    syncNow();
  };

  const doctorOnlineEdit = async (item) => {
    await server.doctorOnlineEdit(item.id, { conclusion: '未达标', note: '队医在线复核:膝内扣明显,要点已改' });
    await addAudit({ recordId: item.id, by: '李队医(在线)', action: '在线修改要点', detail: '结论改为「未达标」(模拟基地端在线修改)' });
    refresh();
  };

  const offlineEdit = (item) => { setEditing(item); goTab('entry'); };

  return (
    <div>
      <div className="panel">
        <div className="row">
          <span className={`pill ${isOnline() ? 'on' : 'off'}`}>{isOnline() ? '在线' : '离网'}</span>
          <span className="muted">待回传 {pending.length} 条 · 冲突 {conflicts.length} 条</span>
          {estimate && <span className="muted">本地存储已用 {(estimate.usage / 1024).toFixed(0)}KB / 配额 {(estimate.quota / 1048576).toFixed(0)}MB(200条记录约 400KB)</span>}
          <button className="btn sm primary" onClick={syncNow} disabled={!isOnline()}>立即同步</button>
          <button className="btn sm" onClick={genTest}>容量自检:写 200 条</button>
          <label style={{ margin: 0 }}>模拟弱网失败率
            <input type="range" min="0" max="0.8" step="0.05" value={failRate} style={{ width: 110 }}
              onChange={e => { setFailRate(+e.target.value); server.setFailRate(+e.target.value); }} /> {(failRate * 100).toFixed(0)}%
          </label>
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="panel" style={{ borderColor: 'var(--warn)' }}>
          <h3>⚠ {conflicts.length} 条记录与服务器版本冲突</h3>
          <div className="row">
            <button className="btn sm primary" onClick={() => resolveAllNewest(user.name)}>批量:按时间新的优先</button>
            <button className="btn sm" onClick={() => resolveAll('local', user.name)}>全部保留本地</button>
            <button className="btn sm" onClick={() => resolveAll('remote', user.name)}>全部保留服务器</button>
            <span className="muted">也可在下表逐条对比两边值后选择</span>
          </div>
        </div>
      )}

      <div className="panel tablewrap">
        <h3>回传队列(按采集时间排序)</h3>
        <table>
          <thead>
            <tr><th>采集时间</th><th>采集人</th><th>类型</th><th>内容</th><th>状态</th><th>重试</th><th>操作</th></tr>
          </thead>
          <tbody>
            {queue.length === 0 && <tr><td colSpan="7" className="muted">队列为空,去「离网对照录入」录一条试试</td></tr>}
            {queue.map(item => (
              <tr key={item.id} className={item.status === 'failed' ? 'failed-row' : ''}>
                <td style={{ whiteSpace: 'nowrap' }}>{new Date(item.collectedAt).toLocaleString('zh-CN', { hour12: false })}</td>
                <td>{item.collectedBy}</td>
                <td>{item.type === 'review' ? '队医审核' : '对照记录'}</td>
                <td>{item.type === 'review'
                  ? `审核 ${item.payload.recordId.slice(0, 6)}… → ${item.payload.conclusion}`
                  : `${item.payload.athlete} · ${item.payload.actionCode} · ${item.payload.sets}组×${item.payload.load}kg · RPE${item.payload.rpe} · ${item.payload.conclusion}`}
                  {item.resolution && <div className="muted">冲突处理:{item.resolution}(by {item.resolvedBy})</div>}
                  {item.lastError && <div style={{ color: 'var(--bad)' }}>{item.lastError}</div>}
                </td>
                <td><span className={`badge ${item.status}`}>{STATUS_NAME[item.status]}</span>
                  {item.serverVersion != null && <div className="muted">v{item.serverVersion}</div>}</td>
                <td style={{ color: item.retryCount ? 'var(--bad)' : 'inherit' }}>{item.retryCount || 0}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {item.status === 'failed' && <button className="btn sm danger" onClick={() => retryOne(item.id)}>重试</button>}
                  {item.status === 'conflict' && <button className="btn sm primary" onClick={() => setConflictItem(item)}>处理冲突</button>}
                  {item.status === 'synced' && item.type === 'record' && user.role === 'coach' && <>
                    <button className="btn sm" onClick={() => offlineEdit(item)}>离线修改</button>
                    <button className="btn sm" onClick={() => doctorOnlineEdit(item)}>模拟队医在线改</button>
                  </>}
                  {item.type === 'record' && user.role === 'doctor' && item.status !== 'conflict' &&
                    <button className="btn sm" onClick={() => setReviewItem(item)}>批注/审核</button>}
                  <button className="btn sm" onClick={() => setHistoryFor(historyFor === item.id ? null : item.id)}>轨迹</button>
                  {historyFor === item.id && (
                    <ul className="audit">
                      {history.length === 0 && <li>暂无记录</li>}
                      {history.map(h => (
                        <li key={h.aid}>{new Date(h.ts).toLocaleString('zh-CN', { hour12: false })} · {h.by} · {h.action}{h.detail ? ` — ${h.detail}` : ''}</li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {conflictItem && <ConflictModal item={conflictItem} by={user.name} onClose={() => setConflictItem(null)} />}
      {reviewItem && <ReviewModal item={reviewItem} user={user} onClose={() => setReviewItem(null)} refresh={refresh} />}
    </div>
  );
}

function ConflictModal({ item, by, onClose }) {
  const [keep, setKeep] = useState('local');
  const sv = item.serverSnapshot || {};
  const pick = async () => { await resolveConflict(item, keep, by); onClose(); };
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>版本冲突:逐条对比选择保留哪边</h3>
        <p className="muted">
          本地:{item.collectedBy} 采集于 {new Date(item.collectedAt).toLocaleString('zh-CN', { hour12: false })}
          　服务器:v{sv.version} 由 {sv.updatedBy} 改于 {sv.updatedAt ? new Date(sv.updatedAt).toLocaleString('zh-CN', { hour12: false }) : '-'}
        </p>
        <div className="diff">
          <div className="head">字段</div><div className="head">本地(待回传)</div><div className="head">服务器(在线已改)</div>
          {FIELDS.map(([k, label]) => {
            const same = String(item.payload[k] ?? '') === String(sv[k] ?? '');
            return (
              <React.Fragment key={k}>
                <div className="head">{label}</div>
                <div className={same ? 'same' : 'changed'}>{String(item.payload[k] ?? '—')}</div>
                <div className={same ? 'same' : 'changed'}>{String(sv[k] ?? '—')}</div>
              </React.Fragment>
            );
          })}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <label style={{ margin: 0 }}><input type="radio" checked={keep === 'local'} onChange={() => setKeep('local')} style={{ width: 'auto' }} /> 保留本地(覆盖服务器)</label>
          <label style={{ margin: 0 }}><input type="radio" checked={keep === 'remote'} onChange={() => setKeep('remote')} style={{ width: 'auto' }} /> 保留服务器(本地作废)</label>
        </div>
        <p className="muted">选定后,该动作编号下的批注会自动挂回保留的版本。</p>
        <div className="row">
          <button className="btn primary" onClick={pick}>确认保留{keep === 'local' ? '本地' : '服务器'}版</button>
          <button className="btn" onClick={onClose}>稍后再定</button>
        </div>
      </div>
    </div>
  );
}

function ReviewModal({ item, user, onClose, refresh }) {
  const [conclusion, setConclusion] = useState('审核通过');
  const [anno, setAnno] = useState('');

  const submit = async () => {
    const db = await getDB();
    if (anno.trim()) {
      await db.add('annotations', {
        id: crypto.randomUUID(), actionCode: item.payload.actionCode, recordId: item.id,
        version: item.serverVersion ?? null, text: anno.trim(), by: user.name, ts: Date.now()
      });
    }
    await putQueueItem({
      id: crypto.randomUUID(), type: 'review',
      payload: { recordId: item.id, actionCode: item.payload.actionCode, conclusion, annotation: anno.trim() },
      collectedAt: Date.now(), collectedBy: user.name, baseVersion: 0, status: 'pending', retryCount: 0
    });
    await addAudit({ recordId: item.id, by: user.name, action: '队医审核(离线入队)', detail: `${conclusion}${anno.trim() ? ' · 批注:' + anno.trim().slice(0, 30) : ''}` });
    refresh();
    syncNow(); // 审核结论走同一条离线上传通道
    onClose();
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>队医批注 / 审核 — {item.payload.athlete} · {item.payload.actionCode}</h3>
        <label>审核结论</label>
        <select value={conclusion} onChange={e => setConclusion(e.target.value)}>
          {['审核通过', '需复查', '审核不通过'].map(c => <option key={c}>{c}</option>)}
        </select>
        <label>补充批注(按动作编号 {item.payload.actionCode} 关联,挂于当前版本)</label>
        <textarea rows="3" value={anno} onChange={e => setAnno(e.target.value)} placeholder="关节角度观察、医务建议…" />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={submit}>提交(进入离线回传队列)</button>
          <button className="btn" onClick={onClose}>取消</button>
        </div>
      </div>
    </div>
  );
}
