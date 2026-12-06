import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, VertexBuffer, VertexData } from '@babylonjs/core';
import { Vec2 } from './types';

/**
 * 地形：规则网格高度场，支持采样、坡度/等高方向计算和笔刷编辑。
 */
export class Terrain {
  readonly size = 240;
  readonly subdiv = 120;
  mesh: Mesh;
  heights: Float32Array;

  constructor(scene: Scene) {
    const n = this.subdiv + 1;
    this.heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -this.size / 2 + (i / this.subdiv) * this.size;
        const z = -this.size / 2 + (j / this.subdiv) * this.size;
        this.heights[j * n + i] = this.baseHeight(x, z);
      }
    }
    this.mesh = MeshBuilder.CreateGround(
      'terrain',
      { width: this.size, height: this.size, subdivisions: this.subdiv, updatable: true },
      scene,
    );
    const mat = new StandardMaterial('terrain-mat', scene);
    mat.diffuseColor = new Color3(0.4, 0.48, 0.29);
    mat.specularColor = Color3.Black();
    this.mesh.material = mat;
    this.updateMesh();
  }

  private baseHeight(x: number, z: number): number {
    // 整体缓坡 + 两组低频起伏
    return 0.018 * x + 0.9 * Math.sin(x * 0.045) * Math.cos(z * 0.05) + 0.45 * Math.sin(x * 0.11 + z * 0.07);
  }

  /** 双线性插值采样高度 */
  sample(x: number, z: number): number {
    const n = this.subdiv + 1;
    const half = this.size / 2;
    const fx = ((x + half) / this.size) * this.subdiv;
    const fz = ((z + half) / this.size) * this.subdiv;
    const i = Math.max(0, Math.min(this.subdiv - 1, Math.floor(fx)));
    const j = Math.max(0, Math.min(this.subdiv - 1, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - i));
    const tz = Math.max(0, Math.min(1, fz - j));
    const h00 = this.heights[j * n + i];
    const h10 = this.heights[j * n + i + 1];
    const h01 = this.heights[(j + 1) * n + i];
    const h11 = this.heights[(j + 1) * n + i + 1];
    const a = h00 + (h10 - h00) * tx;
    const b = h01 + (h11 - h01) * tx;
    return a + (b - a) * tz;
  }

  /** 等高线方向（垂直于坡度方向）；平地默认东西向 */
  contourDir(c: Vec2): Vec2 {
    const e = 1.5;
    const gx = (this.sample(c.x + e, c.z) - this.sample(c.x - e, c.z)) / (2 * e);
    const gz = (this.sample(c.x, c.z + e) - this.sample(c.x, c.z - e)) / (2 * e);
    const len = Math.hypot(gx, gz);
    if (len < 1e-4) return { x: 1, z: 0 };
    return { x: -gz / len, z: gx / len };
  }

  /** 笔刷：radius 内按余弦衰减抬升/压低 delta（米） */
  applyBrush(x: number, z: number, radius: number, delta: number): void {
    const n = this.subdiv + 1;
    const half = this.size / 2;
    const step = this.size / this.subdiv;
    const i0 = Math.max(0, Math.floor((x - radius + half) / step));
    const i1 = Math.min(this.subdiv, Math.ceil((x + radius + half) / step));
    const j0 = Math.max(0, Math.floor((z - radius + half) / step));
    const j1 = Math.min(this.subdiv, Math.ceil((z + radius + half) / step));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const vx = -half + i * step;
        const vz = -half + j * step;
        const d = Math.hypot(vx - x, vz - z);
        if (d < radius) {
          const w = (Math.cos((d / radius) * Math.PI) + 1) / 2;
          this.heights[j * n + i] += delta * w;
        }
      }
    }
    this.updateMesh();
  }

  /** 把高度场写回网格顶点并重算法线 */
  private updateMesh(): void {
    const positions = this.mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!positions) return;
    for (let k = 0; k < positions.length / 3; k++) {
      positions[k * 3 + 1] = this.sample(positions[k * 3], positions[k * 3 + 2]);
    }
    this.mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, this.mesh.getIndices(), normals);
    this.mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
    this.mesh.refreshBoundingInfo();
  }
}
