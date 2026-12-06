// 全局工作区 store：工程文档、照片资产、比对版本、界面状态与全部动作
import { createStore } from 'solid-js/store';
import { produce } from 'solid-js/store';
import type {
  Block,
  CompareVersion,
  CorrectionRecord,
  CorrectionMark,
  CropId,
  MapMarker,
  PhotoAsset,
  Pt,
  Project,
  Quad,
  Season,
  Toast,
  ToolId,
} from './types';
import { WORLD_W, WORLD_H, uid } from './types';
import {
  buildDemoAssets,
  buildDemoProject,
  R3_PHOTO_SHIFT,
} from './lib/demoLayout';
import { analyzeProject } from './lib/geometry';
import { perspectiveWarp, canvasToJpegDataURL, readFileAsDataURL, loadImageElement } from './lib/perspective';
import { kvGet, kvSet } from './lib/db';
import { overlayBridge } from './lib/overlayBridge';

const DB_KEY = 'longzheng-workspace-v1';

export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export interface UiState {
  tool: ToolId;
  rightTab: 'records' | 'objects' | 'versions';
  selectedRidgeId: string | null;
  selectedMarkId: string | null;
  selectedMarkerId: string | null;
  selectedBlockId: string | null;
  selectedRecordId: string | null;
  toasts: Toast[];
  boardBusy: boolean;
  bootReady: boolean;
}

interface PersistedWorkspace {
  project: Project;
  assets: Record<string, PhotoAsset>;
  versions: CompareVersion[];
}

function buildSeed(): PersistedWorkspace {
  const assets = buildDemoAssets();
  const project = buildDemoProject({
    era: '1962年',
    season: '春耕',
    assetId: 'asset-demo-1962',
    shiftR3: R3_PHOTO_SHIFT,
    seed: 196204,
    withOpenDeviation: true,
    asset: assets['asset-demo-1962'],
    title: '1962年春耕 · 溪南村南畈田块全景比对',
  });
  const p1958 = buildDemoProject({
    era: '1958年',
    season: '夏耘',
    assetId: 'asset-demo-1958',
    shiftR3: 0,
    seed: 195807,
    withOpenDeviation: false,
    asset: assets['asset-demo-1958'],
    title: '1958年夏耘 · 溪南村南畈田块全景比对（地方志基线归档）',
  });
  const now = Date.now();
  const versions: CompareVersion[] = [
    {
      id: 'ver-seed-1962-spring',
      era: '1962年',
      season: '春耕',
      note: '1962 春耕初始比对稿：第三条田埂偏差待修正（载入可重置演示）',
      savedAt: now - 1000 * 60 * 60 * 26,
      snapshot: clone(project),
    },
    {
      id: 'ver-seed-1958-summer',
      era: '1958年',
      season: '夏耘',
      note: '地方志基线归档：第三条田埂已经航片与踏勘核对，偏差圈留存',
      savedAt: now - 1000 * 60 * 60 * 24 * 12,
      snapshot: clone(p1958),
    },
  ];
  return { project, assets, versions };
}

const seed = buildSeed();

const [project, setProject] = createStore<Project>(seed.project);
const [assets, setAssets] = createStore<Record<string, PhotoAsset>>(seed.assets);
const [versions, setVersions] = createStore<CompareVersion[]>(seed.versions);
const [ui, setUi] = createStore<UiState>({
  tool: 'select',
  rightTab: 'records',
  selectedRidgeId: null,
  selectedMarkId: 'mark-seed-r3',
  selectedMarkerId: null,
  selectedBlockId: null,
  selectedRecordId: 'rec-seed-r3',
  toasts: [],
  boardBusy: false,
  bootReady: false,
});

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void kvSet(DB_KEY, { project: clone(project), assets: clone(assets), versions: clone(versions) } as PersistedWorkspace).catch(() => {
      /* 存储配额/不可用时静默：本次会话仍可正常使用 */
    });
  }, 600);
}

