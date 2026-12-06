// 几何工具：折线采样、点到折线距离、两条田埂中线的偏差分析
import type { Pt, Ridge, PhotoTrace, Project } from '../types';
import { METERS_PER_UNIT } from '../types';

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export function polylineLength(points: Pt[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += dist(points[i - 1], points[i]);
  return len;
}

/** 沿折线按固定步长采样 */
export function samplePolyline(points: Pt[], step = 6): Pt[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [{ ...points[0] }];
  const out: Pt[] = [{ ...points[0] }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const segLen = dist(a, b);
    if (segLen < 1e-6) continue;
    const dx = (b.x - a.x) / segLen;
    const dy = (b.y - a.y) / segLen;
    let d = step - carry;
    while (d <= segLen) {
      out.push({ x: a.x + dx * d, y: a.y + dy * d });
      d += step;
    }
    carry = segLen - (d - step);
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (dist(tail, last) > 1) out.push({ ...last });
  return out;
}

/** 点到线段的最短距离及最近点 */
export function pointToSegment(p: Pt, a: Pt, b: Pt): { d: number; q: Pt } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-9) return { d: dist(p, a), q: { ...a } };
  let t = ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2;
  t = Math.max(0, Math.min(1, t));
  const q = { x: a.x + t * vx, y: a.y + t * vy };
  return { d: dist(p, q), q };
}

export function pointToPolyline(p: Pt, poly: Pt[]): { d: number; q: Pt } {
  let best = Infinity;
  let bestQ: Pt = poly[0] ?? { x: 0, y: 0 };
  for (let i = 1; i < poly.length; i++) {
    const r = pointToSegment(p, poly[i - 1], poly[i]);
    if (r.d < best) {
      best = r.d;
      bestQ = r.q;
    }
  }
  if (poly.length === 1) return { d: dist(p, poly[0]), q: { ...poly[0] } };
  return { d: best, q: bestQ };
}

export interface RidgeDeviation {
  ridgeId: string;
  ridgeName: string;
  traceId: string;
  /** 最大法向偏差（世界单位） */
  maxDist: number;
  /** 折算实地米数 */
  deltaMeters: number;
  /** 推演中线上偏差最大的采样点 */
  planPoint: Pt;
  /** 照片判读线上对应最近点 */
  photoPoint: Pt;
  resolved: boolean;
}

/** 计算一条推演中线与配对照片判读线之间的双向最大偏差 */
export function compareRidge(ridge: Ridge, trace: PhotoTrace, tolerance: number): RidgeDeviation {
  const rp = samplePolyline(ridge.points, 5);
  const tp = samplePolyline(trace.points, 5);
  let maxD = 0;
  let planPoint = ridge.points[0] ?? { x: 0, y: 0 };
  let photoPoint = trace.points[0] ?? { x: 0, y: 0 };

  for (const p of rp) {
    const r = pointToPolyline(p, trace.points);
    if (r.d > maxD) {
      maxD = r.d;
      planPoint = p;
      photoPoint = r.q;
    }
  }
  for (const p of tp) {
    const r = pointToPolyline(p, ridge.points);
    if (r.d > maxD) {
      maxD = r.d;
      planPoint = r.q;
      photoPoint = p;
    }
  }
  return {
    ridgeId: ridge.id,
    ridgeName: ridge.name,
    traceId: trace.id,
    maxDist: maxD,
    deltaMeters: maxD * METERS_PER_UNIT,
    planPoint,
    photoPoint,
    resolved: maxD <= tolerance,
  };
}

/** 对整个工程运行比对，返回所有存在配对判读线的田埂偏差 */
export function analyzeProject(project: Project): RidgeDeviation[] {
  const out: RidgeDeviation[] = [];
  for (const ridge of project.ridges) {
    const trace = project.traces.find((t) => t.ridgeId === ridge.id);
    if (!trace || trace.points.length < 2 || ridge.points.length < 2) continue;
    out.push(compareRidge(ridge, trace, project.settings.tolerance));
  }
  return out;
}

export function centroid(poly: Pt[]): Pt {
  if (poly.length === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of poly) {
    x += p.x;
    y += p.y;
  }
  return { x: x / poly.length, y: y / poly.length };
}

/** 把点集平移 */
export function translatePoints(points: Pt[], dx: number, dy: number): Pt[] {
  return points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** 世界坐标 → 画布屏幕坐标（与 OverlayController 的视图变换一致） */
export function worldToScreen(p: Pt, view: { x: number; y: number; scale: number }): Pt {
  return { x: p.x * view.scale + view.x, y: p.y * view.scale + view.y };
}

export function screenToWorld(p: Pt, view: { x: number; y: number; scale: number }): Pt {
  return { x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale };
}

/** 生成略带自然弯曲的横向田埂线（确定性） */
export function wavyHorizontal(
  y: number,
  x0: number,
  x1: number,
  seed: number,
  amp = 7,
  segments = 24,
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = x0 + (x1 - x0) * t;
    const yv =
      y +
      Math.sin(t * Math.PI * 2 + seed * 1.7) * amp * 0.5 +
      Math.sin(t * Math.PI * 5 + seed * 0.9) * amp * 0.28;
    pts.push({ x: Math.round(x * 10) / 10, y: Math.round(yv * 10) / 10 });
  }
  return pts;
}

export function wavyVertical(
  x: number,
  y0: number,
  y1: number,
  seed: number,
  amp = 7,
  segments = 20,
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = y0 + (y1 - y0) * t;
    const xv =
      x +
      Math.sin(t * Math.PI * 2 + seed * 1.3) * amp * 0.5 +
      Math.sin(t * Math.PI * 4 + seed * 2.1) * amp * 0.25;
    pts.push({ x: Math.round(xv * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  return pts;
}
