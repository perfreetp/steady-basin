import React, { useContext, useEffect, useState } from 'react';
import { AppCtx } from '../App';
import { getDB, getAnnotations, addAudit } from '../db';
import StickFigure from '../components/StickFigure';

// 动作基准库:每个专项动作挂标准示范视频(可上传,离线可用)+ 教练标注的关节角度要点 + 按动作编号关联的批注
export default function Library() {
  const { user, tick, refresh } = useContext(AppCtx);
  const [actions, setActions] = useState([]);
  const [annos, setAnnos] = useState({});
  const [videoUrls, setVideoUrls] = useState({});

  useEffect(() => {
    (async () => {
      const db = await getDB();
      const list = await db.getAll('benchmarks');
      setActions(list);
      const urls = {}, an = {};
      for (const a of list) {
        if (a.videoBlob) urls[a.code] = URL.createObjectURL(a.videoBlob);
        an[a.code] = await getAnnotations(a.code);
      }
      setVideoUrls(urls);
      setAnnos(an);
    })();
  }, [tick]);

  const saveKeypoints = async (action, keypoints) => {
    const db = await getDB();
    await db.put('benchmarks', { ...action, keypoints });
    await addAudit({ recordId: null, by: user.name, action: '更新基准要点', detail: `${action.code} ${action.name} 要点已更新` });
    refresh();
  };

  const uploadVideo = async (action, file) => {
    if (!file) return;
    const db = await getDB();
    await db.put('benchmarks', { ...action, videoBlob: file, videoName: file.name });
    await addAudit({ recordId: null, by: user.name, action: '上传示范视频', detail: `${action.code} ← ${file.name}(已离线缓存)` });
    refresh();
  };

  const addAnnotation = async (action, text) => {
    if (!text.trim()) return;
    const db = await getDB();
    await db.add('annotations', {
      id: crypto.randomUUID(), actionCode: action.code, recordId: null,
      version: null, text: text.trim(), by: user.name, ts: Date.now()
    });
    await addAudit({ recordId: null, by: user.name, action: '添加批注', detail: `${action.code}:${text.trim().slice(0, 30)}` });
    refresh();
  };

  return (
    <div className="grid">
      {actions.map(a => (
        <ActionCard key={a.code} action={a} annos={annos[a.code] || []} videoUrl={videoUrls[a.code]}
          canEdit={user.role === 'coach'} onSave={saveKeypoints} onUpload={uploadVideo} onAnnotate={addAnnotation} />
      ))}
    </div>
  );
}

function ActionCard({ action, annos, videoUrl, canEdit, onSave, onUpload, onAnnotate }) {
  const [kps, setKps] = useState(action.keypoints);
  const [annoText, setAnnoText] = useState('');
  useEffect(() => setKps(action.keypoints), [action]);

  const setKp = (i, field, val) => {
    const next = kps.map((k, j) => j === i ? { ...k, [field]: field === 'angle' ? Number(val) : val } : k);
    setKps(next);
  };

  return (
    <div className="panel">
      <h3>{action.name} <span className="muted">{action.code} · {action.group}</span></h3>
      {videoUrl
        ? <video className="demo" src={videoUrl} controls loop muted />
        : <StickFigure keypoints={action.keypoints} />}
      {canEdit && (
        <div style={{ marginTop: 6 }}>
          <label style={{ marginTop: 0 }}>替换标准示范视频(存入本地,离线可看)</label>
          <input type="file" accept="video/*" onChange={e => onUpload(action, e.target.files[0])} />
        </div>
      )}
      <label>关节角度要点(教练标注)</label>
      {kps.map((k, i) => (
        <div className="kp" key={i}>
          {canEdit ? (
            <>
              <input style={{ width: 70 }} value={k.joint} onChange={e => setKp(i, 'joint', e.target.value)} />
              <input style={{ width: 60 }} type="number" value={k.angle} onChange={e => setKp(i, 'angle', e.target.value)} />
              <input style={{ flex: 1 }} value={k.note} onChange={e => setKp(i, 'note', e.target.value)} />
              <button className="btn sm danger" onClick={() => setKps(kps.filter((_, j) => j !== i))}>删</button>
            </>
          ) : (
            <span><b>{k.joint} {k.angle}°</b> — {k.note}</span>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn sm" onClick={() => setKps([...kps, { joint: '', angle: 90, note: '' }])}>+ 要点</button>
          <button className="btn sm primary" onClick={() => onSave(action, kps)}>保存要点</button>
        </div>
      )}
      <label>批注(按动作编号 {action.code} 关联)</label>
      {annos.length === 0 && <div className="muted">暂无批注</div>}
      {annos.map(an => (
        <div className="anno" key={an.id}>
          {an.text}
          <div className="muted">{an.by} · {new Date(an.ts).toLocaleString('zh-CN', { hour12: false })}{an.version != null ? ` · 挂于 v${an.version}` : ''}</div>
        </div>
      ))}
      <div className="row" style={{ marginTop: 6 }}>
        <input style={{ flex: 1 }} placeholder="补充批注…" value={annoText} onChange={e => setAnnoText(e.target.value)} />
        <button className="btn sm" onClick={() => { onAnnotate(action, annoText); setAnnoText(''); }}>批注</button>
      </div>
    </div>
  );
}