function pushToast(kind: Toast['kind'], text: string): void {
  const id = Date.now() + Math.floor(Math.random() * 1000);
  setUi('toasts', (list) => [...list, { id, kind, text }]);
  setTimeout(() => {
    setUi('toasts', (list) => list.filter((t) => t.id !== id));
  }, 3800);
}

// ---------- 启动水合 ----------
async function bootstrap(): Promise<void> {
  const saved = await kvGet<PersistedWorkspace>(DB_KEY);
  if (saved && saved.project && saved.assets) {
    setProject(saved.project);
    setAssets(saved.assets);
    if (Array.isArray(saved.versions)) setVersions(saved.versions);
  } else {
    scheduleSave();
  }
  setUi('bootReady', true);
}

// ---------- 选择 / 工具 ----------
function setTool(tool: ToolId): void {
  setUi('tool', tool);
  if (tool === 'circle' || tool === 'house' || tool === 'tree' || tool === 'ridge' || tool === 'trace') {
    setUi('selectedRidgeId', null);
    setUi('selectedMarkId', null);
    setUi('selectedMarkerId', null);
  }
}
function selectRidge(id: string | null): void {
  setUi('selectedRidgeId', id);
  if (id) setUi('rightTab', 'objects');
}
function selectMark(id: string | null): void {
  setUi('selectedMarkId', id);
  const rec = id ? project.records.find((r) => r.markId === id) : undefined;
  setUi('selectedRecordId', rec?.id ?? null);
  if (id) setUi('rightTab', 'records');
}
function selectMarker(id: string | null): void {
  setUi('selectedMarkerId', id);
  if (id) setUi('rightTab', 'objects');
}
function selectBlock(id: string | null): void {
  setUi('selectedBlockId', id);
  if (id) setUi('rightTab', 'objects');
}
function setRightTab(tab: UiState['rightTab']): void {
  setUi('rightTab', tab);
}

// ---------- 照片导入与透视校正 ----------
function setDraftCorners(corners: Quad): void {
  setProject('photo', 'corners', clone(corners));
}
function resetDraftCorners(): void {
  const asset = assets[project.photo.assetId];
  if (asset) setProject('photo', 'corners', clone(asset.corners));
}

async function applyCorrection(): Promise<void> {
  const asset = assets[project.photo.assetId];
  if (!asset) {
    pushToast('error', '未找到当前照片资产');
    return;
  }
  try {
    const img = await loadImageElement(asset.rawSrc);
    const corrected = perspectiveWarp(
      img,
      asset.rawWidth,
      asset.rawHeight,
      project.photo.corners,
      WORLD_W,
      WORLD_H,
    );
    const correctedSrc = canvasToJpegDataURL(corrected, 0.82);
    setAssets(asset.id, { ...asset, correctedSrc });
    setProject('photo', 'appliedCorners', clone(project.photo.corners));
    setProject('photo', 'correctionApplied', true);
    pushToast('success', '透视校正已应用：倾斜田埂已拉正，校正底图送入叠加窗');
    scheduleSave();
  } catch {
    pushToast('error', '透视校正失败，请检查照片文件');
  }
}

async function importPhoto(file: File): Promise<void> {
  try {
    const dataUrl = await readFileAsDataURL(file);
    const img = await loadImageElement(dataUrl);
    const id = uid('asset-user');
    const corners: Quad = [
      { x: 0, y: 0 },
      { x: img.naturalWidth, y: 0 },
      { x: img.naturalWidth, y: img.naturalHeight },
      { x: 0, y: img.naturalHeight },
    ];
    const corrected = perspectiveWarp(
      img,
      img.naturalWidth,
      img.naturalHeight,
      corners,
      WORLD_W,
      WORLD_H,
    );
    const asset: PhotoAsset = {
      id,
      rawSrc: dataUrl,
      correctedSrc: canvasToJpegDataURL(corrected, 0.85),
      rawWidth: img.naturalWidth,
      rawHeight: img.naturalHeight,
      label: file.name,
      corners,
    };
    setAssets(produce((d) => void (d[id] = asset)));
    setProject(
      produce((d) => {
        d.photo.assetId = id;
        d.photo.corners = clone(corners);
        d.photo.appliedCorners = clone(corners);
        d.photo.correctionApplied = true;
      }),
    );
    setTool('select');
    pushToast('success', `已导入《${file.name}》：请在左侧拖动四角对齐田块边界后应用校正`);
    scheduleSave();
  } catch {
    pushToast('error', '照片导入失败，仅支持浏览器可解码的图片文件');
  }
}

