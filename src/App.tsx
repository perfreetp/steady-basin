import { Component, For, Show } from 'solid-js';
import { store } from './store';
import LeftPhotoWindow from './components/LeftPhotoWindow';
import CenterPane from './components/CenterPane';
import RightPanel from './components/RightPanel';
import { IconExport, IconCheck, IconAlert, IconInfo } from './components/icons';
import { exportBoard } from './lib/boardExport';

const ToastHost: Component = () => (
  <div class="toast-host" aria-live="polite">
    <For each={store.ui.toasts}>
      {(t) => (
        <div class={`toast ${t.kind}`}>
          <Show when={t.kind === 'success'}><IconCheck size={16} /></Show>
          <Show when={t.kind === 'error'}><IconAlert size={16} /></Show>
          <Show when={t.kind === 'info'}><IconInfo size={16} /></Show>
          <span>{t.text}</span>
        </div>
      )}
    </For>
  </div>
);

const TopBar: Component = () => (
  <header class="topbar">
    <div class="brand-seal">垄</div>
    <div class="brand-text">
      <h1>垄证 <span class="brand-sub">FIELD-RIDGE PROOF</span></h1>
      <p>农业遗产田块全景 · 老照片与地方志推演比对工作台</p>
    </div>
    <div class="top-project">
      <span class="top-badge">{store.project.era} · {store.project.season}</span>
      <span class="top-site">{store.project.site}</span>
    </div>
    <div class="top-actions">
      <span class="save-state"><i class="save-dot" /> 本机档案自动保存</span>
      <button class="btn btn-primary" onClick={() => void exportBoard(store)} disabled={store.ui.boardBusy}>
        <IconExport size={17} />
        {store.ui.boardBusy ? '正在排版图版…' : '排版导出图版'}
      </button>
    </div>
  </header>
);

export default function App() {
  return (
    <div class="app-shell">
      <TopBar />
      <main class="workspace-grid">
        <LeftPhotoWindow />
        <CenterPane />
        <RightPanel />
      </main>
      <ToastHost />
    </div>
  );
}
