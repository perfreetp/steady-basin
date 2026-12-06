// 示例工程的空间布局：地方志推演平面 + 老照片判读证据
// 所有坐标均在统一世界坐标系 (1400 x 1000) 内，北朝上（y 减小方向为北）
import type {
  Block,
  CorrectionMark,
  CorrectionRecord,
  MapMarker,
  PhotoAsset,
  PhotoTrace,
  Project,
  Ridge,
  Season,
} from '../types';
import { WORLD_W, WORLD_H, uid, cropColor } from '../types';
import { wavyHorizontal } from './geometry';
import { buildDemoPhotoAsset } from './demoPhoto';

/** 村南五条东西向田埂的推演线位（y，北→南）；第三条即脚本中的偏差埂 */
export const PLAN_RIDGE_YS = [330, 455, 590, 720, 855];
export const RIDGE_NAMES = [
  '村南第一条田埂',
  '村南第二条田埂',
  '村南第三条田埂',
  '村南第四条田埂',
  '村南第五条田埂',
];
export const FIELD_TOP = 286;
export const FIELD_BOTTOM = 948;
export const COL_XS = [92, 252, 522, 802, 1082, 1308];

/** 1962 照片中第三条田埂相对推演北偏的图上单位（≈ 27.5 m） */
export const R3_PHOTO_SHIFT = 55;
export const METERS_PER_UNIT = 0.5;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildPlanRidges(): Ridge[] {
  return PLAN_RIDGE_YS.map((y, i) => ({
    id: `ridge-r${i + 1}`,
    name: RIDGE_NAMES[i],
    points: wavyHorizontal(y, COL_XS[0], COL_XS[COL_XS.length - 1], i + 1, 8),
    width: i === 2 ? 15 : 12,
    source: 'gazetteer' as const,
  }));
}

/** 照片判读线：前四条/第五条与推演一致，第三条按老照片实际位置北移 */
export function buildPhotoTraces(shiftR3 = R3_PHOTO_SHIFT): PhotoTrace[] {
  return PLAN_RIDGE_YS.map((y, i) => {
    const isR3 = i === 2;
    const ty = isR3 ? y - shiftR3 : y;
    return {
      id: `trace-t${i + 1}`,
      ridgeId: `ridge-r${i + 1}`,
      name: `${RIDGE_NAMES[i]}·照片判读`,
      points: wavyHorizontal(ty, COL_XS[0], COL_XS[COL_XS.length - 1], i + 1, 8),
    };
  });
}

const SPRING_CROPS: Block['crop'][] = [
  'wheat', 'wheat', 'paddy', 'rapeseed', 'wheat',
  'vetch', 'wheat', 'paddy', 'wheat', 'fallow',
  'rapeseed', 'wheat', 'paddy', 'wheat', 'vetch',
  'wheat', 'paddy', 'wheat', 'rapeseed', 'wheat',
  'fallow', 'wheat', 'paddy', 'wheat', 'wheat',
  'wheat', 'rapeseed', 'wheat', 'paddy', 'vetch',
];

export function buildBlocks(season: Season = '春耕', seed = 7): Block[] {
  const rnd = mulberry32(seed);
  const rowYs = [FIELD_TOP, ...PLAN_RIDGE_YS, FIELD_BOTTOM];
  const blocks: Block[] = [];
  let n = 0;
  for (let r = 0; r < rowYs.length - 1; r++) {
    for (let c = 0; c < COL_XS.length - 1; c++) {
      const x0 = COL_XS[c];
      const x1 = COL_XS[c + 1];
      const y0 = rowYs[r];
      const y1 = rowYs[r + 1];
      const j = () => (rnd() - 0.5) * 7;
      const polygon = [
        { x: x0 + j(), y: y0 + j() },
        { x: x1 + j(), y: y0 + j() },
        { x: x1 + j(), y: y1 + j() },
        { x: x0 + j(), y: y1 + j() },
      ];
      let crop = SPRING_CROPS[n % SPRING_CROPS.length];
      if (season === '夏耘') crop = rnd() > 0.35 ? 'rice' : rnd() > 0.5 ? 'paddy' : 'wheat';
      if (season === '秋收') crop = rnd() > 0.45 ? 'rice' : rnd() > 0.5 ? 'rapeseed' : 'fallow';
      if (season === '冬藏') crop = rnd() > 0.5 ? 'fallow' : 'wheat';
      const growth = 0.5 + rnd() * 0.45;
      blocks.push({
        id: `block-${String(n + 1).padStart(2, '0')}`,
        name: `第${r + 1}排 · 第${c + 1}块`,
        polygon,
        crop,
        growth,
      });
      n++;
    }
  }
  // 防止未使用告警
  void season;
  void cropColor;
  return blocks;
}

export function buildMarkers(): MapMarker[] {
  return [
    { id: 'mk-h1', kind: 'house', name: '农舍·王家院', x: 560, y: 152 },
    { id: 'mk-h2', kind: 'house', name: '农舍·村部瓦房', x: 650, y: 128 },
    { id: 'mk-h3', kind: 'house', name: '农舍·李家', x: 738, y: 160 },
    { id: 'mk-h4', kind: 'house', name: '农舍·张家', x: 602, y: 208 },
    { id: 'mk-h5', kind: 'house', name: '农舍·刘家', x: 702, y: 216 },
    { id: 'mk-h6', kind: 'house', name: '农舍·陈家', x: 802, y: 186 },
    { id: 'mk-t1', kind: 'tree', name: '村西风水林', x: 468, y: 178 },
    { id: 'mk-t2', kind: 'tree', name: '村东老榆树丛', x: 876, y: 152 },
    { id: 'mk-t3', kind: 'tree', name: '村前老樟树林', x: 668, y: 254 },
    { id: 'mk-t4', kind: 'tree', name: '西坡树丛', x: 300, y: 236 },
    { id: 'mk-t5', kind: 'tree', name: '东南荆树丛', x: 1012, y: 242 },
    { id: 'mk-t6', kind: 'tree', name: '村后竹林', x: 520, y: 108 },
  ];
}