function loadDemoWorkspace(): void {
  const fresh = buildSeed();
  setAssets(fresh.assets);
  setProject(fresh.project);
  setVersions(fresh.versions);
  setUi({
    tool: 'select',
    rightTab: 'records',
    selectedRidgeId: null,
    selectedMarkId: 'mark-seed-r3',
    selectedMarkerId: null,
    selectedBlockId: null,
    selectedRecordId: 'rec-seed-r3',
    toasts: ui.toasts,
    boardBusy: false,
    bootReady: true,
  });
  overlayBridge.current?.fitView();
  pushToast('info', '已恢复内置 1962 年春耕示例工程');
  scheduleSave();
}

function setPhotoOpacity(v: number): void {
  setProject('photo', 'opacity', v);
}
function setTolerance(v: number): void {
  setProject('settings', 'tolerance', v);
}
function toggleSetting(key: keyof Project['settings']): void {
  if (key === 'tolerance') return;
  setProject('settings', key, (v: boolean) => !v);
}

// ---------- 田埂中线 ----------
function addRidge(points: Pt[]): string {
  const id = uid('ridge');
  const ridge = {
    id,
    name: `手绘田埂中线 ${project.ridges.filter((r) => r.source === 'manual').length + 1}`,
    points,
    width: 12,
    source: 'manual' as const,
  };
  setProject(produce((d) => void d.ridges.push(ridge)));
  setUi('selectedRidgeId', id);
  setUi('tool', 'select');
  setUi('rightTab', 'objects');
  pushToast('success', '田埂中线已绘制，可在右侧调整宽度或拖动节点修正');
  scheduleSave();
  return id;
}

function updateRidgePoints(id: string, points: Pt[]): void {
  setProject(
    produce((d) => {
      const r = d.ridges.find((x) => x.id === id);
      if (r) r.points = points;
    }),
  );
}

function setRidgeWidth(id: string, width: number): void {
  setProject(
    produce((d) => {
      const r = d.ridges.find((x) => x.id === id);
      if (r) r.width = width;
    }),
  );
  scheduleSave();
}

function setRidgeName(id: string, name: string): void {
  setProject(
    produce((d) => {
      const r = d.ridges.find((x) => x.id === id);
      if (r) r.name = name;
    }),
  );
  scheduleSave();
}

function removeRidge(id: string): void {
  setProject(
    produce((d) => {
      d.ridges = d.ridges.filter((r) => r.id !== id);
      const markIds = d.marks.filter((m) => m.ridgeId === id).map((m) => m.id);
      d.marks = d.marks.filter((m) => m.ridgeId !== id);
      d.records = d.records.filter((r) => !markIds.includes(r.markId));
      d.traces = d.traces.map((t) => (t.ridgeId === id ? { ...t, ridgeId: null } : t));
    }),
  );
  setUi('selectedRidgeId', null);
  pushToast('info', '田埂中线及其自动偏差标注已删除');
  scheduleSave();
}

function snapRidgeToTrace(ridgeId: string): void {
  const trace = project.traces.find((t) => t.ridgeId === ridgeId);
  if (!trace) {
    pushToast('error', '该田埂没有配对的照片判读线');
    return;
  }
  updateRidgePoints(ridgeId, clone(trace.points));
  pushToast('success', '中线已吸附到照片判读线，正在重新比对…');
  scheduleSave();
}

