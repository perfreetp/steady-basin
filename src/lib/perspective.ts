// 四点透视校正：把照片中的任意四边形区域经网格仿射分片 warp 到标准世界图幅
import type { Quad } from '../types';
import { WORLD_W, WORLD_H } from '../types';

export interface LoadedImage {
  img: HTMLImageElement;
  src: string;
}

const imageCache = new Map<string, HTMLImageElement>();
const readyListeners = new Set<() => void>();

/** 加载（并缓存）一张图片；onReady 在首次解码完成时回调 */
export function loadImage(src: string, onReady?: () => void): HTMLImageElement {
  const cached = imageCache.get(src);
  if (cached) {
    if (cached.complete && cached.naturalWidth > 0) return cached;
    cached.addEventListener('load', () => onReady?.(), { once: true });
    return cached;
  }
  const img = new Image();
  img.onload = () => {
    onReady?.();
    readyListeners.forEach((fn) => fn());
  };
  img.src = src;
  imageCache.set(src, img);
  return img;
}

export function onAnyImageReady(fn: () => void): () => void {
  readyListeners.add(fn);
  return () => readyListeners.delete(fn);
}

/** 四边形双线性插值：u 向右、v 向下，角点顺序 TL,TR,BR,BL */
function quadPoint(q: Quad, u: number, v: number): { x: number; y: number } {
  const [p00, p10, p11, p01] = q;
  const top = { x: p00.x + (p10.x - p00.x) * u, y: p00.y + (p10.y - p00.y) * u };
  const bot = { x: p01.x + (p11.x - p01.x) * u, y: p01.y + (p11.y - p01.y) * u };
  return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
}

/**
 * 将 srcQuad 所围透视区域校正为 outW x outH 的正射图。
 * 采用网格 + 三角形仿射纹理映射，质量足够且无外部依赖。
 */
export function perspectiveWarp(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  srcQuad: Quad,
  outW = WORLD_W,
  outH = WORLD_H,
  gridX = 40,
  gridY = 28,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#e9e0c8';
  ctx.fillRect(0, 0, outW, outH);

  const srcAt = (u: number, v: number) => quadPoint(srcQuad, u, v);
  const dstAt = (u: number, v: number) => ({ x: u * outW, y: v * outH });

  // 由三对对应点求仿射矩阵 [a c e; b d f]，满足 dst = M * src
  const affine = (s0: Pt2, s1: Pt2, s2: Pt2, d0: Pt2, d1: Pt2, d2: Pt2): number[] => {
    const a =
      ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) /
      ((s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y) || 1e-9);
    const c =
      ((d2.x - d0.x) * (s1.x - s0.x) - (d1.x - d0.x) * (s2.x - s0.x)) /
      ((s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y) || 1e-9);
    const b =
      ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) /
      ((s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y) || 1e-9);
    const d =
      ((d2.y - d0.y) * (s1.x - s0.x) - (d1.y - d0.y) * (s2.x - s0.x)) /
      ((s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y) || 1e-9);
    const e = d0.x - a * s0.x - c * s0.y;
    const f = d0.y - b * s0.x - d * s0.y;
    return [a, b, c, d, e, f]; // setTransform(a,b,c,d,e,f)
  };

  interface Pt2 {
    x: number;
    y: number;
  }

  const drawTriangle = (
    su: [number, number][],
    du: [number, number][],
  ) => {
    const s = su.map(([u, v]) => srcAt(u, v));
    const d = du.map(([u, v]) => dstAt(u, v));
    // 裁剪区微膨胀，避免相邻三角片抗锯齿缝隙形成网格线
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
    ctx.drawImage(source, 0, 0, srcWidth, srcHeight);
    ctx.restore();
  };

  for (let gy = 0; gy < gridY; gy++) {
    for (let gx = 0; gx < gridX; gx++) {
      const u0 = gx / gridX;
      const u1 = (gx + 1) / gridX;
      const v0 = gy / gridY;
      const v1 = (gy + 1) / gridY;
      // 两个三角形（对角 u0v0 -> u1v1）
      drawTriangle(
        [
          [u0, v0],
          [u1, v0],
          [u1, v1],
        ],
        [
          [u0, v0],
          [u1, v0],
          [u1, v1],
        ],
      );
      drawTriangle(
        [
          [u0, v0],
          [u1, v1],
          [u0, v1],
        ],
        [
          [u0, v0],
          [u1, v1],
          [u0, v1],
        ],
      );
    }
  }
  return out;
}

export function canvasToJpegDataURL(canvas: HTMLCanvasElement, quality = 0.85): string {
  return canvas.toDataURL('image/jpeg', quality);
}

/** 读取图片文件为 dataURL */
export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
