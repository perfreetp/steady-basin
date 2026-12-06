import {
  Axis,
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import { ChannelDef, FieldConfig, Plant, PopulationStats } from './types';
import { VARIETIES, growthOf } from './varieties';
import {
  distToPolygonEdge,
  distToPolylines,
  hashString,
  mulberry32,
  pointInPolygon,
  polygonArea,
  polygonCentroid,
} from './geometry';
import { Terrain } from './terrain';
import { nearestTemplate } from './templates';

/** 田埂留白：距田块边界该距离内不撒点 */
const RIDGE_MARGIN = 0.6;
/** 水渠留白：距渠中心线该距离内不撒点 */
const CHANNEL_MARGIN = 1.1;

/**
 * 作物群体对象：由田块多边形 + 品种 + 播期 + 株行距 + 地形坡度创建。
 * 改任意参数调用 regenerate() 立即重排；地形变化调用 resnap() 贴地。
 */
export class CropPopulation {
  plants: Plant[] = [];
  meshes: Mesh[] = [];
  templatePlants: Plant[][] = [[], [], []];
  ridge!: Mesh;
  private ridgeMat!: StandardMaterial;

  constructor(
    private scene: Scene,
    private terrain: Terrain,
    private channels: ChannelDef[],
    public config: FieldConfig,
    templates: Mesh[],
  ) {
    this.meshes = templates.map((t, i) => {
      const c = t.clone(`pop-${config.id}-t${i}`);
      c.makeGeometryUnique(); // 薄实例缓冲挂在几何体 VAO 上，克隆体必须各自独立，否则互相覆盖
      c.setEnabled(true);
      c.position.y = -1000; // 源体藏到地下，只渲染薄实例
      c.alwaysSelectAsActiveMesh = true; // 源体在地下，跳过视锥剔除，否则实例一并被剔除
      c.thinInstanceEnablePicking = true;
      c.metadata = { pop: this, tIdx: i };
      return c;
    });
    this.buildRidge();
    this.regenerate();
  }

  /** 按行距/株距在田块内撒点：沿等高方向排行，避开田埂与水渠 */
  regenerate(): void {
    const v = VARIETIES[this.config.variety];
    const g = growthOf(this.config.sowingDate, v.fullDays);
    const rng = mulberry32(hashString(this.config.id));
    const poly = this.config.polygon;
    const c = polygonCentroid(poly);
    const u = this.terrain.contourDir(c); // 行向 = 等高方向
    const w = { x: -u.z, z: u.x }; // 行距方向

    let uMin = Infinity;
    let uMax = -Infinity;
    let wMin = Infinity;
    let wMax = -Infinity;
    for (const p of poly) {
      const pu = (p.x - c.x) * u.x + (p.z - c.z) * u.z;
      const pw = (p.x - c.x) * w.x + (p.z - c.z) * w.z;
      uMin = Math.min(uMin, pu);
      uMax = Math.max(uMax, pu);
      wMin = Math.min(wMin, pw);
      wMax = Math.max(wMax, pw);
    }

    const ps = this.config.plantSpacing;
    const rs = this.config.rowSpacing;
    const channelLines = this.channels.map((ch) => ch.points);
    this.plants = [];

    for (let pw = wMin + rs / 2; pw < wMax; pw += rs) {
      const rowJitter = (rng() - 0.5) * ps * 0.5;
      for (let pu = uMin + ps / 2 + rowJitter; pu < uMax; pu += ps) {
        const ju = (rng() - 0.5) * ps * 0.25;
        const jw = (rng() - 0.5) * rs * 0.25;
        const p = {
          x: c.x + (pu + ju) * u.x + (pw + jw) * w.x,
          z: c.z + (pu + ju) * u.z + (pw + jw) * w.z,
        };
        if (!pointInPolygon(p, poly)) continue;
        if (distToPolygonEdge(p, poly) < RIDGE_MARGIN) continue; // 让开田埂
        if (distToPolylines(p, channelLines) < CHANNEL_MARGIN) continue; // 让开水渠
        const tillers = Math.round(v.tillers[0] + rng() * (v.tillers[1] - v.tillers[0]));
        const height = v.maxHeight * g.factor * (0.88 + 0.24 * rng());
        this.plants.push({
          pos: { x: p.x, y: this.terrain.sample(p.x, p.z), z: p.z },
          height,
          tillers,
          rot: rng() * Math.PI * 2,
          template: nearestTemplate(tillers),
          colorVar: 0.85 + 0.3 * rng(),
          alive: true,
        });
      }
    }
    this.applyTransforms();
  }

  /** 把存活植株写入薄实例缓冲（矩阵 + 品种色） */
  private applyTransforms(): void {
    this.templatePlants = [[], [], []];
    for (const p of this.plants) {
      if (p.alive) this.templatePlants[p.template].push(p);
    }
    const v = VARIETIES[this.config.variety];
    this.meshes.forEach((mesh, ti) => {
      const list = this.templatePlants[ti];
      if (list.length === 0) {
        mesh.thinInstanceSetBuffer('matrix', null, 16);
        mesh.thinInstanceSetBuffer('color', null, 4);
        return;
      }
      const mats = new Float32Array(list.length * 16);
      const cols = new Float32Array(list.length * 4);
      list.forEach((p, i) => {
        const s = 0.55 + p.tillers / 16; // 分蘖多则丛幅大
        Matrix.Compose(
          new Vector3(s, p.height, s),
          Quaternion.RotationAxis(Axis.Y, p.rot),
          // 源网格藏在 y=-1000，实例矩阵是模型空间，需 +1000 抵消回地表
          new Vector3(p.pos.x, p.pos.y + 1000, p.pos.z),
        ).copyToArray(mats, i * 16);
        const cv = p.colorVar;
        cols[i * 4] = v.color[0] * cv;
        cols[i * 4 + 1] = v.color[1] * cv;
        cols[i * 4 + 2] = v.color[2] * cv;
        cols[i * 4 + 3] = 1;
      });
      mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
      mesh.thinInstanceSetBuffer('color', cols, 4, true);
      // 用实例位置重算包围盒，否则拾取射线在源网格（地下）的包围盒处就被挡掉
      mesh.thinInstanceRefreshBoundingInfo(false);
    });
  }

  /** 点选删除单株（穿模/过密处手工点掉） */
  deletePlant(tIdx: number, thinInstanceIndex: number): boolean {
    const p = this.templatePlants[tIdx]?.[thinInstanceIndex];
    if (!p) return false;
    p.alive = false;
    this.applyTransforms();
    return true;
  }

  /** 直接删除指定植株（屏幕最近邻点选用） */
  removePlant(p: Plant): void {
    p.alive = false;
    this.applyTransforms();
  }

  /** 框选稀疏：屏幕矩形内的植株随机去掉约一半，留出空白 */
  thinInRect(
    rect: { x0: number; y0: number; x1: number; y1: number },
    transform: Matrix,
    viewport: { x: number; y: number; width: number; height: number },
  ): number {
    let touched = 0;
    for (const p of this.plants) {
      if (!p.alive) continue;
      const sp = Vector3.Project(
        new Vector3(p.pos.x, p.pos.y + p.height * 0.5, p.pos.z),
        Matrix.IdentityReadOnly,
        transform,
        viewport as never,
      );
      if (sp.x >= rect.x0 && sp.x <= rect.x1 && sp.y >= rect.y0 && sp.y <= rect.y1) {
        touched++;
        if (Math.random() < 0.55) p.alive = false;
      }
    }
    if (touched > 0) this.applyTransforms();
    return touched;
  }

  /** 地形改动后贴地重排 */
  resnap(): void {
    for (const p of this.plants) {
      p.pos.y = this.terrain.sample(p.pos.x, p.pos.z);
    }
    this.applyTransforms();
  }

  stats(): PopulationStats {
    const v = VARIETIES[this.config.variety];
    const g = growthOf(this.config.sowingDate, v.fullDays);
    const alive = this.plants.filter((p) => p.alive);
    const area = polygonArea(this.config.polygon);
    const avgH = alive.length ? alive.reduce((s, p) => s + p.height, 0) / alive.length : 0;
    const avgT = alive.length ? alive.reduce((s, p) => s + p.tillers, 0) / alive.length : 0;
    return {
      fieldId: this.config.id,
      name: this.config.name,
      varietyName: v.name,
      sowingDate: this.config.sowingDate,
      stage: g.stage,
      days: g.days,
      count: alive.length,
      area,
      density: alive.length / area,
      wanPerMu: alive.length / (area / 666.67) / 10000,
      avgHeightCm: avgH * 100,
      avgTillers: avgT,
    };
  }

  setSelected(sel: boolean): void {
    this.ridgeMat.emissiveColor = sel ? new Color3(0.3, 0.24, 0.06) : Color3.Black();
  }

  /** 田埂：沿田块边界的隆起土埂 */
  private buildRidge(): void {
    const path = this.config.polygon.map(
      (p) => new Vector3(p.x, this.terrain.sample(p.x, p.z) + 0.08, p.z),
    );
    path.push(path[0].clone());
    this.ridge = MeshBuilder.CreateTube(
      `ridge-${this.config.id}`,
      { path, radius: 0.26, tessellation: 6 },
      this.scene,
    );
    this.ridgeMat = new StandardMaterial(`ridge-mat-${this.config.id}`, this.scene);
    this.ridgeMat.diffuseColor = new Color3(0.46, 0.37, 0.25);
    this.ridgeMat.specularColor = Color3.Black();
    this.ridge.material = this.ridgeMat;
    this.ridge.isPickable = false;
  }
}
