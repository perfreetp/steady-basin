import React, { useContext, useEffect, useState } from 'react';
import { AppCtx } from '../App';
import { getDB, putQueueItem, addAudit, getQueue } from '../db';
import { syncNow } from '../sync';

const CONCLUSIONS = ['达标', '基本达标', '未达标', '动作变形需复查'];

// 离网对照录入:教练按运动员逐条录入,全部落本地队列,恢复联网后自动回传。
export default function Entry() {
  const { user, tick, refresh, editing, setEditing } = useContext(AppCtx);
  const [actions, setActions] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [form, setForm] = useState(emptyForm());
  const [savedTip, setSavedTip] = useState('');

  useEffect(() => {
    (async () => {
      const db = await getDB();
      setActions(await db.getAll('benchmarks'));
      const q = await getQueue();
      setPendingCount(q.filter(i => i.status !== 'synced').length);
    })();
  }, [tick]);

  // 从同步中心点"离线修改"带过来的已同步记录
  useEffect(() => {
    if (editing) {
      setForm({
        athlete: editing.payload.athlete, actionCode: editing.payload.actionCode,
        sets: editing.payload.sets, load: editing.payload.load, rpe: editing.payload.rpe,
        conclusion: editing.payload.conclusion, note: editing.payload.note || ''
      });
    }
  }, [editing]);

  if (user.role !== 'coach') {
    return <div className="panel"><h3>离网对照录入</h3><p className="muted">队医账号不能提交对照记录,请在「同步中心」对记录补充批注和审核结论。</p></div>;
  }

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.athlete.trim() || !form.actionCode) return;
    const id = editing ? editing.id : crypto.randomUUID();
    const item = {
      id,
      type: 'record',
      payload: { ...form, sets: Number(form.sets), load: Number(form.load), rpe: Number(form.rpe) },
      collectedAt: editing ? editing.collectedAt : Date.now(), // 保留原采集时间戳,保证按时间顺序回传
      collectedBy: user.name,
      baseVersion: editing ? editing.serverVersion || editing.baseVersion || 0 : 0,
      status: 'pending',
      retryCount: 0
    };
    await putQueueItem(item);
    await addAudit({ recordId: id, by: user.name, action: editing ? '离线修改记录' : '录入对照记录', detail: `${form.athlete} ${form.actionCode} ${form.sets}组×${form.load}kg RPE${form.rpe} ${form.conclusion}` });
    setEditing(null);
    setForm(emptyForm());
    setSavedTip(`已存入本地队列(${new Date(item.collectedAt).toLocaleTimeString('zh-CN', { hour12: false })} 采集),联网后自动回传`);
    setTimeout(() => setSavedTip(''), 4000);
    refresh();
    syncNow(); // 在线则立即尝试回传
  };

  return (
    <div>
      <div className="panel">
        <h3>{editing ? `离线修改记录(${editing.payload.athlete} · ${editing.payload.actionCode})` : '新建对照记录'}</h3>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))' }}>
          <div><label>运动员</label><input value={form.athlete} onChange={e => set('athlete', e.target.value)} placeholder="姓名" /></div>
          <div><label>动作编号</label>
            <select value={form.actionCode} onChange={e => set('actionCode', e.target.value)}>
              <option value="">选择动作</option>
              {actions.map(a => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}
            </select>
          </div>
          <div><label>组数</label><input type="number" min="1" value={form.sets} onChange={e => set('sets', e.target.value)} /></div>
          <div><label>负重 (kg)</label><input type="number" min="0" value={form.load} onChange={e => set('load', e.target.value)} /></div>
          <div><label>主观疲劳分 RPE (1-10)</label><input type="number" min="1" max="10" value={form.rpe} onChange={e => set('rpe', e.target.value)} /></div>
          <div><label>对照结论</label>
            <select value={form.conclusion} onChange={e => set('conclusion', e.target.value)}>
              {CONCLUSIONS.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <label>备注</label>
        <textarea rows="2" value={form.note} onChange={e => set('note', e.target.value)} placeholder="与标准示范的差异、关节角度观察…" />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={submit} disabled={!form.athlete.trim() || !form.actionCode}>
            {editing ? '保存修改到本地队列' : '保存到本地队列'}
          </button>
          {editing && <button className="btn" onClick={() => { setEditing(null); setForm(emptyForm()); }}>取消修改</button>}
          <span className="muted">采集人:{user.name} · 采集时间戳由系统自动打上</span>
        </div>
        {savedTip && <div style={{ color: 'var(--ok)', marginTop: 8 }}>✓ {savedTip}</div>}
      </div>
      <div className="panel">
        <h3>本地队列概况</h3>
        <p className="muted">当前未回传/未完成的记录 {pendingCount} 条。本地 IndexedDB 容量按磁盘配额分配,存 200 条以上待同步记录无压力;断网 1~3 天持续录入均可保存。</p>
      </div>
    </div>
  );
}

function emptyForm() {
  return { athlete: '', actionCode: '', sets: 4, load: 60, rpe: 6, conclusion: '达标', note: '' };
}
