import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Matrix,
  Mesh,
  MeshBuilder,
  PointerEventTypes,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import { ChannelDef, EditorMode, FieldConfig, Plant } from './types';
import { CUN } from './varieties';
import { Terrain } from './terrain';
import { buildPlantTemplates } from './templates';
import { CropPopulation } from './population';

const FIELDS: FieldConfig[] = [
  {
    id: 'f1', name: '田块 1', variety: 'early', sowingDate: '2026-03-25',
    plantSpacing: 4 * CUN, rowSpacing: 6 * CUN,
    polygon: [
      { x: -85, z: -20 }, { x: -35, z: -26 }, { x: -28, z: 22 }, { x: -78, z: 28 },
    ],
  },
  {
    id: 'f2', name: '田块 2', variety: 'mid', sowingDate: '2026-04-20',
    plantSpacing: 6 * CUN, rowSpacing: 7 * CUN,
    polygon: [
      { x: 2, z: -52 }, { x: 58, z: -56 }, { x: 64, z: -12 }, { x: 8, z: -8 },
    ],
  },
  {
    id: 'f3', name: '田块 3', variety: 'mid', sowingDate: '2026-04-22',
    plantSpacing: 6 * CUN, rowSpacing: 7 * CUN,
    polygon: [
      { x: 12, z: 12 }, { x: 68, z: 8 }, { x: 74, z: 52 }, { x: 18, z: 58 },
    ],
  },
];

const CHANNELS: ChannelDef[] = [
  {
    width: 1.6,
    points: [
      { x: -110, z: -34 }, { x: -60, z: -38 }, { x: -20, z: -40 },
      { x: 30, z: -34 }, { x: 80, z: -30 }, { x: 120, z: -26 },
    ],
  },
  {
    width: 1.4,
    points: [
      { x: 30, z: 110 }, { x: 26, z: 60 }, { x: 22, z: 20 },
      { x: 18, z: -20 }, { x: 16, z: -70 },
    ],
  },
];

export class Editor {
  engine: Engine;
  scene: Scene;
  camera: ArcRotateCamera;
  terrain: Terrain;
  pops: CropPopulation[] = [];
  fields: FieldConfig[] = FIELDS;
  mode: EditorMode = 'browse';

  private canvas: HTMLCanvasElement;
  private selRect: HTMLElement;
  private brushing = false;
  private rectStart: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.engine = new Engine(canvas, true);
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.62, 0.74, 0.85, 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.0032;
    this.scene.fogColor = new Color3(0.62, 0.74, 0.85);

    this.camera = new ArcRotateCamera('cam', -Math.PI / 2.2, 1.02, 140, new Vector3(0, 0, 0), this.scene);
    this.camera.lowerRadiusLimit = 20;
    this.camera.upperRadiusLimit = 260;
    this.camera.upperBetaLimit = 1.45;
    this.camera.attachControl(canvas, true);

