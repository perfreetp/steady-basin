import { EditorMode } from '../types';

const MODES: [EditorMode, string][] = [
  ['browse', '浏览'],
  ['delete', '删除单株'],
  ['thin', '框选稀疏'],
  ['raise', '抬升地形'],
  ['lower', '压低地形'],
];

const HINTS: Record<EditorMode, string> = {
  browse: '拖动旋转视角，滚轮缩放；左侧面板调参，群体即时重排',
  delete: '点击单株删除——用于点掉穿进田埂、水渠或过密的植株',
  thin: '按住左键拖出矩形，框内约半数植株被稀疏，留出空白',
  raise: '在地面按住拖动，抬升地形；松手后群体自动贴地重排',
  lower: '在地面按住拖动，压低地形；松手后群体自动贴地重排',
};

const STYLE = `
  :host {
    position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 10;
    font-family: system-ui, "Microsoft YaHei", sans-serif; text-align: center;
  }
  .bar {
    display: flex; gap: 6px; background: rgba(18, 26, 20, 0.88); border-radius: 10px;
    padding: 8px 10px; box-shadow: 0 4px 18px rgba(0,0,0,0.35); backdrop-filter: blur(4px);
  }
  button {
    padding: 6px 12px; border: 1px solid #3c5540; background: transparent; color: #cfe0c8;
    border-radius: 6px; cursor: pointer; font-size: 13px; white-space: nowrap;
  }
  button.on { background: #4d7c43; border-color: #6fa35f; color: #fff; }
  .sep { width: 1px; background: #3c5540; margin: 2px 2px; }
  .hint { margin-top: 6px; font-size: 12px; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,0.6); }
`;

export class ToolBar extends HTMLElement {
  private mode: EditorMode = 'browse';
  private view: 'persp' | 'top' = 'persp';
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    this.render();
  }

  private render(): void {
    this.root.innerHTML = `
      <style>${STYLE}</style>
      <div class="bar">
        ${MODES.map(([m, label]) => `<button data-mode="${m}" class="${m === this.mode ? 'on' : ''}">${label}</button>`).join('')}
        <div class="sep"></div>
        <button data-view="persp" class="${this.view === 'persp' ? 'on' : ''}">透视</button>
        <button data-view="top" class="${this.view === 'top' ? 'on' : ''}">俯瞰</button>
      </div>
      <div class="hint">${HINTS[this.mode]}</div>`;

    this.root.querySelectorAll('[data-mode]').forEach((b) =>
      b.addEventListener('click', (e) => {
        this.mode = (e.target as HTMLElement).dataset.mode as EditorMode;
        window.dispatchEvent(new CustomEvent('mode-changed', { detail: { mode: this.mode } }));
        this.render();
      }),
    );
    this.root.querySelectorAll('[data-view]').forEach((b) =>
      b.addEventListener('click', (e) => {
        this.view = (e.target as HTMLElement).dataset.view as 'persp' | 'top';
        window.dispatchEvent(new CustomEvent('view-changed', { detail: { view: this.view } }));
        this.render();
      }),
    );
  }
}

customElements.define('tool-bar', ToolBar);
