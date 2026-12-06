// 中间叠加比对窗：Konva 舞台 + 世界坐标系视图变换 + 全部比对交互
import { onCleanup, onMount, createEffect } from 'solid-js';
import Konva from 'konva';
import type {
  PhotoAsset,
  Project,
  Pt,
  ToolId,
} from '../types';
import type { UiState } from '../store';
import { WORLD_W, WORLD_H, CROP_META, cropColor } from '../types';
import {
  centroid,
  polylineLength,
  screenToWorld,
  translatePoints,
} from '../lib/geometry';
import { loadImage } from '../lib/perspective';
import { overlayBridge, type OverlayApi } from '../lib/overlayBridge';
import { store, reconcileAnalysis } from '../store';

interface View {
  x: number;
  y: number;
  scale: number;
}

type DragState =
  | { kind: 'pan'; start: Pt; view: View }
  | { kind: 'ridge-move'; id: string; startWorld: Pt; orig: Pt[] }
  | { kind: 'vertex'; id: string; index: number }
  | { kind: 'marker'; id: string }
  | { kind: 'draw'; tool: 'ridge' | 'trace'; points: Pt[]; preview: Konva.Line };

const RED = '#b03428';
const GREEN = '#2f7d52';
const AMBER = '#d97706';
const INK = '#33291a';

export class OverlayController implements OverlayApi {
  private stage: Konva.Stage | null = null;
  private bgLayer!: Konva.Layer;
  private world!: Konva.Layer;
  private photo!: Konva.Image;
  private content!: Konva.Group;
  private bgRect!: Konva.Rect;
  private pulseRings: Konva.Circle[] = [];
  private raf = 0;
  private ro: ResizeObserver | null = null;
  private container: HTMLDivElement | null = null;
  private view: View = { x: 40, y: 20, scale: 0.7 };
  private tool: ToolId = 'select';
  private drag: DragState | null = null;
  private mounted = false;

  attach(container: HTMLDivElement): void {
    if (this.mounted) return;
    this.mounted = true;
    this.container = container;
    const w = container.clientWidth || 900;
    const h = container.clientHeight || 700;

    this.stage = new Konva.Stage({ container, width: w, height: h });
    this.bgLayer = new Konva.Layer();
    this.world = new Konva.Layer();
    this.stage.add(this.bgLayer);
    this.stage.add(this.world);

    this.bgRect = new Konva.Rect({ x: 0, y: 0, width: w, height: h, fill: '#efe5cc', listening: false });
    this.bgLayer.add(this.bgRect);

    // 世界图幅边框 + 坐标注记
    const frame = new Konva.Group({ listening: false });
    const frameRect = new Konva.Rect({
      x: 0, y: 0, width: WORLD_W, height: WORLD_H,
      stroke: 'rgba(60,44,20,0.85)', strokeWidth: 2.5,
      fill: 'rgba(0,0,0,0.001)',
    });
    frame.add(frameRect);
    const corner = (x: number, y: number, txt: string, dx: number, dy: number) =>
      new Konva.Text({
        x: x + dx, y: y + dy, text: txt, fontSize: 15, fill: 'rgba(70,54,30,0.75)',
        fontStyle: 'bold', listening: false,
      });
    frame.add(corner(0, 0, '(0,0) 北', 10, 8));
    frame.add(corner(WORLD_W, 0, `(${WORLD_W},0)`, -96, 8));
    frame.add(corner(0, WORLD_H, '(0,1000)', 10, -26));
    frame.add(corner(WORLD_W, WORLD_H, `(${WORLD_W},${WORLD_H})`, -110, -26));
    this.world.add(frame);

    this.photo = new Konva.Image({
      image: document.createElement('canvas'),
      x: 0, y: 0, width: WORLD_W, height: WORLD_H, opacity: 0.6, listening: false,
    });
    this.world.add(this.photo);

    this.content = new Konva.Group();
    this.world.add(this.content);

    this.applyView();
    this.fitView();

    this.stage.on('wheel', (e) => {
      e.evt.preventDefault();
      const sp = this.pointer(e.evt as WheelEvent);
      const factor = e.evt.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.zoomAt(sp, factor);
    });
    this.stage.on('mousedown', (e) => this.onStageMouseDown(e));

    window.addEventListener('mousemove', this.onWinMove);
    window.addEventListener('mouseup', this.onWinUp);

    this.ro = new ResizeObserver(() => this.onResize());
    this.ro.observe(container);

    const tick = () => {
      const t = performance.now();
      if (this.pulseRings.length > 0) {
        for (const ring of this.pulseRings) {
          const base = (ring.getAttr('baseRadius') as number) ?? ring.radius();
          ring.radius(base * (1 + Math.sin(t / 360) * 0.055));
          ring.setAttr('strokeOpacity', 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t / 360)));
        }
        this.world.batchDraw();
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);

