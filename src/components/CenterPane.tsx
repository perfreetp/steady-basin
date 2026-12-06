// 中窗：叠加比对主画布 + 工具条 + 偏差预警横幅 + 图例/缩放/坐标
import { createMemo, createSignal } from 'solid-js';
import { store } from '../store';
import { analyzeProject } from '../lib/geometry';
import { CROP_META } from '../types';
import OverlayStage, { overlayController } from './OverlayStage';
import {
  IconCursor, IconHand, IconLine, IconDashLine, IconHouse, IconTree, IconCircle,
  IconZoomIn, IconZoomOut, IconFit, IconEye, IconEyeOff, IconAlert, IconCheck,
  IconSnap, IconTarget, IconLayers,
} from './icons';
import type { ToolId } from '../types';

const TOOLS: { id: ToolId; label: string; hint: string; Icon: (p: { size?: number }) => any }[] = [
  { id: 'select', label: '选择编辑', hint: '拖动田埂中线/节点/农舍树丛标记；在空白处按住拖动可平移', Icon: IconCursor },
  { id: 'pan', label: '平移视图', hint: '按住拖动平移同一坐标系', Icon: IconHand },
  { id: 'ridge', label: '画田埂中线', hint: '在画布上按住左键拖出田埂中线；完成后选中可拖节点、调宽度', Icon: IconLine },
  { id: 'trace', label: '照片判读线', hint: '沿照片里的田埂拖出证据线，松开后自动配对最近的推演中线', Icon: IconDashLine },
  { id: 'house', label: '农舍标记', hint: '在农舍位置单击放置标记点', Icon: IconHouse },
  { id: 'tree', label: '树丛标记', hint: '在树丛位置单击放置标记点', Icon: IconTree },
  { id: 'circle', label: '修正圈', hint: '在偏差处单击画修正圈，随后在右窗写比对说明', Icon: IconCircle },
];