// ---------- 照片判读线 ----------
function addTrace(points: Pt[]): string {
  const id = uid('trace');
  // 自动配对最近的田埂中线（按中点距离）
  const mid = points[Math.floor(points.length / 2)];
  let best: string | null = null;
  let bestD = Infinity;
  for (const r of project.ridges) {
    const rm = r.points[Math.floor(r.points.length / 2)] ?? r.points[0];
    const d = Math.hypot(rm.x - mid.x, rm.y - mid.y);
    if (d < bestD) {
      bestD = d;
      best = r.id;
    }
  }
  const trace = {
    id,
    ridgeId: bestD < 260 ? best : null,
    name: `照片判读线 ${project.traces.length + 1}`,
    points,
  };
  setProject(produce((d) => void d.traces.push(trace)));
  setUi('tool', 'select');
  pushToast(
    bestD < 260 ? 'success' : 'info',
    bestD < 260 ? '照片判读线已绘制并自动配对最近田埂' : '判读线已绘制，可在右侧“地物”页手动配对田埂',
  );
  scheduleSave();
  return id;
}

function setTracePairing(traceId: string, ridgeId: string | null): void {
  setProject(
    produce((d) => {
      const t = d.traces.find((x) => x.id === traceId);
      if (t) t.ridgeId = ridgeId;
    }),
  );
  scheduleSave();
}

function removeTrace(id: string): void {
  setProject(produce((d) => void (d.traces = d.traces.filter((t) => t.id !== id))));
  scheduleSave();
}

// ---------- 农舍 / 树丛标记 ----------
function addMarker(kind: MapMarker['kind'], x: number, y: number): string {
  const id = uid('mk');
  const count = project.markers.filter((m) => m.kind === kind).length + 1;
  const marker: MapMarker = {
    id,
    kind,
    name: kind === 'house' ? `农舍·新增${count}` : `树丛·新增${count}`,
    x: Math.round(x),
    y: Math.round(y),
  };
  setProject(produce((d) => void d.markers.push(marker)));
  setUi('selectedMarkerId', id);
  setUi('tool', 'select');
  setUi('rightTab', 'objects');
  pushToast('success', kind === 'house' ? '农舍标记点已定位，可拖动调整' : '树丛标记点已定位，可拖动调整');
  scheduleSave();
  return id;
}

function moveMarker(id: string, x: number, y: number): void {
  setProject(
    produce((d) => {
      const m = d.markers.find((k) => k.id === id);
      if (m) {
        m.x = Math.round(x);
        m.y = Math.round(y);
      }
    }),
  );
}

function setMarkerName(id: string, name: string): void {
  setProject(produce((d) => { const m = d.markers.find((k) => k.id === id); if (m) m.name = name; }));
  scheduleSave();
}

function removeMarker(id: string): void {
  setProject(produce((d) => void (d.markers = d.markers.filter((m) => m.id !== id))));
  setUi('selectedMarkerId', null);
  scheduleSave();
}

// ---------- 区块作物 ----------
function setBlockCrop(id: string, crop: CropId): void {
  setProject(produce((d) => { const b = d.blocks.find((x) => x.id === id); if (b) b.crop = crop; }));
  scheduleSave();
}
function setBlockGrowth(id: string, growth: number): void {
  setProject(produce((d) => { const b = d.blocks.find((x) => x.id === id); if (b) b.growth = growth; }));
  // 拖动长势滑块时不立即写盘
}
function setBlockName(id: string, name: string): void {
  setProject(produce((d) => { const b = d.blocks.find((x) => x.id === id); if (b) b.name = name; }));
  scheduleSave();
}