    const hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, 0.1), this.scene);
    hemi.intensity = 0.75;
    hemi.groundColor = new Color3(0.35, 0.32, 0.22);
    const sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.35), this.scene);
    sun.intensity = 0.7;

    this.terrain = new Terrain(this.scene);
    CHANNELS.forEach((ch, i) => this.buildChannelMesh(ch, i));

    const templates = buildPlantTemplates(this.scene);
    this.pops = this.fields.map((f) => new CropPopulation(this.scene, this.terrain, CHANNELS, f, templates));

    this.selRect = document.getElementById('sel-rect')!;
    this.setupPointer();

    this.engine.runRenderLoop(() => this.scene.render());
    window.addEventListener('resize', () => this.engine.resize());
  }

  /** 参数面板改动：重撒该田块群体并刷新统计 */
  applyConfig(fieldId: string): void {
    const pop = this.pops.find((p) => p.config.id === fieldId);
    if (!pop) return;
    pop.regenerate();
    this.emitStats();
  }

  setMode(mode: EditorMode): void {
    this.mode = mode;
    if (mode === 'browse') this.camera.attachControl(this.canvas, true);
    else this.camera.detachControl();
    this.canvas.style.cursor = mode === 'delete' ? 'crosshair' : mode === 'browse' ? '' : 'cell';
  }

  setView(view: 'persp' | 'top'): void {
    if (view === 'top') {
      this.camera.beta = 0.12;
      this.camera.radius = 175;
    } else {
      this.camera.beta = 1.02;
      this.camera.radius = 140;
    }
  }

  setSelectedField(fieldId: string): void {
    this.pops.forEach((p) => p.setSelected(p.config.id === fieldId));
  }

  emitStats(): void {
    window.dispatchEvent(new CustomEvent('stats-update', { detail: this.pops.map((p) => p.stats()) }));
  }

  private setupPointer(): void {
    this.scene.onPointerObservable.add((pi) => {
      const ev = pi.event as PointerEvent;
      if (pi.type === PointerEventTypes.POINTERDOWN) {
        if (this.mode === 'delete') {
          // 屏幕空间最近邻：按到植株基部-穗部线段的距离选株，比逐三角形拾取叶片更跟手
          const viewport = this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight());
          const transform = this.scene.getTransformMatrix();
          const px = this.scene.pointerX;
          const py = this.scene.pointerY;
          let best: { pop: CropPopulation; plant: Plant; d: number } | null = null;
          for (const pop of this.pops) {
            for (const plant of pop.plants) {
              if (!plant.alive) continue;
              const base = Vector3.Project(
                new Vector3(plant.pos.x, plant.pos.y, plant.pos.z),
                Matrix.IdentityReadOnly,
                transform,
                viewport,
              );
              const tip = Vector3.Project(
                new Vector3(plant.pos.x, plant.pos.y + plant.height, plant.pos.z),
                Matrix.IdentityReadOnly,
                transform,
                viewport,
              );
              // 点到屏幕线段的距离
              const sx = tip.x - base.x;
              const sy = tip.y - base.y;
              const len2 = sx * sx + sy * sy;
              const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - base.x) * sx + (py - base.y) * sy) / len2));
              const d = Math.hypot(px - (base.x + t * sx), py - (base.y + t * sy));
              if (d < 16 && (!best || d < best.d)) best = { pop, plant, d };
            }
          }
          if (best) {
            best.pop.removePlant(best.plant);
            this.emitStats();
          }
        } else if (this.mode === 'thin') {
          this.rectStart = { x: ev.clientX, y: ev.clientY };
          this.moveSelRect(ev.clientX, ev.clientY, ev.clientX, ev.clientY);
          this.selRect.style.display = 'block';
        } else if (this.mode === 'raise' || this.mode === 'lower') {
          const hit = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (m) => m === this.terrain.mesh);
          if (hit?.hit && hit.pickedPoint) {
            this.brushing = true;
            this.applyBrush(hit.pickedPoint);
          }
        }
      } else if (pi.type === PointerEventTypes.POINTERMOVE) {
        if (this.rectStart) {
          this.moveSelRect(this.rectStart.x, this.rectStart.y, ev.clientX, ev.clientY);
        } else if (this.brushing) {
          const hit = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (m) => m === this.terrain.mesh);
          if (hit?.hit && hit.pickedPoint) this.applyBrush(hit.pickedPoint);
        }
      } else if (pi.type === PointerEventTypes.POINTERUP) {
        if (this.rectStart) {
          this.finishThin(ev);
          this.rectStart = null;
          this.selRect.style.display = 'none';
        }
        if (this.brushing) {
          this.brushing = false;
          this.pops.forEach((p) => p.resnap()); // 地形改完，群体贴地重排
        }
      }
    });
  }

  private applyBrush(point: Vector3): void {
    this.terrain.applyBrush(point.x, point.z, 7, this.mode === 'raise' ? 0.12 : -0.12);
  }

  private moveSelRect(x0: number, y0: number, x1: number, y1: number): void {
    this.selRect.style.left = `${Math.min(x0, x1)}px`;
    this.selRect.style.top = `${Math.min(y0, y1)}px`;
    this.selRect.style.width = `${Math.abs(x1 - x0)}px`;
    this.selRect.style.height = `${Math.abs(y1 - y0)}px`;
  }

  private finishThin(ev: PointerEvent): void {
    if (!this.rectStart) return;
    const bounds = this.canvas.getBoundingClientRect();
    const rect = {
      x0: Math.min(this.rectStart.x, ev.clientX) - bounds.left,
      y0: Math.min(this.rectStart.y, ev.clientY) - bounds.top,
      x1: Math.max(this.rectStart.x, ev.clientX) - bounds.left,
      y1: Math.max(this.rectStart.y, ev.clientY) - bounds.top,
    };
    if (rect.x1 - rect.x0 < 4 || rect.y1 - rect.y0 < 4) return;
    const viewport = this.camera.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight());
    const transform = this.scene.getTransformMatrix();
    let touched = 0;
    for (const pop of this.pops) touched += pop.thinInRect(rect, transform, viewport);
    if (touched > 0) this.emitStats();
  }

  /** 水渠：贴地蓝色条带 */
  private buildChannelMesh(ch: ChannelDef, idx: number): void {
    const left: Vector3[] = [];
    const right: Vector3[] = [];
    for (let i = 0; i < ch.points.length; i++) {
      const p = ch.points[i];
      const prev = ch.points[Math.max(0, i - 1)];
      const next = ch.points[Math.min(ch.points.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const px = -dz / len;
      const pz = dx / len;
      const hw = ch.width / 2;
      left.push(new Vector3(p.x + px * hw, this.terrain.sample(p.x + px * hw, p.z + pz * hw) + 0.05, p.z + pz * hw));
      right.push(new Vector3(p.x - px * hw, this.terrain.sample(p.x - px * hw, p.z - pz * hw) + 0.05, p.z - pz * hw));
    }
    const mesh = MeshBuilder.CreateRibbon(
      `channel-${idx}`,
      { pathArray: [left, right], sideOrientation: Mesh.DOUBLESIDE },
      this.scene,
    );
    const mat = new StandardMaterial(`channel-mat-${idx}`, this.scene);
    mat.diffuseColor = new Color3(0.25, 0.45, 0.6);
    mat.specularColor = new Color3(0.4, 0.4, 0.4);
    mat.alpha = 0.9;
    mesh.material = mat;
    mesh.isPickable = false;
  }
}
