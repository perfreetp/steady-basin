import { FieldConfig, VarietyId } from '../types';
import { CUN, VARIETIES } from '../varieties';

const STYLE = `
  :host {
    position: fixed; left: 12px; top: 12px; width: 262px; z-index: 10;
    font-family: system-ui, "Microsoft YaHei", sans-serif;
  }
  .card {
    background: rgba(18, 26, 20, 0.88); color: #e8f0e4; border-radius: 10px;
    padding: 14px 16px; box-shadow: 0 4px 18px rgba(0,0,0,0.35); backdrop-filter: blur(4px);
  }
  h2 { margin: 0 0 10px; font-size: 15px; letter-spacing: 1px; color: #bfe3a8; }
  .tabs { display: flex; gap: 6px; margin-bottom: 4px; }
  .tabs button {
    flex: 1; padding: 5px 0; border: 1px solid #3c5540; background: transparent;
    color: #cfe0c8; border-radius: 6px; cursor: pointer; font-size: 13px;
  }
  .tabs button.on { background: #4d7c43; border-color: #6fa35f; color: #fff; }
  label { display: block; font-size: 12px; color: #9db894; margin: 10px 0 4px; }
  select, input[type=date] {
    width: 100%; box-sizing: border-box; background: #22301f; color: #e8f0e4;
    border: 1px solid #3c5540; border-radius: 6px; padding: 5px 6px; font-size: 13px;
  }
  input[type=range] { width: 100%; accent-color: #7dbb63; }
  .val { color: #d8eccb; }
  .note { font-size: 11px; color: #7d9478; margin-top: 12px; line-height: 1.6; }
`;

export class ParamPanel extends HTMLElement {
  private fields: FieldConfig[] = [];
  private selected = 0;
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
  }

  setFields(fields: FieldConfig[]): void {
    this.fields = fields;
    this.render();
  }

  private render(): void {
    const f = this.fields[this.selected];
    if (!f) {
      this.root.innerHTML = '';
      return;
    }
    const v = VARIETIES[f.variety];
    this.root.innerHTML = `
      <style>${STYLE}</style>
      <div class="card">
        <h2>作物群体参数</h2>
        <div class="tabs">
          ${this.fields
            .map((fl, i) => `<button data-i="${i}" class="${i === this.selected ? 'on' : ''}">${fl.name}</button>`)
            .join('')}
        </div>
        <label>品种（${v.note}）</label>
        <select id="variety">
          ${Object.values(VARIETIES)
            .map((vd) => `<option value="${vd.id}" ${vd.id === f.variety ? 'selected' : ''}>${vd.name}</option>`)
            .join('')}
        </select>
        <label>播期（改播期，长势整体推移一档）</label>
        <input id="sowing" type="date" value="${f.sowingDate}" min="2026-02-01" max="2026-07-15" />
        <label>株距 <span class="val" id="pv"></span></label>
        <input id="plant" type="range" min="3" max="10" step="0.5" value="${(f.plantSpacing / CUN).toFixed(1)}" />
        <label>行距 <span class="val" id="rv"></span></label>
        <input id="row" type="range" min="4" max="14" step="0.5" value="${(f.rowSpacing / CUN).toFixed(1)}" />
        <div class="note">修改后场景内群体即时重排；行向随地形等高线自动调整，撒布自动避开田埂与水渠。</div>
      </div>`;

    this.root.querySelectorAll('.tabs button').forEach((b) =>
      b.addEventListener('click', (e) => {
        this.selected = Number((e.target as HTMLElement).dataset.i);
        window.dispatchEvent(
          new CustomEvent('field-selected', { detail: { fieldId: this.fields[this.selected].id } }),
        );
        this.render();
      }),
    );

    const updateLabels = () => {
      this.root.getElementById('pv')!.textContent =
        `${(f.plantSpacing / CUN).toFixed(1)} 寸（${Math.round(f.plantSpacing * 100)} cm）`;
      this.root.getElementById('rv')!.textContent =
        `${(f.rowSpacing / CUN).toFixed(1)} 寸（${Math.round(f.rowSpacing * 100)} cm）`;
    };
    updateLabels();

    this.root.getElementById('variety')!.addEventListener('change', (e) => {
      f.variety = (e.target as HTMLSelectElement).value as VarietyId;
      const vd = VARIETIES[f.variety];
      f.plantSpacing = vd.plantCun * CUN; // 切品种带回该品种农艺默认密度
      f.rowSpacing = vd.rowCun * CUN;
      this.emit();
      this.render();
    });
    this.root.getElementById('sowing')!.addEventListener('change', (e) => {
      f.sowingDate = (e.target as HTMLInputElement).value;
      this.emit();
    });
    this.root.getElementById('plant')!.addEventListener('input', (e) => {
      f.plantSpacing = Number((e.target as HTMLInputElement).value) * CUN;
      updateLabels();
      this.emit();
    });
    this.root.getElementById('row')!.addEventListener('input', (e) => {
      f.rowSpacing = Number((e.target as HTMLInputElement).value) * CUN;
      updateLabels();
      this.emit();
    });
  }

  private emit(): void {
    window.dispatchEvent(
      new CustomEvent('field-config-changed', { detail: { fieldId: this.fields[this.selected].id } }),
    );
  }
}

customElements.define('param-panel', ParamPanel);
