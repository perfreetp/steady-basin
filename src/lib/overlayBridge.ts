// 中间叠加窗 Konva 控制器向业务层暴露的桥接（避免组件与导出模块循环依赖）
import type { Pt } from '../types';

export interface OverlayApi {
  /** 把世界坐标点移到视口中心 */
  focusWorld(p: Pt): void;
  /** 自适应到完整世界图幅并导出当前叠加画面 dataURL（用于图版） */
  captureBoard(): Promise<string>;
  /** 复位视图到全图 */
  fitView(): void;
}

export const overlayBridge: { current: OverlayApi | null } = { current: null };
