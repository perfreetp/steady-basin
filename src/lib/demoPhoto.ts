// 内置示例老照片生成器：
// 先在世界坐标系中绘制“照片真实场景”（第三条田埂按北移线位），
// 再正向透视畸变到翻拍照片画布，叠加胶片老化、划痕、题注与藏章，
// 最后用同一四角做逆向透视校正，得到可与推演平面叠加的校正底图。
import type { PhotoAsset, Quad, Season, Pt } from '../types';
import { WORLD_W, WORLD_H, cropColor } from '../types';
import { wavyHorizontal, wavyVertical } from './geometry';
import { perspectiveWarp, canvasToJpegDataURL } from './perspective';
import {
  PLAN_RIDGE_YS,
  COL_XS,
  FIELD_TOP,
  FIELD_BOTTOM,
  buildBlocks,
  buildMarkers,
} from './demoLayout';

export const RAW_W = 1280;
export const RAW_H = 900;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.replace('#', ''), 16);
  const pb = parseInt(b.replace('#', ''), 16);
  const ar = (pa >> 16) & 255, ag = (pa >> 8) & 255, ab = pa & 255;
  const br = (pb >> 16) & 255, bg = (pb >> 8) & 255, bb = pb & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

/** 翻拍照片上田块全景的透视四边形（原始像素坐标，TL,TR,BR,BL） */
export function demoQuad(seed: number): Quad {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const j = (v: number, amp: number) => v + (rnd() - 0.5) * amp;
  return [
    { x: j(152, 26), y: j(122, 16) },
    { x: j(1112, 26), y: j(86, 16) },
    { x: j(1182, 22), y: j(800, 16) },
    { x: j(96, 22), y: j(826, 16) },
  ];
}

function quadPoint(q: Quad, u: number, v: number) {
  const [p00, p10, p11, p01] = q;
  const top = { x: p00.x + (p10.x - p00.x) * u, y: p00.y + (p10.y - p00.y) * u };
  const bot = { x: p01.x + (p11.x - p01.x) * u, y: p01.y + (p11.y - p01.y) * u };
  return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
}

