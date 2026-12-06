import React, { useEffect, useState, useCallback } from 'react';
import { seedIfEmpty } from './seed';
import { syncEvents, isOnline, setOnline, syncNow } from './sync';
import Library from './views/Library';
import Entry from './views/Entry';
import SyncCenter from './views/SyncCenter';

export const USERS = {
  coach: { name: '王教练', role: 'coach', roleName: '教练' },
  doctor: { name: '李队医', role: 'doctor', roleName: '队医' }
};

export const AppCtx = React.createContext(null);

export default function App() {
  const [tab, setTab] = useState('library');
  const [user, setUser] = useState(USERS.coach);
  const [online, setOnlineState] = useState(isOnline());
  const [tick, setTick] = useState(0);          // 数据变化信号,各视图据此刷新
  const [editing, setEditing] = useState(null); // 从同步中心带过来的"离线修改"草稿

  const refresh = useCallback(() => setTick(t => t + 1), []);

  useEffect(() => {
    seedIfEmpty().then(refresh);
    const h = () => refresh();
    syncEvents.addEventListener('change', h);
    return () => syncEvents.removeEventListener('change', h);
  }, [refresh]);

  const ctx = { user, online, tick, refresh, editing, setEditing, goTab: setTab };

  return (
    <AppCtx.Provider value={ctx}>
      <header className="top">
        <h1>专项体能动作对照外训系统</h1>
        <span className={`pill ${online ? 'on' : 'off'}`}>{online ? '● 在线' : '● 离网'}</span>
        <select value={user.role} onChange={e => setUser(USERS[e.target.value])} style={{ width: 'auto' }}>
          <option value="coach">王教练(教练)</option>
          <option value="doctor">李队医(队医)</option>
        </select>
        <button className="btn sm" onClick={() => setOnlineState(!online)}>
          {online ? '模拟断网' : '模拟恢复联网'}
        </button>
      </header>
      {!online && <div className="offline-banner">当前离网:录入、批注、审核均正常保存到本地队列,恢复联网后按采集时间自动回传。</div>}
      <nav className="tabs">
        <button className={tab === 'library' ? 'active' : ''} onClick={() => setTab('library')}>动作基准库</button>
        <button className={tab === 'entry' ? 'active' : ''} onClick={() => setTab('entry')}>离网对照录入</button>
        <button className={tab === 'sync' ? 'active' : ''} onClick={() => setTab('sync')}>同步中心</button>
      </nav>
      {tab === 'library' && <Library />}
      {tab === 'entry' && <Entry />}
      {tab === 'sync' && <SyncCenter />}
    </AppCtx.Provider>
  );
}
