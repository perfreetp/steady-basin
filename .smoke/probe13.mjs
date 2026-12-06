import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
const r = await page.evaluate(() => {
  const ed = window.__editor;
  const p = ed.pops[2].plants.find((x) => x.alive);
  ed.camera.target.set(p.pos.x, p.pos.y, p.pos.z);
  ed.camera.radius = 12;
  ed.setMode('delete');
  ed.scene.render();
  // 手动算这株植物的屏幕投影
  const viewport = ed.camera.viewport.toGlobal(ed.engine.getRenderWidth(), ed.engine.getRenderHeight());
  const transform = ed.scene.getTransformMatrix();
  const V3 = p.pos.constructor;
  // Vector3.Project 从网格对象上拿类
  const mesh = ed.pops[2].meshes[0];
  const BAB = mesh.getScene().getEngine() ? null : null;
  const Project = window.__project;
  return { renderW: ed.engine.getRenderWidth(), renderH: ed.engine.getRenderHeight(), vw: viewport.width, plant: p.pos, mode: ed.mode };
});
console.log(JSON.stringify(r));
// 实际点击并监听是否删除
await page.mouse.click(800, 450);
await page.waitForTimeout(400);
const after = await page.evaluate(() => window.__editor.pops[2].plants.filter((x) => x.alive).length);
console.log('alive after click:', after);
await browser.close();