/** 在世界坐标系中绘制照片所记录的真实场景 */
function renderScene(opts: { season: Season; shiftR3: number; seed: number }): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = WORLD_W;
  cv.height = WORLD_H;
  const ctx = cv.getContext('2d')!;
  const rnd = mulberry32(opts.seed);

  // 基底土地
  const baseGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  if (opts.season === '夏耘') {
    baseGrad.addColorStop(0, '#b3a674');
    baseGrad.addColorStop(1, '#96845a');
  } else if (opts.season === '秋收') {
    baseGrad.addColorStop(0, '#b89d63');
    baseGrad.addColorStop(1, '#9a7f4c');
  } else {
    baseGrad.addColorStop(0, '#b59f74');
    baseGrad.addColorStop(1, '#9a855c');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  const blocks = buildBlocks(opts.season, opts.seed % 1000);

  // 田块区块（与推演平面同一套多边形，填色做老照片褪色处理）
  for (const b of blocks) {
    const base = cropColor(b.crop, b.growth, opts.season);
    const faded = mixHex(base, '#8d7a54', 0.52);
    ctx.beginPath();
    b.polygon.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = faded;
    ctx.fill();

    // 田面纹理：垄沟条纹 + 颗粒
    ctx.save();
    ctx.clip();
    const xs = b.polygon.map((p) => p.x);
    const ys = b.polygon.map((p) => p.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    ctx.lineWidth = 1;
    for (let y = y0 + 6; y < y1; y += 9 + rnd() * 5) {
      ctx.strokeStyle = `rgba(60,46,26,${0.05 + rnd() * 0.05})`;
      ctx.beginPath();
      ctx.moveTo(x0 - 4, y + (rnd() - 0.5) * 3);
      ctx.lineTo(x1 + 4, y + (rnd() - 0.5) * 3);
      ctx.stroke();
    }
    for (let k = 0; k < 26; k++) {
      const px = x0 + rnd() * (x1 - x0);
      const py = y0 + rnd() * (y1 - y0);
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,240,200,0.05)' : 'rgba(50,38,20,0.06)';
      ctx.fillRect(px, py, 2 + rnd() * 2, 1.5 + rnd() * 2);
    }
    ctx.restore();

    // 区块边缘细暗线
    ctx.beginPath();
    b.polygon.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(70,54,30,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // 南北向田界 / 小路
  for (let i = 0; i < COL_XS.length; i++) {
    const pts = wavyVertical(COL_XS[i], FIELD_TOP - 10, FIELD_BOTTOM + 6, i + 11, 6);
    ctx.beginPath();
    pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = 'rgba(96,76,46,0.55)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 村庄地坪与进村路
  ctx.beginPath();
  ctx.ellipse(680, 175, 250, 120, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(150,128,92,0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(668, 250);
  ctx.bezierCurveTo(660, 280, 690, 300, 684, 330);
  ctx.strokeStyle = 'rgba(178,156,112,0.9)';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.stroke();

  // 东西向田埂（照片真实线位；第三条北移）
  PLAN_RIDGE_YS.forEach((y, i) => {
    const ty = i === 2 ? y - opts.shiftR3 : y;
    const pts = wavyHorizontal(ty, COL_XS[0], COL_XS[COL_XS.length - 1], i + 1, 8);
    const trace = (width: number, style: string) => {
      ctx.beginPath();
      pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    trace(17, 'rgba(58,44,26,0.30)');
    trace(12, 'rgba(94,72,42,0.92)');
    trace(3.2, 'rgba(206,180,128,0.60)');
  });

  // 农舍与树丛标记点对应的照片影像
  for (const m of buildMarkers()) {
    if (m.kind === 'house') drawPhotoHouse(ctx, m.x, m.y, rnd);
    else drawPhotoTree(ctx, m.x, m.y, rnd);
  }

  // 整片照片的光照与颗粒
  const light = ctx.createRadialGradient(720, 420, 120, 700, 520, 900);
  light.addColorStop(0, 'rgba(255,238,196,0.10)');
  light.addColorStop(1, 'rgba(40,28,12,0.22)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  for (let k = 0; k < 11000; k++) {
    const x = rnd() * WORLD_W;
    const y = rnd() * WORLD_H;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,246,224,${rnd() * 0.05})` : `rgba(30,22,10,${rnd() * 0.06})`;
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.fillStyle = 'rgba(138,102,58,0.16)';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  return cv;
}

function drawPhotoHouse(ctx: CanvasRenderingContext2D, x: number, y: number, rnd: () => number) {
  // 阴影
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 12, 26, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,30,16,0.30)';
  ctx.fill();
  // 墙体
  ctx.fillStyle = mixHex('#cbb994', '#8d7a54', 0.35);
  ctx.fillRect(x - 16, y - 6, 32, 20);
  ctx.strokeStyle = 'rgba(70,54,32,0.7)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 16, y - 6, 32, 20);
  // 瓦顶
  ctx.beginPath();
  ctx.moveTo(x - 23, y - 5);
  ctx.lineTo(x, y - 26 - rnd() * 3);
  ctx.lineTo(x + 23, y - 5);
  ctx.closePath();
  ctx.fillStyle = mixHex('#574434', '#3a2c1e', 0.3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,22,14,0.6)';
  ctx.stroke();
  // 瓦垄
  ctx.strokeStyle = 'rgba(20,14,8,0.35)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 7, y - 8);
    ctx.lineTo(x + i * 4, y - 22);
    ctx.stroke();
  }
  // 门
  ctx.fillStyle = 'rgba(60,44,26,0.85)';
  ctx.fillRect(x - 3, y + 4, 7, 10);
}

function drawPhotoTree(ctx: CanvasRenderingContext2D, x: number, y: number, rnd: () => number) {
  ctx.beginPath();
  ctx.ellipse(x + 5, y + 10, 26, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,34,16,0.28)';
  ctx.fill();
  const blobs = 6 + Math.floor(rnd() * 4);
  for (let i = 0; i < blobs; i++) {
    const bx = x + (rnd() - 0.5) * 34;
    const by = y + (rnd() - 0.5) * 22;
    const r = 9 + rnd() * 11;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fillStyle = rnd() > 0.4 ? 'rgba(86,94,52,0.92)' : 'rgba(70,78,42,0.92)';
    ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(x + (rnd() - 0.5) * 26, y - 4 + (rnd() - 0.5) * 16, 3 + rnd() * 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(140,148,86,0.5)';
    ctx.fill();
  }
}

/** 把世界场景正向透视畸变到翻拍照片画布的四边形 Q 内 */
function warpSceneToPhoto(scene: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = RAW_W;
  out.height = RAW_H;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#e8ddc1';
  ctx.fillRect(0, 0, RAW_W, RAW_H);

  const NX = 40;
  const NY = 28;
  const srcAt = (u: number, v: number) => ({ x: u * WORLD_W, y: v * WORLD_H });
  const dstAt = (u: number, v: number) => quadPoint(quad, u, v);

  const affine = (s0: Pt, s1: Pt, s2: Pt, d0: Pt, d1: Pt, d2: Pt): number[] => {
    const D = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y) || 1e-9;
    const a = ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) / D;
    const c = ((d2.x - d0.x) * (s1.x - s0.x) - (d1.x - d0.x) * (s2.x - s0.x)) / D;
    const b = ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) / D;
    const d = ((d2.y - d0.y) * (s1.x - s0.x) - (d1.y - d0.y) * (s2.x - s0.x)) / D;
    return [a, b, c, d, d0.x - a * s0.x - c * s0.y, d0.y - b * s0.x - d * s0.y];
  };

  const tri = (uvs: [number, number][]) => {
    const s = uvs.map(([u, v]) => srcAt(u, v));
    const d = uvs.map(([u, v]) => dstAt(u, v));
    // 裁剪区微膨胀，消除三角片接缝
    const cx = (d[0].x + d[1].x + d[2].x) / 3;
    const cy = (d[0].y + d[1].y + d[2].y) / 3;
    const cd = d.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const l = Math.hypot(dx, dy) || 1;
      return { x: p.x + (dx / l) * 0.8, y: p.y + (dy / l) * 0.8 };
    });
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cd[0].x, cd[0].y);
    ctx.lineTo(cd[1].x, cd[1].y);
    ctx.lineTo(cd[2].x, cd[2].y);
    ctx.closePath();
    ctx.clip();
    const m = affine(s[0], s[1], s[2], d[0], d[1], d[2]);
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(scene, 0, 0);
    ctx.restore();
  };

  for (let gy = 0; gy < NY; gy++) {
    for (let gx = 0; gx < NX; gx++) {
      const u0 = gx / NX, u1 = (gx + 1) / NX;
      const v0 = gy / NY, v1 = (gy + 1) / NY;
      tri([[u0, v0], [u1, v0], [u1, v1]]);
      tri([[u0, v0], [u1, v1], [u0, v1]]);
    }
  }
  return out;
}

/** 胶片老化、相纸边框、题注与藏章 */
function ageRawPhoto(raw: HTMLCanvasElement, opts: { era: string; season: Season; seed: number }) {
  const ctx = raw.getContext('2d')!;
  const rnd = mulberry32(opts.seed ^ 0x51ab);

  // 褐色调
  ctx.fillStyle = 'rgba(156,118,66,0.20)';
  ctx.fillRect(0, 0, RAW_W, RAW_H);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(206,178,128,0.28)';
  ctx.fillRect(0, 0, RAW_W, RAW_H);
  ctx.globalCompositeOperation = 'source-over';

  // 暗角
  const vig = ctx.createRadialGradient(RAW_W / 2, RAW_H / 2, RAW_H * 0.32, RAW_W / 2, RAW_H / 2, RAW_H * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(38,26,10,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, RAW_W, RAW_H);

  // 颗粒
  for (let k = 0; k < 15000; k++) {
    const x = rnd() * RAW_W;
    const y = rnd() * RAW_H;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,248,228,${rnd() * 0.07})` : `rgba(28,20,8,${rnd() * 0.08})`;
    ctx.fillRect(x, y, 1.3, 1.3);
  }
  // 划痕
  for (let i = 0; i < 10; i++) {
    const x = rnd() * RAW_W;
    ctx.strokeStyle = `rgba(255,246,222,${0.05 + rnd() * 0.10})`;
    ctx.lineWidth = 0.8 + rnd();
    ctx.beginPath();
    ctx.moveTo(x, rnd() * 120);
    ctx.bezierCurveTo(x + (rnd() - 0.5) * 30, RAW_H * 0.4, x + (rnd() - 0.5) * 30, RAW_H * 0.7, x + (rnd() - 0.5) * 20, RAW_H - rnd() * 80);
    ctx.stroke();
  }
  // 霉点 / 尘斑
  for (let i = 0; i < 40; i++) {
    const x = rnd() * RAW_W;
    const y = rnd() * RAW_H;
    const r = 1 + rnd() * 4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(70,52,28,${0.05 + rnd() * 0.12})`;
    ctx.fill();
  }

  // 相纸内框
  ctx.strokeStyle = 'rgba(96,74,42,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, RAW_W - 36, RAW_H - 36);
  ctx.strokeStyle = 'rgba(96,74,42,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(26, 26, RAW_W - 52, RAW_H - 52);

  // 档案题记
  ctx.fillStyle = 'rgba(74,54,28,0.82)';
  ctx.font = '22px "Songti SC","SimSun","Noto Serif SC",serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('县档案馆藏 · 农业遗产影像', 44, 50);
  ctx.font = '26px "Songti SC","SimSun","Noto Serif SC",serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${opts.era} · ${opts.season}  村南田块全景（翻拍件）`, RAW_W / 2, RAW_H - 52);
  ctx.textAlign = 'left';

  // 红色收藏章
  ctx.save();
  ctx.translate(RAW_W - 92, RAW_H - 92);
  ctx.rotate(-0.12);
  ctx.strokeStyle = 'rgba(168,48,38,0.78)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-30, -30, 60, 60);
  ctx.fillStyle = 'rgba(168,48,38,0.82)';
  ctx.font = 'bold 22px "Songti SC","SimSun",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('垄证', 0, -2);
  ctx.restore();
}

export interface DemoPhotoOptions {
  season: Season;
  shiftR3: number;
  seed: number;
  assetId: string;
  era: string;
}

export function buildDemoPhotoAsset(opts: DemoPhotoOptions): PhotoAsset {
  const quad = demoQuad(opts.seed);
  const scene = renderScene(opts);
  const raw = warpSceneToPhoto(scene, quad);
  ageRawPhoto(raw, opts);

  const rawSrc = raw.toDataURL('image/jpeg', 0.9);
  // 用同一四角做逆向透视校正，得到与世界图幅对齐的底图
  const corrected = perspectiveWarp(raw, RAW_W, RAW_H, quad, WORLD_W, WORLD_H, 40, 28);
  const correctedSrc = canvasToJpegDataURL(corrected, 0.82);

  return {
    id: opts.assetId,
    rawSrc,
    correctedSrc,
    rawWidth: RAW_W,
    rawHeight: RAW_H,
    label: `${opts.era}${opts.season}老照片（内置示例）`,
    corners: quad,
  };
}