// ---------- 修正圈与记录 ----------
function addManualMark(x: number, y: number): string {
  const markId = uid('mark');
  const recId = uid('rec');
  const mark: CorrectionMark = {
    id: markId,
    source: 'manual',
    status: 'open',
    x: Math.round(x),
    y: Math.round(y),
    radius: 36,
    deltaMeters: 0,
    title: '手动修正圈',
  };
  const rec: CorrectionRecord = {
    id: recId,
    markId,
    source: 'manual',
    status: 'open',
    title: '手动偏差标注',
    note: '',
    deltaMeters: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  setProject(produce((d) => { d.marks.push(mark); d.records.push(rec); }));
  setUi('selectedMarkId', markId);
  setUi('selectedRecordId', recId);
  setUi('rightTab', 'records');
  setUi('tool', 'select');
  pushToast('info', '已在偏差处画修正圈，请在右侧填写比对说明');
  scheduleSave();
  return markId;
}

function updateRecordNote(id: string, note: string): void {
  setProject(
    produce((d) => {
      const r = d.records.find((x) => x.id === id);
      if (r) {
        r.note = note;
        r.updatedAt = Date.now();
      }
    }),
  );
}

function toggleRecordStatus(id: string): void {
  const rec = project.records.find((r) => r.id === id);
  if (!rec || rec.source === 'auto') return; // 自动偏差状态由几何比对驱动
  const next = rec.status === 'open' ? 'resolved' : 'open';
  setProject(
    produce((d) => {
      const r = d.records.find((x) => x.id === id);
      if (r) r.status = next;
      const m = d.marks.find((x) => x.id === r?.markId);
      if (m) m.status = next;
    }),
  );
  scheduleSave();
}

function removeRecord(id: string): void {
  const rec = project.records.find((r) => r.id === id);
  setProject(
    produce((d) => {
      d.records = d.records.filter((r) => r.id !== id);
      if (rec) d.marks = d.marks.filter((m) => m.id !== rec.markId);
    }),
  );
  if (ui.selectedRecordId === id) setUi('selectedRecordId', null);
  scheduleSave();
}

function focusMark(id: string): void {
  const m = project.marks.find((x) => x.id === id);
  if (m) {
    selectMark(id);
    overlayBridge.current?.focusWorld({ x: m.x, y: m.y });
  }
}

// ---------- 比对调和：几何变化 → 偏差圈/记录状态 ----------
export function reconcileAnalysis(): void {
  const devs = analyzeProject(project);
  let mutated = false;
  for (const d of devs) {
    const mark = project.marks.find((m) => m.source === 'auto' && m.ridgeId === d.ridgeId);
    const rec = mark ? project.records.find((r) => r.markId === mark.id) : undefined;
    if (d.resolved) {
      if (mark && mark.status !== 'resolved') {
        setProject(
          produce((dr) => {
            const m = dr.marks.find((x) => x.id === mark.id);
            if (m) {
              m.status = 'resolved';
              m.radius = Math.max(30, d.maxDist / 2 + 22);
              m.deltaMeters = d.deltaMeters;
            }
            const r = dr.records.find((x) => x.id === rec?.id);
            if (r) {
              r.status = 'resolved';
              r.deltaMeters = d.deltaMeters;
              r.updatedAt = Date.now();
            }
          }),
        );
        mutated = true;
        if (rec && rec.status === 'open') {
          pushToast('success', `「${d.ridgeName}」中线已与照片证据吻合，红色偏差提示消除`);
        }
      }
      continue;
    }
    const cx = (d.planPoint.x + d.photoPoint.x) / 2;
    const cy = (d.planPoint.y + d.photoPoint.y) / 2;
    const radius = Math.max(34, d.maxDist / 2 + 24);
    if (!mark) {
      const markId = uid('mark');
      const recId = uid('rec');
      const nm: CorrectionMark = {
        id: markId,
        source: 'auto',
        status: 'open',
        ridgeId: d.ridgeId,
        x: cx,
        y: cy,
        radius,
        deltaMeters: d.deltaMeters,
        title: `${d.ridgeName} · 位置偏差`,
      };
      const nr: CorrectionRecord = {
        id: recId,
        markId,
        source: 'auto',
        status: 'open',
        title: `${d.ridgeName}：照片线位偏差`,
        note: `比对引擎检出 ${d.ridgeName} 中线与照片判读线最大偏差约 ${d.deltaMeters.toFixed(1)} m（阈值 ${(project.settings.tolerance * 0.5).toFixed(1)} m）。请拖动中线节点或整条中线与照片田埂对齐，或使用“吸附到照片判读线”。`,
        deltaMeters: d.deltaMeters,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setProject(produce((dr) => { dr.marks.push(nm); dr.records.push(nr); }));
      mutated = true;
      pushToast('error', `检出新偏差：${d.ridgeName} 约 ${d.deltaMeters.toFixed(1)} m`);
    } else {
      const needUpdate =
        mark.status !== 'open' ||
        Math.abs(mark.x - cx) > 0.6 ||
        Math.abs(mark.y - cy) > 0.6 ||
        Math.abs(mark.radius - radius) > 0.6 ||
        Math.abs(mark.deltaMeters - d.deltaMeters) > 0.05;
      if (needUpdate) {
        setProject(
          produce((dr) => {
            const m = dr.marks.find((x) => x.id === mark.id);
            if (m) {
              m.status = 'open';
              m.x = cx;
              m.y = cy;
              m.radius = radius;
              m.deltaMeters = d.deltaMeters;
              m.title = `${d.ridgeName} · 位置偏差`;
            }
            const r = dr.records.find((x) => x.id === rec?.id);
            if (r) {
              r.status = 'open';
              r.deltaMeters = d.deltaMeters;
              r.updatedAt = Date.now();
            }
          }),
        );
        mutated = true;
      }
    }
  }
  if (mutated) scheduleSave();
}

// ---------- 版本 ----------
function saveVersion(era: string, season: Season, note: string): CompareVersion {
  const v: CompareVersion = {
    id: uid('ver'),
    era: era.trim() || project.era,
    season,
    note: note.trim(),
    savedAt: Date.now(),
    snapshot: clone(project),
  };
  setVersions(produce((d) => void d.unshift(v)));
  pushToast('success', `已按年代/季节存为版本「${v.era} · ${v.season}」`);
  scheduleSave();
  return v;
}

function loadVersion(id: string): void {
  const v = versions.find((x) => x.id === id);
  if (!v) return;
  setProject(clone(v.snapshot));
  setUi({
    tool: 'select',
    rightTab: 'records',
    selectedRidgeId: null,
    selectedMarkId: null,
    selectedMarkerId: null,
    selectedBlockId: null,
    selectedRecordId: null,
    toasts: ui.toasts,
    boardBusy: ui.boardBusy,
    bootReady: true,
  });
  overlayBridge.current?.fitView();
  pushToast('info', `已载入版本「${v.era} · ${v.season}」`);
  scheduleSave();
}

function deleteVersion(id: string): void {
  setVersions((list) => list.filter((v) => v.id !== id));
  pushToast('info', '版本已删除');
  scheduleSave();
}

function setBoardBusy(b: boolean): void {
  setUi('boardBusy', b);
}

export const store = {
  project,
  assets,
  versions,
  ui,
  bootstrap,
  pushToast,
  // ui
  setTool,
  setRightTab,
  selectRidge,
  selectMark,
  selectMarker,
  selectBlock,
  // photo
  setDraftCorners,
  resetDraftCorners,
  applyCorrection,
  importPhoto,
  loadDemoWorkspace,
  setPhotoOpacity,
  setTolerance,
  toggleSetting,
  // ridges
  addRidge,
  updateRidgePoints,
  setRidgeWidth,
  setRidgeName,
  removeRidge,
  snapRidgeToTrace,
  // traces
  addTrace,
  setTracePairing,
  removeTrace,
  // markers
  addMarker,
  moveMarker,
  setMarkerName,
  removeMarker,
  // blocks
  setBlockCrop,
  setBlockGrowth,
  setBlockName,
  // marks / records
  addManualMark,
  updateRecordNote,
  toggleRecordStatus,
  removeRecord,
  focusMark,
  // versions
  saveVersion,
  loadVersion,
  deleteVersion,
  setBoardBusy,
  persist: scheduleSave,
};

export type Store = typeof store;
export type { Block };
