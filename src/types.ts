// 垄证 —— 领域数据模型与常量
// 统一世界坐标系：1400 x 1000（单位为“图上单位”，1 单位 = 0.5 m 实地距离）

export const WORLD_W = 1400;
export const WORLD_H = 1000;
export const METERS_PER_UNIT = 0.5;

export type Season = '春耕' | '夏耘' | '秋收' | '冬藏';
export const SEASONS: Season[] = ['春耕', '夏耘', '秋收', '冬藏'];

export type ToolId =
  | 'select'
  | 'pan'
  | 'ridge' // 手画田埂中线
  | 'trace' // 沿照片画判读线（照片证据）
  | 'house' // 农舍标记点
  | 'tree' // 树丛标记点
  | 'circle'; // 修正圈

export interface Pt {
  x: number;
  y: number;
}

/** 透视校正四角（坐标基于照片原始像素，顺序：左上、右上、右下、左下） */
export type Quad = [Pt, Pt, Pt, Pt];

export interface PhotoAsset {
  id: string;
  rawSrc: string; // 原始（翻拍）照片 dataURL
  correctedSrc: string; // 透视校正后、映射到世界图幅的照片 dataURL
  rawWidth: number;
  rawHeight: number;
  label: string;
  /** 生成/导入时的透视四角（原始像素坐标） */
  corners: Quad;
}

export interface PhotoState {
  assetId: string;
  /** 校正窗中正在编辑 / 已应用的四角（原始像素坐标） */
  corners: Quad;
  appliedCorners: Quad;
  opacity: number; // 0..1 照片叠加不透明度
  correctionApplied: boolean;
}

/** 田埂中线（可拖动编辑，width 为田埂带宽，世界单位） */
export interface Ridge {
  id: string;
  name: string;
  points: Pt[];
  width: number;
  source: 'gazetteer' | 'manual'; // 地方志推演 / 手绘
  locked?: boolean;
}

/** 照片判读线：从老照片中量出的田埂证据，通过 ridgeId 与推演中线配对 */
export interface PhotoTrace {
  id: string;
  ridgeId: string | null;
  name: string;
  points: Pt[];
}

export type CropId =
  | 'wheat' // 冬小麦（春耕青绿）
  | 'paddy' // 水田（蓄水）
  | 'rapeseed' // 油菜（黄花）
  | 'vetch' // 紫云英绿肥
  | 'fallow' // 休耕裸地
  | 'rice'; // 水稻（夏秋）

export interface Block {
  id: string;
  name: string;
  polygon: Pt[];
  crop: CropId;
  growth: number; // 0..1 长势/郁闭度，影响填色深浅
}

export type MarkerKind = 'house' | 'tree';

export interface MapMarker {
  id: string;
  kind: MarkerKind;
  name: string;
  x: number;
  y: number;
}

export type MarkStatus = 'open' | 'resolved';
export type MarkSource = 'auto' | 'manual';

/** 修正圈（偏差标注） */
export interface CorrectionMark {
  id: string;
  source: MarkSource;
  status: MarkStatus;
  /** 自动偏差对应的田埂 id */
  ridgeId?: string;
  x: number;
  y: number;
  radius: number;
  deltaMeters: number;
  title: string;
}

/** 右侧修正记录 */
export interface CorrectionRecord {
  id: string;
  markId: string;
  source: MarkSource;
  status: MarkStatus;
  title: string;
  note: string;
  deltaMeters: number;
  createdAt: number;
  updatedAt: number;
}

export interface ViewSettings {
  tolerance: number; // 偏差判定阈值（世界单位）
  showPhoto: boolean;
  showPlan: boolean;
  showTraces: boolean;
  showLabels: boolean;
  showLegend: boolean;
}

/** 一个可保存的比对版本（年代 + 季节 + 完整工作快照） */
export interface CompareVersion {
  id: string;
  era: string; // 年代，如 “1962年”
  season: Season;
  note: string;
  savedAt: number;
  snapshot: Project;
}

export interface Project {
  id: string;
  title: string;
  era: string;
  season: Season;
  site: string; // 地点描述
  photo: PhotoState;
  ridges: Ridge[];
  traces: PhotoTrace[];
  blocks: Block[];
  markers: MapMarker[];
  marks: CorrectionMark[];
  records: CorrectionRecord[];
  settings: ViewSettings;
  updatedAt: number;
}

export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  text: string;
}

export const CROP_META: Record<
  CropId,
  { label: string; color: string; seasonal: Partial<Record<Season, string>> }
> = {
  wheat: { label: '冬小麦', color: '#7d9b4e', seasonal: { 春耕: '#86a856', 夏耘: '#6f8f43' } },
  paddy: { label: '蓄水水田', color: '#8fb3c4', seasonal: { 春耕: '#93b6c6', 夏耘: '#7fa86a' } },
  rapeseed: { label: '油菜', color: '#d8b53f', seasonal: { 春耕: '#d9b63e' } },
  vetch: { label: '紫云英绿肥', color: '#8d7fb8', seasonal: { 春耕: '#9a8cc4' } },
  fallow: { label: '休耕旱地', color: '#c3a878', seasonal: { 冬藏: '#b89a68', 秋收: '#c9b184' } },
  rice: { label: '水稻', color: '#b7a24c', seasonal: { 夏耘: '#7fa85a', 秋收: '#c9a24b' } },
};

export function cropColor(crop: CropId, growth: number, season: Season): string {
  const meta = CROP_META[crop];
  const base = meta.seasonal[season] ?? meta.color;
  // growth 0.35..1 映射到明度微调：长势越好颜色越饱和深润
  const g = Math.max(0, Math.min(1, growth));
  return shadeHex(base, -18 + g * 26);
}

export function shadeHex(hex: string, amt: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt >= 0) {
    r += (255 - r) * (amt / 100);
    g += (255 - g) * (amt / 100);
    b += (255 - b) * (amt / 100);
  } else {
    r *= 1 + amt / 100;
    g *= 1 + amt / 100;
    b *= 1 + amt / 100;
  }
  const to = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export const uid = (p = 'id'): string =>
  `${p}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
