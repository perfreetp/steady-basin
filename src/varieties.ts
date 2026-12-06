import { VarietyId } from './types';

/** 1 寸 = 1/30 米 ≈ 3.33cm */
export const CUN = 1 / 30;

export interface VarietyDef {
  id: VarietyId;
  name: string;
  maxHeight: number; // 成熟株高，米
  tillers: [number, number]; // 分蘖数范围
  fullDays: number; // 播种到成熟天数
  color: [number, number, number];
  plantCun: number; // 默认株距（寸）
  rowCun: number; // 默认行距（寸）
  note: string;
}

export const VARIETIES: Record<VarietyId, VarietyDef> = {
  early: {
    id: 'early', name: '早稻', maxHeight: 0.72, tillers: [9, 13], fullDays: 70,
    color: [0.55, 0.74, 0.32], plantCun: 4, rowCun: 6, note: '矮而密，分蘖多',
  },
  mid: {
    id: 'mid', name: '中稻', maxHeight: 1.12, tillers: [6, 9], fullDays: 95,
    color: [0.36, 0.62, 0.27], plantCun: 6, rowCun: 7, note: '高而疏，秆壮',
  },
  late: {
    id: 'late', name: '晚稻', maxHeight: 1.05, tillers: [7, 10], fullDays: 80,
    color: [0.3, 0.56, 0.3], plantCun: 6, rowCun: 8, note: '中高，叶色深',
  },
};

/** 场景基准日期：长势都相对它计算 */
export const SCENE_DATE = new Date(2026, 5, 20); // 2026-06-20

export interface Growth {
  days: number;
  factor: number; // 0.08 ~ 1，株高 = maxHeight * factor
  stage: string;
}

export function growthOf(sowingDate: string, fullDays: number): Growth {
  const [y, m, d] = sowingDate.split('-').map(Number);
  const days = Math.max(0, Math.round((SCENE_DATE.getTime() - new Date(y, m - 1, d).getTime()) / 86400000));
  const t = Math.min(1, days / fullDays);
  const s = t * t * (3 - 2 * t); // smoothstep 生长曲线
  const factor = 0.08 + 0.92 * s;
  const stage = t < 0.18 ? '苗期' : t < 0.42 ? '分蘖期' : t < 0.68 ? '拔节期' : t < 0.9 ? '抽穗期' : '乳熟期';
  return { days, factor, stage };
}
