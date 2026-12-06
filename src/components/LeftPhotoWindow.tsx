// 左窗：照片导入 + 四点透视校正（拖动四角把倾斜田埂拉正）
import { createSignal, createMemo, onMount, onCleanup, For } from 'solid-js';
import { store } from '../store';
import type { Quad } from '../types';
import { IconUpload, IconReset, IconScan, IconImage, IconCheck } from './icons';

const CORNER_LABELS = ['① 左上', '② 右上', '③ 右下', '④ 左下'];

function PhotoStage() {
  const [stageSize, setStageSize] = createSignal({ w: 0, h: 0 });
  const [dragging, setDragging] = createSignal<number | null>(null);
  let stageRef: HTMLDivElement | undefined;
  let ro: ResizeObserver | null = null;
  let dragIndex: number | null = null;

  onMount(() => {
    ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setStageSize({ w: r.width, h: r.height });
    });
    if (stageRef) ro.observe(stageRef);
  });
  onCleanup(() => ro?.disconnect());

  const asset = () => store.assets[store.project.photo.assetId];

  const frame = createMemo(() => {
    const s = stageSize();
    const a = asset();
    if (!a || s.w < 10 || s.h < 10) return { w: 0, h: 0, x: 0, y: 0 };
    const ar = a.rawWidth / a.rawHeight;
    let w = s.w;
    let h = w / ar;
    if (h > s.h) {
      h = s.h;
      w = h * ar;
    }
    return { w: Math.floor(w), h: Math.floor(h), x: Math.floor((s.w - w) / 2), y: Math.floor((s.h - h) / 2) };
  });

  const cornerMove = (i: number) => (e: PointerEvent) => {
    if (dragIndex !== i || !stageRef) return;
    const a = asset();
    const f = frame();
    if (!a || f.w === 0) return;
    const rect = stageRef.getBoundingClientRect();
    const px = e.clientX - rect.left - f.x;
    const py = e.clientY - rect.top - f.y;
    const x = Math.max(0, Math.min(a.rawWidth, (px / f.w) * a.rawWidth));
    const y = Math.max(0, Math.min(a.rawHeight, (py / f.h) * a.rawHeight));
    const q = store.project.photo.corners.map((c, idx) =>
      idx === i ? { x: Math.round(x), y: Math.round(y) } : { ...c },
    ) as Quad;
    store.setDraftCorners(q);
  };

  const cornerDown = (i: number) => (e: PointerEvent) => {
    dragIndex = i;
    setDragging(i);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  };
  const cornerUp = () => {
    dragIndex = null;
    setDragging(null);
  };

  return (
    <div class="photo-stage" ref={stageRef}>
      {asset() ? (
        <div
          class="photo-frame"
          style={{ left: `${frame().x}px`, top: `${frame().y}px`, width: `${frame().w}px`, height: `${frame().h}px` }}
        >
          <img class="photo-img" src={asset()!.rawSrc} alt={asset()!.label} draggable={false} />
          <svg
            class="quad-svg"
            viewBox={`0 0 ${asset()!.rawWidth} ${asset()!.rawHeight}`}
            preserveAspectRatio="none"
          >
            <polygon
              points={store.project.photo.corners.map((c) => `${c.x},${c.y}`).join(' ')}
              fill="rgba(255,176,32,0.10)"
              stroke="#ffb020"
              stroke-width={Math.max(2, asset()!.rawWidth / 420)}
              stroke-linejoin="round"
            />
            <For each={store.project.photo.corners}>
              {(c, i) => {
                const nxt = store.project.photo.corners[(i() + 1) % 4];
                return (
                  <line
                    x1={c.x}
                    y1={c.y}
                    x2={nxt.x}
                    y2={nxt.y}
                    stroke="rgba(255,255,255,0.55)"
                    stroke-width={Math.max(1, asset()!.rawWidth / 900)}
                    stroke-dasharray={`${asset()!.rawWidth / 160} ${asset()!.rawWidth / 260}`}
                  />
                );
              }}
            </For>
          </svg>
          <For each={store.project.photo.corners}>
            {(c, i) => (
              <div
                class={`corner-handle ${dragging() === i() ? 'dragging' : ''}`}
                style={{
                  left: `${(c.x / asset()!.rawWidth) * 100}%`,
                  top: `${(c.y / asset()!.rawHeight) * 100}%`,
                }}
                onPointerDown={cornerDown(i())}
                onPointerMove={cornerMove(i())}
                onPointerUp={cornerUp}
                onPointerCancel={cornerUp}
                title={CORNER_LABELS[i()]}
              >
                <span>{i() + 1}</span>
              </div>
            )}
          </For>
          <div class="quad-tip">拖动四角，对准田块全景的四个边界角</div>
        </div>
      ) : (
        <div class="empty-hint">照片加载中…</div>
      )}
    </div>
  );
}

export default function LeftPhotoWindow() {
  const onPickFile = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (f) void store.importPhoto(f);
    input.value = '';
  };

  const dirty = () => {
    const c = store.project.photo.corners;
    const a = store.project.photo.appliedCorners;
    return JSON.stringify(c) !== JSON.stringify(a);
  };

  return (
    <section class="pane pane-left" aria-label="照片校正窗">
      <header class="pane-header">
        <div class="pane-title">
          <span class="pane-no">壹</span>
          <div>
            <h2>照片校正窗</h2>
            <p>翻拍老照片导入 · 四点透视校正</p>
          </div>
        </div>
        <span class={`status-dot ${store.project.photo.correctionApplied ? 'ok' : 'warn'}`} title={store.project.photo.correctionApplied ? '已校正' : '未校正'} />
      </header>

      <div class="pane-body left-body">
        <div class="btn-row">
          <label class="btn btn-primary btn-sm">
            <IconUpload size={15} />
            导入老照片
            <input type="file" accept="image/*" hidden onChange={onPickFile} />
          </label>
          <button class="btn btn-ghost btn-sm" onClick={() => store.loadDemoWorkspace()} title="恢复内置 1962 年春耕示例">
            <IconImage size={15} />
            1962 示例
          </button>
        </div>

        <PhotoStage />

        <div class="corner-readout">
          <For each={store.project.photo.corners}>
            {(c, i) => (
              <span class="coord-chip" title={CORNER_LABELS[i()]}>
                <b>{i() + 1}</b>({c.x}, {c.y})
              </span>
            )}
          </For>
        </div>

        <div class="correct-actions">
          <button class="btn btn-primary" onClick={() => void store.applyCorrection()} disabled={store.ui.boardBusy}>
            <IconScan size={17} />
            应用透视校正 · 拉正田埂
          </button>
          <button class="btn btn-ghost btn-sm" onClick={() => store.resetDraftCorners()}>
            <IconReset size={15} />
            重置四角
          </button>
          <span class={`apply-state ${dirty() ? 'dirty' : 'clean'}`}>
            {dirty() ? '四角已调整，待应用' : (<><IconCheck size={13} /> 校正已应用</>)}
          </span>
        </div>

        <div class="preview-block">
          <div class="preview-head">
            <span>校正结果预览（同坐标系底图，已送入中间叠加窗）</span>
          </div>
          <div class="preview-img-wrap">
            <img src={store.assets[store.project.photo.assetId]?.correctedSrc} alt="透视校正结果" />
          </div>
          <p class="hint-text">
            校正采用四点透视变换，将倾斜拍摄的田埂拉正到 1400×1000 世界图幅；导入自选照片后，
            先把四角对齐照片中的田块边界再应用。
          </p>
        </div>
      </div>
    </section>
  );
}