/** 脚本化的初始偏差圈 + 修正记录（第三条田埂） */
export function buildSeedDeviation(): { mark: CorrectionMark; record: CorrectionRecord } {
  const planY = PLAN_RIDGE_YS[2]; // 590
  const photoY = planY - R3_PHOTO_SHIFT; // 535
  const cx = 700;
  const cy = (planY + photoY) / 2; // 562.5
  const now = Date.now();
  const mark: CorrectionMark = {
    id: 'mark-seed-r3',
    source: 'auto',
    status: 'open',
    ridgeId: 'ridge-r3',
    x: cx,
    y: cy,
    radius: 46,
    deltaMeters: R3_PHOTO_SHIFT * METERS_PER_UNIT,
    title: '村南第三条田埂 · 位置偏差',
  };
  const record: CorrectionRecord = {
    id: 'rec-seed-r3',
    markId: mark.id,
    source: 'auto',
    status: 'open',
    title: '村南第三条田埂：照片线位偏北',
    note:
      '1962 年春耕翻拍照片中，村南第三条田埂中线位于 y≈535（世界坐标），地方志推演线位为 y≈590，' +
      '照片证据较推演偏北约 27.5 m。该线位与县档案馆藏 1962 年 4 月航拍影像（航带 A-17）判读结果一致，' +
      '而与《村南田亩册》所载线位不符，推测志书沿用 1950 年代初旧埂走向、后经改埂北移。' +
      '处置：以照片/航拍为准拖动中线修正，保留本偏差圈作为田埂变迁的遗产论证证据。',
    deltaMeters: R3_PHOTO_SHIFT * METERS_PER_UNIT,
    createdAt: now - 1000 * 60 * 12,
    updatedAt: now - 1000 * 60 * 3,
  };
  return { mark, record };
}

export interface DemoBuildOptions {
  era: string;
  season: Season;
  assetId: string;
  shiftR3?: number;
  seed?: number;
  withOpenDeviation?: boolean;
  title?: string;
  asset?: PhotoAsset;
}

export function buildDemoProject(opts: DemoBuildOptions): Project {
  const asset: PhotoAsset =
    opts.asset ??
    buildDemoPhotoAsset({
      season: opts.season,
      shiftR3: opts.shiftR3 ?? R3_PHOTO_SHIFT,
      seed: opts.seed ?? 196204,
      assetId: opts.assetId,
      era: opts.era,
    });
  const dev = buildSeedDeviation();
  const open = opts.withOpenDeviation ?? true;
  const marks: CorrectionMark[] = [];
  const records: CorrectionRecord[] = [];
  if (open) {
    marks.push(dev.mark);
    records.push(dev.record);
  } else {
    // 归档版本：偏差已修正（绿圈 + 已解决记录）
    const resolvedMark: CorrectionMark = { ...dev.mark, status: 'resolved', radius: 40 };
    const resolvedRec: CorrectionRecord = {
      ...dev.record,
      status: 'resolved',
      note: '1958 年夏耘版本复核：第三条田埂已经现场踏勘与航拍双重核对，中线按照片证据北移修正，偏差圈留存归档。',
    };
    marks.push(resolvedMark);
    records.push(resolvedRec);
  }
  return {
    id: uid('proj'),
    title: opts.title ?? `${opts.era}${opts.season} · 村南田块全景比对`,
    era: opts.era,
    season: opts.season,
    site: '江南县·溪南村 村南畈（示例数据）',
    photo: {
      assetId: asset.id,
      corners: asset.corners as Project['photo']['corners'],
      appliedCorners: asset.corners as Project['photo']['appliedCorners'],
      opacity: 0.62,
      correctionApplied: true,
    },
    ridges: buildPlanRidges(),
    traces: buildPhotoTraces(opts.shiftR3 ?? R3_PHOTO_SHIFT),
    blocks: buildBlocks(opts.season, opts.seed ?? 7),
    markers: buildMarkers(),
    marks,
    records,
    settings: {
      tolerance: 14,
      showPhoto: true,
      showPlan: true,
      showTraces: true,
      showLabels: true,
      showLegend: true,
    },
    updatedAt: Date.now(),
  };
}

/** 生成内置示例照片资产（1962 春耕主案例 + 1958 夏耘归档案例） */
export function buildDemoAssets(): Record<string, PhotoAsset> {
  const a1962 = buildDemoPhotoAsset({
    season: '春耕',
    shiftR3: R3_PHOTO_SHIFT,
    seed: 196204,
    assetId: 'asset-demo-1962',
    era: '1962年',
  });
  const a1958 = buildDemoPhotoAsset({
    season: '夏耘',
    shiftR3: 0,
    seed: 195807,
    assetId: 'asset-demo-1958',
    era: '1958年',
  });
  return { [a1962.id]: a1962, [a1958.id]: a1958 };
}

export { WORLD_W, WORLD_H };
