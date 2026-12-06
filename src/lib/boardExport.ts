// 图版导出：把校正照片、叠加比对画面、修正记录与图例排成一张可用于展陈的 PNG 图版
import type { Store } from '../store';
import { CROP_META, METERS_PER_UNIT, WORLD_H, WORLD_W } from '../types';
import { loadImageElement } from './perspective';
import { overlayBridge } from './overlayBridge';

const PAPER = '#f6efdd';
const INK = '#2c2416';
const INK_SOFT = '#5c4d33';
const RED = '#b03428';
const GREEN = '#2f7d52';
const GOLD = '#9a7b3f';
const LINE = '#c9b98f';

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(34, 34, w - 68, h - 68);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, w - 96, h - 96);
}

function drawCaption(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, text: string) {
  ctx.fillStyle = INK_SOFT;
  ctx.font = '26px "Songti SC","SimSun","Noto Serif SC",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x + w / 2, y);
  ctx.textAlign = 'left';
}

export async function exportBoard(store: Store): Promise<void> {
  store.setBoardBusy(true);
  try {
    const p = store.project;
    const asset = store.assets[p.photo.assetId];
    const overlayUrl = await overlayBridge.current?.captureBoard();
    if (!overlayUrl) throw new Error('叠加窗未就绪');
    const [photoImg, overlayImg] = await Promise.all([
      loadImageElement(asset.correctedSrc),
      loadImageElement(overlayUrl),
    ]);

    const W = 2000;
    const M = 84;
    const contentW = W - M * 2;

    // ---- 先测量记录文本，确定图版高度 ----
    const measure = document.createElement('canvas').getContext('2d')!;
    measure.font = '24px "Songti SC","SimSun",serif';
    const recordBlocks = p.records.map((r) => {
      const noteLines = r.note ? wrapText(measure, r.note, contentW - 150) : ['（未填写说明）'];
      return { r, noteLines, height: 112 + noteLines.length * 34 };
    });
    const legendH = 300;
    const H =
      250 + // 标题区
      720 + // 双图（含图注）
      70 + // 章节标题
      recordBlocks.reduce((s, b) => s + b.height + 22, 0) +
      40 +
      legendH +
      150; // 页脚

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    // 纸张肌理
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = `rgba(120,96,54,${Math.random() * 0.03})`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    }
    drawFrame(ctx, W, H);

    let y = 96;
    // ---- 标题 ----
    ctx.fillStyle = INK;
    ctx.font = 'bold 58px "Songti SC","SimSun","Noto Serif SC",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('农业遗产田块全景比对图版', W / 2, y);
    y += 84;
    ctx.font = '28px "Songti SC","SimSun","Noto Serif SC",serif';
    ctx.fillStyle = INK_SOFT;
    const sub = `${p.era} · ${p.season} ｜ ${p.site} ｜ 照片证据 × 地方志推演 逐处比对`;
    ctx.fillText(sub, W / 2, y);
    y += 52;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
    y += 34;

    // ---- 双图 ----
    const gap = 44;
    const imgW = (contentW - gap) / 2;
    const imgH = (imgW * WORLD_H) / WORLD_W; // 与世界幅面同比例
    const imgY = y;
    const drawPanel = (img: HTMLImageElement, x: number, caption: string, tag: string, tagColor: string) => {
      ctx.save();
      ctx.shadowColor = 'rgba(60,44,20,0.35)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#fffdf4';
      ctx.fillRect(x - 10, imgY - 10, imgW + 20, imgH + 20);
      ctx.restore();
      ctx.drawImage(img, x, imgY, imgW, imgH);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, imgY, imgW, imgH);
      // 角标
      ctx.fillStyle = tagColor;
      ctx.fillRect(x + 14, imgY + 14, 132, 44);
      ctx.fillStyle = '#fbf5e6';
      ctx.font = 'bold 24px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, x + 80, imgY + 37);
      drawCaption(ctx, x, imgY + imgH + 18, imgW, caption);
    };
    drawPanel(photoImg, M, `图一  老照片透视校正结果（${asset.label}）`, '照片底图', GOLD);
    drawPanel(
      overlayImg,
      M + imgW + gap,
      `图二  照片与推演平面半透明叠加（不透明度 ${Math.round(p.photo.opacity * 100)}%）`,
      '叠加比对',
      '#3f5e8a',
    );
    y = imgY + imgH + 78;

    // ---- 修正记录章节 ----
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = 'bold 38px "Songti SC","SimSun",serif';
    ctx.fillText('偏差标注与修正说明', M, y);
    y += 60;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(M, y - 14);
    ctx.lineTo(W - M, y - 14);
    ctx.stroke();

    for (const b of recordBlocks) {
      const r = b.r;
      const resolved = r.status === 'resolved';
      const cardH = b.height;
      ctx.fillStyle = resolved ? 'rgba(47,125,82,0.07)' : 'rgba(176,52,40,0.06)';
      ctx.strokeStyle = resolved ? GREEN : RED;
      ctx.lineWidth = 2;
      roundRect(ctx, M, y, contentW, cardH, 10);
      ctx.fill();
      ctx.stroke();

      // 状态印
      ctx.fillStyle = resolved ? GREEN : RED;
      roundRect(ctx, M + 24, y + 20, 118, 44, 6);
      ctx.fill();
      ctx.fillStyle = '#fbf5e6';
      ctx.font = 'bold 24px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(resolved ? '已修正' : '待修正', M + 83, y + 42);

      // 标题（独立一行，顶部对齐）
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = INK;
      ctx.font = 'bold 28px "Songti SC","SimSun",serif';
      ctx.fillText(r.title, M + 166, y + 17);
      // 偏差量（标题下一行）
      ctx.font = '21px "Microsoft YaHei",sans-serif';
      ctx.fillStyle = resolved ? GREEN : RED;
      let deltaTxt: string;
      if (r.deltaMeters > 0.1) {
        deltaTxt = resolved
          ? `已修正 · 残余偏差 ${r.deltaMeters.toFixed(1)} m（容差内）`
          : `最大偏差 ${r.deltaMeters.toFixed(1)} m（约 ${Math.round(r.deltaMeters * 2)} 图上单位）`;
      } else {
        deltaTxt = '手动标注 · 见说明';
      }
      ctx.fillText(deltaTxt, M + 166, y + 58);

      ctx.font = '24px "Songti SC","SimSun",serif';
      ctx.fillStyle = INK_SOFT;
      let ty = y + 98;
      for (const line of b.noteLines) {
        ctx.fillText(line, M + 28, ty);
        ty += 34;
      }
      y += cardH + 22;
    }

    y += 10;
    // ---- 图例 ----
    ctx.fillStyle = INK;
    ctx.font = 'bold 38px "Songti SC","SimSun",serif';
    ctx.fillText('图例与制图说明', M, y);
    y += 58;
    ctx.fillStyle = '#fbf6e7';
    ctx.strokeStyle = LINE;
    roundRect(ctx, M, y, contentW, legendH - 30, 10);
    ctx.fill();
    ctx.stroke();

    let lx = M + 34;
    let ly = y + 40;
    ctx.font = '23px "Microsoft YaHei",sans-serif';
    ctx.textBaseline = 'middle';
    // 作物色块
    const cropIds = Object.keys(CROP_META) as (keyof typeof CROP_META)[];
    cropIds.forEach((id, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = lx + col * 620;
      const yy = ly + row * 52;
      ctx.fillStyle = CROP_META[id].color;
      ctx.strokeStyle = 'rgba(60,44,20,0.5)';
      ctx.lineWidth = 1;
      ctx.fillRect(x, yy - 13, 34, 26);
      ctx.strokeRect(x, yy - 13, 34, 26);
      ctx.fillStyle = INK;
      ctx.fillText(CROP_META[id].label, x + 46, yy);
    });
    // 线型图例
    const ly2 = ly + 120;
    ctx.strokeStyle = '#3f3423';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lx, ly2);
    ctx.lineTo(lx + 56, ly2);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText('地方志推演田埂中线（带宽示意田埂宽度）', lx + 70, ly2);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(lx + 700, ly2);
    ctx.lineTo(lx + 756, ly2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText('老照片判读田埂线（证据）', lx + 770, ly2);

    ctx.strokeStyle = RED;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(lx + 28, ly2 + 52, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText('偏差修正圈（红＝待修正，绿＝已修正）', lx + 56, ly2 + 52);

    // 农舍/树丛符号
    ctx.fillStyle = '#8c4a32';
    ctx.beginPath();
    ctx.moveTo(lx + 700, ly2 + 36);
    ctx.lineTo(lx + 716, ly2 + 22);
    ctx.lineTo(lx + 732, ly2 + 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8ddc4';
    ctx.fillRect(lx + 704, ly2 + 36, 24, 16);
    ctx.fillStyle = INK;
    ctx.fillText('农舍标记点', lx + 744, ly2 + 44);
    ctx.fillStyle = '#4f6b3a';
    ctx.beginPath();
    ctx.arc(lx + 1010, ly2 + 44, 12, 0, Math.PI * 2);
    ctx.arc(lx + 1024, ly2 + 40, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText('树丛标记点', lx + 1042, ly2 + 44);

    // 比例尺
    const scaleUnits = 100;
    const scalePx = scaleUnits * 1.1; // 图版中世界单位缩放示意（与双图近似同比例）
    const sx = M + 34;
    const sy = y + legendH - 52;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + scalePx, sy);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(sx, sy - 8, 6, 16);
    ctx.fillRect(sx + scalePx - 6, sy - 8, 6, 16);
    ctx.font = '22px "Microsoft YaHei",sans-serif';
    ctx.fillText(`比例尺：图上 ${scaleUnits} 单位 ≈ 实地 ${scaleUnits * METERS_PER_UNIT} m`, sx + scalePx + 18, sy);
    ctx.fillStyle = INK_SOFT;
    ctx.textAlign = 'right';
    ctx.fillText('统一世界坐标系 1400 × 1000 单位（北朝上）', W - M - 34, sy);
    ctx.textAlign = 'left';

    y += legendH + 6;

    // ---- 页脚 ----
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
    y += 34;
    ctx.font = '22px "Songti SC","SimSun",serif';
    ctx.fillStyle = INK_SOFT;
    const stamp = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timeTxt = `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())} ${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`;
    ctx.fillText(`由「垄证」农业遗产田块全景比对工作台生成 ｜ 导出时间 ${timeTxt} ｜ 版本 ${p.era}·${p.season}`, M, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = RED;
    ctx.font = 'bold 26px "Songti SC","SimSun",serif';
    ctx.fillText('垄证 · 让照片证据与推演结论逐处对上', W - M, y);
    ctx.textAlign = 'left';

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `田块全景比对图版_${p.era}_${p.season}.png`.replace(/[\\/:*?"<>|\s]/g, '');
    document.body.appendChild(a);
    a.click();
    a.remove();
    store.pushToast('success', '图版已排版并导出为 PNG，可直接用于展陈图版制作');
  } catch (e) {
    console.error(e);
    store.pushToast('error', '图版导出失败，请重试');
  } finally {
    store.setBoardBusy(false);
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
