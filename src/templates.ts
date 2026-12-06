import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial } from '@babylonjs/core';
import { mulberry32 } from './geometry';

/** 三个分蘖档位的植株模板（6 / 9 / 12 蘖），株高归一化为约 1，实例按株高缩放 */
export const TEMPLATE_TILLERS = [6, 9, 12];

export function nearestTemplate(tillers: number): number {
  let best = 0;
  let bd = Infinity;
  TEMPLATE_TILLERS.forEach((t, i) => {
    const d = Math.abs(t - tillers);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export function buildPlantTemplates(scene: Scene): Mesh[] {
  const rng = mulberry32(20260620);
  const mat = new StandardMaterial('plant-mat', scene);
  mat.diffuseColor = Color3.White(); // 实例色乘算
  mat.specularColor = Color3.Black();
  mat.emissiveColor = new Color3(0.05, 0.07, 0.03);
  mat.backFaceCulling = false;

  return TEMPLATE_TILLERS.map((n, ti) => {
    const blades: Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const h = 0.75 + rng() * 0.35;
      const blade = MeshBuilder.CreatePlane(
        `blade-${ti}-${i}`,
        { width: 0.05 + rng() * 0.03, height: h, sideOrientation: Mesh.DOUBLESIDE },
        scene,
      );
      blade.position.y = h / 2;
      blade.rotation.x = 0.15 + (i / n) * 0.55 + rng() * 0.2; // 叶相：外倾角逐叶张开
      blade.bakeCurrentTransformIntoVertices();
      blade.rotation.y = (i / n) * Math.PI * 2 + rng() * 0.8;
      blade.bakeCurrentTransformIntoVertices();
      blades.push(blade);
    }
    const merged = Mesh.MergeMeshes(blades, true, true, undefined, false, false)!;
    merged.name = `plant-template-${n}`;
    merged.material = mat;
    merged.setEnabled(false);
    return merged;
  });
}
