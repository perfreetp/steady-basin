import React, { useEffect, useRef } from 'react';

// 标准示范"视频":无实拍素材时用帆布动画演示动作周期,并叠加教练标注的关节角度要点。
// 上传真实视频后由 <video> 替代本组件。
export default function StickFigure({ keypoints = [] }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let raf, t = 0;

    const draw = () => {
      t += 0.012;
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      // 下蹲相位 0(站立)→1(底部)→0
      const ph = (1 - Math.cos(t)) / 2;
      const groundY = H - 30;
      const hipX = W / 2, hipY = groundY - 150 + ph * 80;
      const shoulderX = hipX + ph * 22, shoulderY = hipY - 78;
      const headX = shoulderX + ph * 6, headY = shoulderY - 26;
      const kneeX = hipX + 46 + ph * 14, kneeY = groundY - 78 + ph * 6;
      const ankleX = hipX + 34, ankleY = groundY;

      ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.strokeStyle = '#38bdf8';
      const seg = (x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
      seg(shoulderX, shoulderY, hipX, hipY);          // 躯干
      seg(hipX, hipY, kneeX, kneeY);                  // 大腿
      seg(kneeX, kneeY, ankleX, ankleY);              // 小腿
      seg(ankleX, ankleY, ankleX + 26, ankleY);       // 脚
      seg(shoulderX, shoulderY, shoulderX + 30, shoulderY + 34); // 手臂(持杠示意)
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(headX, headY, 13, 0, Math.PI * 2); ctx.fill();
      // 杠铃
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4;
      seg(shoulderX - 34, shoulderY - 6, shoulderX + 44, shoulderY - 6);

      // 关节角度标注(取基准库前两个要点做实时角度演示)
      const ang = (cx, cy, p1, p2) => {
        const a1 = Math.atan2(p1[1] - cy, p1[0] - cx);
        const a2 = Math.atan2(p2[1] - cy, p2[0] - cx);
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 22, a1, a2); ctx.stroke();
      };
      ang(kneeX, kneeY, [hipX, hipY], [ankleX, ankleY]);
      ang(hipX, hipY, [shoulderX, shoulderY], [kneeX, kneeY]);

      ctx.font = '12px sans-serif'; ctx.fillStyle = '#facc15';
      keypoints.slice(0, 3).forEach((k, i) => {
        ctx.fillText(`${k.joint} ${k.angle}°`, 10, 20 + i * 16);
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [JSON.stringify(keypoints)]);

  return <canvas ref={ref} className="demo" width={360} height={240} />;
}
