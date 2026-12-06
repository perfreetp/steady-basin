export interface Vec2 {
  x: number;
  z: number;
}

export type VarietyId = 'early' | 'mid' | 'late';

export interface FieldConfig {
  id: string;
  name: string;
  polygon: Vec2[];
  variety: VarietyId;
  sowingDate: string; // YYYY-MM-DD
  plantSpacing: number; // 株距，米
  rowSpacing: number; // 行距，米
}

export interface ChannelDef {
  points: Vec2[];
  width: number; // 米
}

export interface Plant {
  pos: { x: number; y: number; z: number };
  height: number; // 米
  tillers: number;
  rot: number;
  template: number;
  colorVar: number;
  alive: boolean;
}

export interface PopulationStats {
  fieldId: string;
  name: string;
  varietyName: string;
  sowingDate: string;
  stage: string;
  days: number;
  count: number;
  area: number;
  density: number; // 株/m²
  wanPerMu: number; // 万株/亩
  avgHeightCm: number;
  avgTillers: number;
}

export type EditorMode = 'browse' | 'delete' | 'thin' | 'raise' | 'lower';
