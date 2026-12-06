// 右窗：修正记录 + 地物/作物编辑 + 年代季节版本档案
import { createSignal, For, Show } from 'solid-js';
import { store } from '../store';
import { overlayController } from './OverlayStage';
import { CROP_META, SEASONS } from '../types';
import type { CropId, Season } from '../types';
import {
  IconRecord, IconFolder, IconMap, IconTrash, IconCheck, IconAlert,
  IconTarget, IconSnap, IconSave, IconExport, IconHouse, IconTree, IconLine,
  IconDashLine, IconClose,
} from './icons';
import { exportBoard } from '../lib/boardExport';

function fmtTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function TabButton(props: { active: boolean; onClick: () => void; icon: any; label: string; badge?: number }) {
  return (
    <button class={`tab-btn ${props.active ? 'active' : ''}`} onClick={props.onClick}>
      <props.icon size={16} />
      <span>{props.label}</span>
      <Show when={props.badge !== undefined && props.badge! > 0}>
        <em class="tab-badge">{props.badge}</em>
      </Show>
    </button>
  );
}

export default function RightPanel() {
  const [eraInput, setEraInput] = createSignal(store.project.era);
  const [seasonInput, setSeasonInput] = createSignal<Season>(store.project.season);
  const [noteInput, setNoteInput] = createSignal('');

  const openCount = () => store.project.records.filter((r) => r.status === 'open').length;
  const resolvedCount = () => store.project.records.filter((r) => r.status === 'resolved').length;

  const doExport = () => void exportBoard(store);

  return (
    <section class="pane pane-right" aria-label="修正记录窗">
      <header class="pane-header">
        <div class="pane-title">
          <span class="pane-no">叁</span>
          <div>
            <h2>修正记录窗</h2>
            <p>偏差说明 · 地物作物 · 版本档案</p>
          </div>
        </div>
        <button
          class="btn btn-primary btn-sm export-btn"
          onClick={doExport}
          disabled={store.ui.boardBusy}
          title="把当前比对结果排成图版并导出 PNG"
        >
          <IconExport size={15} />
          {store.ui.boardBusy ? '排版中…' : '导出图版'}
        </button>
      </header>

      <nav class="tab-bar">
        <TabButton active={store.ui.rightTab === 'records'} onClick={() => store.setRightTab('records')} icon={IconRecord} label="修正记录" badge={openCount()} />
        <TabButton active={store.ui.rightTab === 'objects'} onClick={() => store.setRightTab('objects')} icon={IconMap} label="地物作物" />
        <TabButton active={store.ui.rightTab === 'versions'} onClick={() => store.setRightTab('versions')} icon={IconFolder} label="版本档案" />
      </nav>

      <div class="pane-body right-body">
        {/* ============ 修正记录 ============ */}
        <Show when={store.ui.rightTab === 'records'}>
          <div class="analysis-summary">
            <div class="summary-item">
              <b class={openCount() > 0 ? 'text-red' : 'text-green'}>{openCount()}</b>
              <span>待修正</span>
            </div>
            <div class="summary-item">
              <b class="text-green">{resolvedCount()}</b>
              <span>已修正</span>
            </div>
            <div class="summary-tol">
              <label>
                偏差容差 <b>{(store.project.settings.tolerance * 0.5).toFixed(1)} m</b>
              </label>
              <input
                type="range" min={4} max={30} step={1}
                value={store.project.settings.tolerance}
                onInput={(e) => store.setTolerance(Number((e.target as HTMLInputElement).value))}
              />
            </div>
          </div>

          <div class="record-list">
            <For each={store.project.records}>
              {(r) => {
                const mark = () => store.project.marks.find((m) => m.id === r.markId);
                const selected = () => store.ui.selectedRecordId === r.id;
                return (
                  <article
                    class={`record-card ${r.status} ${selected() ? 'selected' : ''}`}
                    onClick={() => store.selectMark(r.markId)}
                  >
                    <div class="record-top">
                      <span class={`status-chip ${r.status}`}>
                        {r.status === 'open' ? <IconAlert size={12} /> : <IconCheck size={12} />}
                        {r.status === 'open' ? '待修正' : '已修正'}
                      </span>
                      <span class={`source-tag ${r.source}`}>{r.source === 'auto' ? '自动比对' : '手动标注'}</span>
                      <button
                        class="icon-btn danger"
                        title="删除记录与修正圈"
                        onClick={(e) => { e.stopPropagation(); store.removeRecord(r.id); }}
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                    <h3 class="record-title">{r.title}</h3>
                    <Show when={r.deltaMeters > 0.1}>
                      <div class="record-delta">最大偏差 <b>{r.deltaMeters.toFixed(1)} m</b>（约 {Math.round(r.deltaMeters / 0.5)} 图上单位）</div>
                    </Show>
                    <textarea
                      class="record-note"
                      placeholder="填写比对说明：证据来源、与航拍/文献的关系、处置结论…"
                      value={r.note}
                      onClick={(e) => e.stopPropagation()}
                      onInput={(e) => store.updateRecordNote(r.id, (e.target as HTMLTextAreaElement).value)}
                      rows={5}
                    />
                    <div class="record-actions" onClick={(e) => e.stopPropagation()}>
                      <button class="btn btn-ghost btn-xs" onClick={() => store.focusMark(r.markId)}>
                        <IconTarget size={13} /> 定位
                      </button>
                      <Show when={r.source === 'auto' && mark()?.ridgeId}>
                        <button
                          class="btn btn-primary btn-xs"
                          onClick={() => store.snapRidgeToTrace(mark()!.ridgeId!)}
                        >
                          <IconSnap size={13} /> 吸附中线修正
                        </button>
                      </Show>
                      <Show when={r.source === 'manual'}>
                        <button class="btn btn-ghost btn-xs" onClick={() => store.toggleRecordStatus(r.id)}>
                          <IconCheck size={13} /> {r.status === 'open' ? '标记已修正' : '重新打开'}
                        </button>
                      </Show>
                      <span class="record-time">{fmtTime(r.updatedAt)}</span>
                    </div>
                  </article>
                );
              }}
            </For>
            <Show when={store.project.records.length === 0}>
              <div class="empty-state">
                <IconRecord size={34} />
                <p>暂无修正记录</p>
                <span>选择工具条中的「修正圈」，在中间画布偏差处单击即可添加。</span>
              </div>
            </Show>
          </div>
        </Show>

        {/* ============ 地物与作物 ============ */}
        <Show when={store.ui.rightTab === 'objects'}>
          <div class="obj-section">
            <h4 class="obj-heading"><IconLine size={15} /> 田埂中线（手绘 / 推演，可调宽度）</h4>
            <div class="obj-list">
              <For each={store.project.ridges}>
                {(r) => (
                  <div class={`obj-row ${store.ui.selectedRidgeId === r.id ? 'selected' : ''}`}>
                    <div class="obj-row-main">
                      <input
                        class="name-input"
                        value={r.name}
                        onInput={(e) => store.setRidgeName(r.id, (e.target as HTMLInputElement).value)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <span class={`mini-tag ${r.source}`}>{r.source === 'manual' ? '手绘' : '志书推演'}</span>
                    </div>
                    <div class="width-row">
                      <span>埂宽</span>
                      <input
                        type="range" min={4} max={40} step={1} value={r.width}
                        onInput={(e) => store.setRidgeWidth(r.id, Number((e.target as HTMLInputElement).value))}
                      />
                      <b>{r.width}</b>
                    </div>
                    <div class="obj-row-actions">
                      <button class="btn btn-ghost btn-xs" onClick={() => { store.selectRidge(r.id); overlayController.focusWorld(r.points[Math.floor(r.points.length / 2)]); }}>
                        <IconTarget size={12} /> 选中定位
                      </button>
                      <Show when={store.project.traces.some((t) => t.ridgeId === r.id)}>
                        <button class="btn btn-ghost btn-xs" onClick={() => store.snapRidgeToTrace(r.id)}>
                          <IconSnap size={12} /> 吸附
                        </button>
                      </Show>
                      <button class="icon-btn danger" title="删除中线" onClick={() => store.removeRidge(r.id)}><IconTrash size={14} /></button>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>

          <div class="obj-section">
            <h4 class="obj-heading"><IconDashLine size={15} /> 照片判读线（证据配对）</h4>
            <div class="obj-list">
              <For each={store.project.traces}>
                {(t) => (
                  <div class="obj-row">
                    <div class="obj-row-main">
                      <span class="obj-name-text">{t.name}</span>
                      <select
                        class="pair-select"
                        value={t.ridgeId ?? ''}
                        onChange={(e) => store.setTracePairing(t.id, (e.target as HTMLSelectElement).value || null)}
                      >
                        <option value="">不配对（不参与偏差比对）</option>
                        <For each={store.project.ridges}>
                          {(r) => <option value={r.id}>{r.name}</option>}
                        </For>
                      </select>
                      <button class="icon-btn danger" title="删除判读线" onClick={() => store.removeTrace(t.id)}><IconClose size={14} /></button>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>

          <div class="obj-section">
            <h4 class="obj-heading"><IconHouse size={15} /> 农舍与树丛标记点</h4>
            <div class="obj-list">
              <For each={store.project.markers}>
                {(m) => (
                  <div class={`obj-row marker-row ${store.ui.selectedMarkerId === m.id ? 'selected' : ''}`}>
                    <span class={`marker-glyph ${m.kind}`}>{m.kind === 'house' ? <IconHouse size={16} /> : <IconTree size={16} />}</span>
                    <input
                      class="name-input"
                      value={m.name}
                      onInput={(e) => store.setMarkerName(m.id, (e.target as HTMLInputElement).value)}
                    />
                    <button
                      class="icon-btn"
                      title="定位"
                      onClick={() => { store.selectMarker(m.id); overlayController.focusWorld({ x: m.x, y: m.y }); }}
                    >
                      <IconTarget size={14} />
                    </button>
                    <button class="icon-btn danger" title="删除标记" onClick={() => store.removeMarker(m.id)}><IconTrash size={14} /></button>
                  </div>
                )}
              </For>
            </div>
          </div>

          <div class="obj-section">
            <h4 class="obj-heading"><IconMap size={15} /> 田块作物长势填色（{store.project.blocks.length} 块）</h4>
            <div class="block-grid">
              <For each={store.project.blocks}>
                {(b) => (
                  <div class={`block-row ${store.ui.selectedBlockId === b.id ? 'selected' : ''}`}>
                    <button class="block-swatch" style={{ background: CROP_META[b.crop].color }} title={b.name}
                      onClick={() => { store.selectBlock(b.id); const c = b.polygon.reduce((s, p) => s + p.x, 0) / b.polygon.length; const cy = b.polygon.reduce((s, p) => s + p.y, 0) / b.polygon.length; overlayController.focusWorld({ x: c, y: cy }); }}
                    />
                    <div class="block-controls">
                      <input class="name-input tiny" value={b.name} onInput={(e) => store.setBlockName(b.id, (e.target as HTMLInputElement).value)} />
                      <select class="crop-select" value={b.crop} onChange={(e) => store.setBlockCrop(b.id, (e.target as HTMLSelectElement).value as CropId)}>
                        <For each={Object.keys(CROP_META) as CropId[]}>
                          {(id) => <option value={id}>{CROP_META[id].label}</option>}
                        </For>
                      </select>
                      <div class="width-row">
                        <span>长势</span>
                        <input type="range" min={20} max={100} value={Math.round(b.growth * 100)}
                          onInput={(e) => store.setBlockGrowth(b.id, Number((e.target as HTMLInputElement).value) / 100)} />
                        <b>{Math.round(b.growth * 100)}%</b>
                      </div>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>

        {/* ============ 版本档案 ============ */}
        <Show when={store.ui.rightTab === 'versions'}>
          <div class="version-save">
            <h4 class="obj-heading"><IconSave size={15} /> 按年代与季节存为比对版本</h4>
            <div class="form-grid">
              <label>年代
                <input type="text" value={eraInput()} placeholder="如 1962年"
                  onInput={(e) => setEraInput((e.target as HTMLInputElement).value)} />
              </label>
              <label>季节
                <select value={seasonInput()} onChange={(e) => setSeasonInput((e.target as HTMLSelectElement).value as Season)}>
                  <For each={SEASONS}>{(s) => <option value={s}>{s}</option>}</For>
                </select>
              </label>
            </div>
            <textarea
              class="version-note-input" rows={2} placeholder="版本说明（调查人、影像来源、修正结论…）"
              value={noteInput()}
              onInput={(e) => setNoteInput((e.target as HTMLTextAreaElement).value)}
            />
            <button
              class="btn btn-primary full"
              onClick={() => { store.saveVersion(eraInput(), seasonInput(), noteInput()); setNoteInput(''); }}
            >
              <IconSave size={16} /> 保存当前比对结果为新版本
            </button>
            <p class="hint-text">版本包含全部中线、判读线、标记、区块填色与修正记录；照片随工程一并保存在本机浏览器数据库。</p>
          </div>

          <div class="version-list">
            <For each={store.versions}>
              {(v) => {
                const openN = v.snapshot.records.filter((r) => r.status === 'open').length;
                return (
                  <article class="version-card">
                    <div class="version-head">
                      <div>
                        <h3>{v.era} · {v.season}</h3>
                        <span class="version-time">{fmtTime(v.savedAt)}</span>
                      </div>
                      <span class={`version-badge ${openN > 0 ? 'open' : 'done'}`}>
                        {openN > 0 ? `${openN} 处待修正` : '已闭环'}
                      </span>
                    </div>
                    <Show when={v.note}><p class="version-note">{v.note}</p></Show>
                    <div class="version-stats">
                      <span>{v.snapshot.ridges.length} 条中线</span>
                      <span>{v.snapshot.markers.length} 个标记</span>
                      <span>{v.snapshot.blocks.length} 个区块</span>
                    </div>
                    <div class="version-actions">
                      <button class="btn btn-primary btn-xs" onClick={() => store.loadVersion(v.id)}>
                        <IconFolder size={13} /> 载入此版本
                      </button>
                      <button class="btn btn-ghost btn-xs" onClick={() => { if (confirm(`删除版本「${v.era} · ${v.season}」？`)) store.deleteVersion(v.id); }}>
                        <IconTrash size={13} /> 删除
                      </button>
                    </div>
                  </article>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </section>
  );
}