    overlayBridge.current = this;
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    window.removeEventListener('mousemove', this.onWinMove);
    window.removeEventListener('mouseup', this.onWinUp);
    overlayBridge.current = null;
    this.stage?.destroy();
    this.stage = null;
    this.mounted = false;
  }

  // ---------- 视图 ----------
  private onResize(): void {
    if (!this.stage || !this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.stage.size({ width: w, height: h });
    this.bgRect.size({ width: w, height: h });
    this.bgLayer.batchDraw();
  }

  fitView(): void {
    if (!this.stage) return;
    const w = this.stage.width();
    const h = this.stage.height();
    const scale = Math.min(w / WORLD_W, h / WORLD_H) * 0.96;
    this.view = {
      scale,
      x: (w - WORLD_W * scale) / 2,
      y: (h - WORLD_H * scale) / 2,
    };
    this.applyView();
  }

  focusWorld(p: Pt): void {
    if (!this.stage) return;
    const w = this.stage.width();
    const h = this.stage.height();
    const scale = Math.max(this.view.scale, Math.min(w / WORLD_W, h / WORLD_H) * 1.4);
    this.view = { scale, x: w / 2 - p.x * scale, y: h / 2 - p.y * scale };
    this.applyView();
  }

  zoomByCenter(factor: number): void {
    if (!this.stage) return;
    this.zoomAt({ x: this.stage.width() / 2, y: this.stage.height() / 2 }, factor);
  }

  worldAtScreen(sp: Pt): Pt {
    return screenToWorld(sp, this.view);
  }

  private zoomAt(sp: Pt, factor: number): void {
    const old = this.view.scale;
    const next = Math.max(0.2, Math.min(5, old * factor));
    const wx = (sp.x - this.view.x) / old;
    const wy = (sp.y - this.view.y) / old;
    this.view.scale = next;
    this.view.x = sp.x - wx * next;
    this.view.y = sp.y - wy * next;
    this.applyView();
  }

  private applyView(): void {
    if (!this.world) return;
    this.world.scaleX(this.view.scale);
    this.world.scaleY(this.view.scale);
    this.world.x(this.view.x);
    this.world.y(this.view.y);
    this.world.batchDraw();
  }

  async captureBoard(): Promise<string> {
    if (!this.stage) throw new Error('stage not ready');
    const prev = { ...this.view };
    this.fitView();
    this.bgLayer.batchDraw();
    this.world.batchDraw();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const url = this.stage.toDataURL({ pixelRatio: 2, mimeType: 'image/png' });
    this.view = prev;
    this.applyView();
    return url;
  }

  // ---------- 坐标 ----------
  private pointer(e: MouseEvent): Pt {
    const rect = this.stage!.container().getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  // ---------- 输入 ----------
  private onStageMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void {
    if (e.evt.button !== 0 || !this.stage) return;
    const sp = this.pointer(e.evt);
    const wp = screenToWorld(sp, this.view);
    if (this.tool === 'pan') {
      this.drag = { kind: 'pan', start: sp, view: { ...this.view } };
      this.setCursor('grabbing');
      return;
    }
    if (this.tool === 'ridge' || this.tool === 'trace') {
      const preview = new Konva.Line({
        points: [wp.x, wp.y, wp.x, wp.y],
        stroke: this.tool === 'ridge' ? RED : AMBER,
        strokeWidth: 4,
        dash: this.tool === 'trace' ? [12, 8] : undefined,
        lineCap: 'round',
        listening: false,
      });
      this.world.add(preview);
      this.drag = { kind: 'draw', tool: this.tool, points: [wp], preview };
      return;
    }
    if (this.tool === 'circle') {
      store.addManualMark(wp.x, wp.y);
      return;
    }
    if (this.tool === 'house') {
      store.addMarker('house', wp.x, wp.y);
      return;
    }
    if (this.tool === 'tree') {
      store.addMarker('tree', wp.x, wp.y);
      return;
    }
    // select：点到节点的事件已在节点处理器中 cancelBubble；到达这里视为空白平移
    this.drag = { kind: 'pan', start: sp, view: { ...this.view } };
    this.setCursor('grabbing');
  }

  private beginRidgeMove(id: string, e: MouseEvent): void {
    const sp = this.pointer(e);
    const wp = screenToWorld(sp, this.view);
    const ridge = store.project.ridges.find((r) => r.id === id);
    if (!ridge) return;
    store.selectRidge(id);
    this.drag = { kind: 'ridge-move', id, startWorld: wp, orig: ridge.points.map((p) => ({ ...p })) };
    this.setCursor('grabbing');
  }

  private beginVertexDrag(id: string, index: number, e: MouseEvent): void {
    store.selectRidge(id);
    this.drag = { kind: 'vertex', id, index };
    this.setCursor('grabbing');
  }

  private beginMarkerMove(id: string, e: MouseEvent): void {
    store.selectMarker(id);
    this.drag = { kind: 'marker', id };
    this.setCursor('grabbing');
  }

  private onWinMove = (e: MouseEvent): void => {
    const d = this.drag;
    if (!d || !this.stage) return;
    const sp = this.pointer(e);
    if (d.kind === 'pan') {
      this.view.x = d.view.x + (sp.x - d.start.x);
      this.view.y = d.view.y + (sp.y - d.start.y);
      this.applyView();
      return;
    }
    const wp = screenToWorld(sp, this.view);
    if (d.kind === 'ridge-move') {
      const dx = wp.x - d.startWorld.x;
      const dy = wp.y - d.startWorld.y;
      store.updateRidgePoints(d.id, translatePoints(d.orig, dx, dy));
      return;
    }
    if (d.kind === 'vertex') {
      const ridge = store.project.ridges.find((r) => r.id === d.id);
      if (!ridge) return;
      const pts = ridge.points.map((q, i) =>
        i === d.index
          ? { x: Math.max(-120, Math.min(WORLD_W + 120, wp.x)), y: Math.max(-120, Math.min(WORLD_H + 120, wp.y)) }
          : q,
      );
      store.updateRidgePoints(d.id, pts);
      return;
    }
    if (d.kind === 'marker') {
      store.moveMarker(d.id, wp.x, wp.y);
      return;
    }
    if (d.kind === 'draw') {
      const last = d.points[d.points.length - 1];
      if (Math.hypot(wp.x - last.x, wp.y - last.y) > 5) {
        d.points.push(wp);
        d.preview.points(d.points.flatMap((q) => [q.x, q.y]));
        this.world.batchDraw();
      }
    }
  };

  private onWinUp = (): void => {
    const d = this.drag;
    this.drag = null;
    this.updateCursor();
    if (!d) return;
    if (d.kind === 'draw') {
      d.preview.destroy();
      if (d.points.length >= 2 && polylineLength(d.points) > 24) {
        if (d.tool === 'ridge') store.addRidge(d.points);
        else store.addTrace(d.points);
      } else {
        store.pushToast('info', '线条太短：请按住左键拖出一条完整中线');
      }
      return;
    }
    if (d.kind === 'ridge-move' || d.kind === 'vertex' || d.kind === 'marker') {
      store.persist();
    }
  };

  private setCursor(c: string): void {
    if (this.stage) this.stage.container().style.cursor = c;
  }
  private updateCursor(): void {
    if (this.drag?.kind === 'pan') return this.setCursor('grabbing');
    if (this.tool === 'pan') return this.setCursor('grab');
    if (this.tool === 'select') return this.setCursor('default');
    this.setCursor('crosshair');
  }

  // ---------- 状态同步（内容整体重建，保证选择/状态/几何一致） ----------
  sync(p: Project, assets: Record<string, PhotoAsset>, ui: UiState): void {
    if (!this.stage || !this.content) return;
    this.tool = ui.tool;
    this.updateCursor();

    // 照片底图
    const asset = assets[p.photo.assetId];
    if (asset) {
      const img = loadImage(asset.correctedSrc, () => this.world?.batchDraw());
      if (this.photo.image() !== img) this.photo.image(img);
      this.photo.x(0);
      this.photo.y(0);
      this.photo.width(WORLD_W);
      this.photo.height(WORLD_H);
      this.photo.opacity(p.photo.opacity);
      this.photo.visible(p.settings.showPhoto);
    } else {
      this.photo.visible(false);
    }

    this.content.destroyChildren();
    this.pulseRings = [];
    const s = p.settings;
    const flat = (pts: Pt[]) => pts.flatMap((q) => [q.x, q.y]);
    const halo = {
      stroke: 'rgba(250,244,228,0.92)',
      strokeWidth: 1.7,
      lineJoin: 'round' as const,
    };

    // 区块填色
    if (s.showPlan) {
      for (const b of p.blocks) {
        const selected = ui.selectedBlockId === b.id;
        const line = new Konva.Line({
          points: flat(b.polygon),
          closed: true,
          fill: cropColor(b.crop, b.growth, p.season),
          opacity: 0.5,
          stroke: selected ? RED : 'rgba(70,54,30,0.55)',
          strokeWidth: selected ? 3.5 : 1.2,
        });
        line.on('mousedown', (e) => {
          e.cancelBubble = true;
          store.selectBlock(b.id);
        });
        this.content.add(line);
        if (s.showLabels) {
          const c = centroid(b.polygon);
          this.content.add(
            new Konva.Text({
              x: c.x - 70, y: c.y - 11, width: 140, align: 'center',
              text: CROP_META[b.crop].label, fontSize: 15, fontStyle: 'bold',
              fill: 'rgba(44,36,22,0.88)', ...halo, listening: false,
            }),
          );
        }
      }
    }

    // 照片判读线（证据层，不拦截鼠标）
    if (s.showTraces) {
      for (const t of p.traces) {
        const line = new Konva.Line({
          points: flat(t.points), stroke: AMBER, strokeWidth: 3.5,
          dash: [14, 9], lineCap: 'round', opacity: 0.95, listening: false,
        });
        this.content.add(line);
        const mid = t.points[Math.floor(t.points.length / 2)];
        if (mid && s.showLabels) {
          this.content.add(
            new Konva.Text({
              x: mid.x - 90, y: mid.y - 30, width: 180, align: 'center',
              text: '照片判读线', fontSize: 13, fontStyle: 'bold',
              fill: AMBER, ...halo, listening: false,
            }),
          );
        }
      }
    }

    // 推演田埂中线（带宽 + 中线 + 名称 + 选中节点）
    if (s.showPlan) {
      for (const r of p.ridges) {
        const selected = ui.selectedRidgeId === r.id;
        const band = new Konva.Line({
          points: flat(r.points),
          stroke: selected ? 'rgba(176,52,40,0.5)' : 'rgba(126,96,52,0.58)',
          strokeWidth: r.width,
          lineCap: 'round',
          lineJoin: 'round',
        });
        band.on('mousedown', (e) => {
          e.cancelBubble = true;
          this.beginRidgeMove(r.id, e.evt);
        });
        this.content.add(band);

        const center = new Konva.Line({
          points: flat(r.points),
          stroke: selected ? RED : INK,
          strokeWidth: selected ? 3.6 : 2.4,
          lineCap: 'round',
          lineJoin: 'round',
          dash: r.source === 'manual' ? [11, 7] : undefined,
        });
        center.on('mousedown', (e) => {
          e.cancelBubble = true;
          this.beginRidgeMove(r.id, e.evt);
        });
        this.content.add(center);

        if (s.showLabels || selected) {
          const mid = r.points[Math.floor(r.points.length / 2)] ?? r.points[0];
          if (mid) {
            this.content.add(
              new Konva.Text({
                x: mid.x - 110, y: mid.y - 34, width: 220, align: 'center',
                text: r.name, fontSize: selected ? 17 : 14,
                fontStyle: selected ? 'bold' : 'normal',
                fill: selected ? RED : 'rgba(44,36,22,0.92)', ...halo, listening: false,
              }),
            );
          }
        }

        if (selected) {
          r.points.forEach((pt, i) => {
            const h = new Konva.Circle({
              x: pt.x, y: pt.y, radius: 7.5,
              fill: '#fffdf4', stroke: RED, strokeWidth: 2.5,
            });
            h.on('mousedown', (e) => {
              e.cancelBubble = true;
              this.beginVertexDrag(r.id, i, e.evt);
            });
            this.content.add(h);
          });
        }
      }
    }

    // 农舍 / 树丛标记点
    if (s.showPlan) {
      for (const m of p.markers) {
        const selected = ui.selectedMarkerId === m.id;
        const grp = new Konva.Group({ x: m.x, y: m.y });
        if (selected) {
          grp.add(new Konva.Circle({ radius: 32, stroke: RED, strokeWidth: 2, dash: [7, 5], listening: false }));
        }
        if (m.kind === 'house') {
          grp.add(new Konva.Rect({ x: -15, y: -6, width: 30, height: 19, fill: '#e8ddc4', stroke: '#5b4636', strokeWidth: 1.6 }));
          grp.add(new Konva.Line({ points: [-21, -5, 0, -24, 21, -5], closed: true, fill: '#8c4a32', stroke: '#4a2c1e', strokeWidth: 1.4 }));
          grp.add(new Konva.Rect({ x: -3, y: 3, width: 7, height: 10, fill: '#5b4636' }));
        } else {
          grp.add(new Konva.Circle({ x: -8, y: 2, radius: 12, fill: '#4f6b3a', stroke: '#33451f', strokeWidth: 1.2 }));
          grp.add(new Konva.Circle({ x: 8, y: 0, radius: 13, fill: '#5d7a44', stroke: '#33451f', strokeWidth: 1.2 }));
          grp.add(new Konva.Circle({ x: 0, y: -8, radius: 11, fill: '#6b8a4e', stroke: '#33451f', strokeWidth: 1.2 }));
        }
        grp.add(
          new Konva.Text({
            x: -80, y: 24, width: 160, align: 'center', text: m.name,
            fontSize: 14, fontStyle: 'bold', fill: '#2c2416', ...halo, listening: false,
          }),
        );
        grp.on('mousedown', (e) => {
          e.cancelBubble = true;
          this.beginMarkerMove(m.id, e.evt);
        });
        this.content.add(grp);
      }
    }

    // 修正圈 + 说明标签
    for (const mk of p.marks) {
      const color = mk.status === 'resolved' ? GREEN : RED;
      const grp = new Konva.Group({ x: mk.x, y: mk.y });
      const ring = new Konva.Circle({
        radius: mk.radius, stroke: color, strokeWidth: 4.5,
        fill: color, fillOpacity: 0.08,
      });
      ring.setAttr('baseRadius', mk.radius);
      ring.on('mousedown', (e) => {
        e.cancelBubble = true;
        store.selectMark(mk.id);
      });
      grp.add(ring);
      if (mk.status === 'open') this.pulseRings.push(ring);

      if (mk.status === 'resolved') {
        grp.add(new Konva.Text({
          x: -12, y: -19, text: '✓', fontSize: 30, fontStyle: 'bold', fill: GREEN, listening: false,
        }));
      } else {
        grp.add(new Konva.Circle({ radius: 5, fill: color, listening: false }));
      }

      const baseName = mk.title.replace(' · 位置偏差', '');
      const label =
        mk.status === 'resolved'
          ? mk.deltaMeters > 0.1
            ? `${baseName} 已修正 · 残差 ${mk.deltaMeters.toFixed(1)}m`
            : `${mk.title} 已修正`
          : mk.deltaMeters > 0.1
            ? `${baseName}  偏北 ${mk.deltaMeters.toFixed(1)}m`
            : mk.title;
      const tw = [...label].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 17 : 9.5), 0) + 26;
      const tagY = -mk.radius - 46;
      grp.add(
        new Konva.Rect({ x: -tw / 2, y: tagY, width: tw, height: 32, cornerRadius: 7, fill: color, listening: false }),
      );
      grp.add(
        new Konva.Text({
          x: -tw / 2 + 13, y: tagY + 7, text: label, fontSize: 16, fontStyle: 'bold',
          fill: '#fbf5e6', listening: false,
        }),
      );
      grp.on('mousedown', (e) => {
        e.cancelBubble = true;
        store.selectMark(mk.id);
      });
      this.content.add(grp);
    }

    this.world.batchDraw();
  }
}

export const overlayController = new OverlayController();

export default function OverlayStage() {
  let host: HTMLDivElement | undefined;

  onMount(() => {
    if (host) overlayController.attach(host);
    overlayController.sync(store.project, store.assets, store.ui);
  });

  createEffect(() => {
    // 显式读取响应式状态，保证任何文档/界面变化都重绘并重新比对
    const p = store.project;
    const a = store.assets;
    const u = store.ui;
    reconcileAnalysis();
    overlayController.sync(p, a, u);
  });

  onCleanup(() => overlayController.destroy());

  return <div ref={host} class="konva-host" aria-label="叠加比对画布" />;
}