export default function CenterPane() {
  const [coord, setCoord] = createSignal<{ x: number; y: number } | null>(null);

  const deviations = createMemo(() => analyzeProject(store.project));
  const openDevs = createMemo(() => deviations().filter((d) => !d.resolved));
  const firstOpen = createMemo(() => openDevs()[0] ?? null);

  const locateFirst = () => {
    const d = firstOpen();
    if (!d) return;
    const mk = store.project.marks.find((m) => m.source === 'auto' && m.ridgeId === d.ridgeId);
    if (mk) store.focusMark(mk.id);
    else overlayController.focusWorld(d.planPoint);
  };

  const onCanvasMove = (e: MouseEvent) => {
    const host = (e.currentTarget as HTMLElement).querySelector('.konva-host') as HTMLElement | null;
    if (!host) return;
    const r = host.getBoundingClientRect();
    const w = overlayController.worldAtScreen({ x: e.clientX - r.left, y: e.clientY - r.top });
    setCoord({ x: Math.round(w.x), y: Math.round(w.y) });
  };

  return (
    <section class="pane pane-center" aria-label="叠加比对窗">
      <header class="pane-header center-header">
        <div class="pane-title">
          <span class="pane-no">贰</span>
          <div>
            <h2>叠加比对窗</h2>
            <p>校正照片 × 地方志推演平面 · 同一坐标系</p>
          </div>
        </div>
        <div class="center-meta">
          <span class="meta-chip"><IconLayers size={13} /> 世界坐标 1400×1000</span>
          <span class="meta-chip coord">{coord() ? `X ${coord()!.x}  Y ${coord()!.y}` : 'X —  Y —'}</span>
        </div>
      </header>

      <div class="toolbar" role="toolbar" aria-label="比对工具">
        <div class="tool-group">
          {TOOLS.map((t) => (
            <button
              class={`tool-btn ${store.ui.tool === t.id ? 'active' : ''}`}
              title={`${t.label}：${t.hint}`}
              onClick={() => store.setTool(t.id)}
            >
              <t.Icon size={18} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <div class="tool-sep" />
        <label class="opacity-control" title="照片底图不透明度">
          <IconEye size={16} />
          <input
            type="range" min={5} max={100} value={Math.round(store.project.photo.opacity * 100)}
            onInput={(e) => store.setPhotoOpacity(Number((e.target as HTMLInputElement).value) / 100)}
          />
          <span class="opacity-val">{Math.round(store.project.photo.opacity * 100)}%</span>
        </label>
        <div class="tool-sep" />
        <div class="layer-toggles">
          <button
            class={`toggle-btn ${store.project.settings.showPhoto ? 'on' : ''}`}
            title="显示/隐藏照片底图"
            onClick={() => store.toggleSetting('showPhoto')}
          >
            {store.project.settings.showPhoto ? <IconEye size={15} /> : <IconEyeOff size={15} />} 照片
          </button>
          <button
            class={`toggle-btn ${store.project.settings.showPlan ? 'on' : ''}`}
            title="显示/隐藏推演平面（田块、田埂、标记）"
            onClick={() => store.toggleSetting('showPlan')}
          >
            <IconMapGlyph /> 推演
          </button>
          <button
            class={`toggle-btn ${store.project.settings.showTraces ? 'on' : ''}`}
            title="显示/隐藏照片判读线"
            onClick={() => store.toggleSetting('showTraces')}
          >
            <IconDashLine size={15} /> 判读
          </button>
          <button
            class={`toggle-btn ${store.project.settings.showLabels ? 'on' : ''}`}
            title="显示/隐藏文字注记"
            onClick={() => store.toggleSetting('showLabels')}
          >
            注记
          </button>
        </div>
      </div>

      <div class="canvas-wrap" onMouseMove={onCanvasMove} onMouseLeave={() => setCoord(null)}>
        <OverlayStage />

        {/* 偏差预警横幅 */}
        <div class={`deviation-banner ${openDevs().length > 0 ? 'alert' : 'ok'}`}>
          {openDevs().length > 0 ? (
            <>
              <IconAlert size={20} class="banner-icon" />
              <div class="banner-text">
                <strong>
                  检出 {openDevs().length} 处偏差：{firstOpen()!.ridgeName}
                  较推演线位偏北 {firstOpen()!.deltaMeters.toFixed(1)} m
                </strong>
                <span>
                  叠加层已标红；该线位与 1962 年航拍影像判读对不上（县档案馆航带 A-17）。
                  请拖动田埂中线对齐照片田埂，或一键吸附。
                </span>
              </div>
              <div class="banner-actions">
                <button class="btn btn-danger btn-sm" onClick={locateFirst}>
                  <IconTarget size={15} /> 定位偏差圈
                </button>
                <button class="btn btn-primary btn-sm" onClick={() => firstOpen() && store.snapRidgeToTrace(firstOpen()!.ridgeId)}>
                  <IconSnap size={15} /> 吸附修正
                </button>
              </div>
            </>
          ) : (
            <>
              <IconCheck size={20} class="banner-icon" />
              <div class="banner-text">
                <strong>照片证据与推演平面已逐处吻合</strong>
                <span>所有配对田埂的偏差均在容差范围内，红色提示已消除；可在右窗核对修正记录并保存版本、导出图版。</span>
              </div>
            </>
          )}
        </div>

        {/* 工具提示 */}
        <div class="tool-hint">{TOOLS.find((t) => t.id === store.ui.tool)?.hint}</div>

        {/* 图例 */}
        {store.project.settings.showLegend && (
          <div class="map-legend">
            <div class="legend-title">图例</div>
            <div class="legend-row">
              <svg width="34" height="10"><line x1="2" y1="5" x2="32" y2="5" stroke="#33291a" stroke-width="3" /></svg>
              推演中线 / 带宽
            </div>
            <div class="legend-row">
              <svg width="34" height="10"><line x1="2" y1="5" x2="32" y2="5" stroke="#d97706" stroke-width="3" stroke-dasharray="7 5" /></svg>
              照片判读线
            </div>
            <div class="legend-row">
              <svg width="34" height="14"><circle cx="17" cy="7" r="5.5" fill="none" stroke="#b03428" stroke-width="2.5" /></svg>
              偏差修正圈
            </div>
            <div class="legend-crops">
              {(Object.keys(CROP_META) as (keyof typeof CROP_META)[]).map((id) => (
                <span class="legend-crop">
                  <i style={{ background: CROP_META[id].color }} />
                  {CROP_META[id].label}
                </span>
              ))}
            </div>
            <button class="legend-close" onClick={() => store.toggleSetting('showLegend')} title="隐藏图例">×</button>
          </div>
        )}

        {/* 缩放控件 */}
        <div class="zoom-controls">
          <button title="放大" onClick={() => overlayController.zoomByCenter(1.25)}><IconZoomIn size={18} /></button>
          <button title="缩小" onClick={() => overlayController.zoomByCenter(1 / 1.25)}><IconZoomOut size={18} /></button>
          <button title="复位全图" onClick={() => overlayController.fitView()}><IconFit size={17} /></button>
        </div>
      </div>
    </section>
  );
}

function IconMapGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  );
}
