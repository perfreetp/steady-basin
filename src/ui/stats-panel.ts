import { PopulationStats } from '../types';

const STYLE = `
  :host {
    position: fixed; right: 12px; top: 12px; width: 330px; z-index: 10;
    font-family: system-ui, "Microsoft YaHei", sans-serif;
  }
  .card {
    background: rgba(18, 26, 20, 0.88); color: #e8f0e4; border-radius: 10px;
    padding: 14px 16px; box-shadow: 0 4px 18px rgba(0,0,0,0.35); backdrop-filter: blur(4px);
  }
  h2 { margin: 0 0 10px; font-size: 15px; letter-spacing: 1px; color: #bfe3a8; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 5px 4px; text-align: right; border-bottom: 1px solid #2c3d2a; white-space: nowrap; }
  th:first-child, td:first-child { text-align: left; }
  th { color: #9db894; font-weight: 500; }
  .total td { color: #ffe9a8; border-bottom: none; }
  .sub { color: #7d9478; font-size: 11px; }
`;

export class StatsPanel extends HTMLElement {
  private root: ShadowRoot;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    this.root.innerHTML = `<style>${STYLE}</style><div class="card"><h2>群体统计</h2><div class="sub">生成中…</div></div>`;
    window.addEventListener('stats-update', (e) => {
      this.render((e as CustomEvent<PopulationStats[]>).detail);
    });
  }

  private render(stats: PopulationStats[]): void {
    const rows = stats
      .map(
        (s) => `
      <tr>
        <td>${s.name}<div class="sub">${s.varietyName} · ${s.sowingDate} 播 · ${s.stage}</div></td>
        <td>${s.count}</td>
        <td>${s.density.toFixed(1)} 株/m²<br><span class="sub">${s.wanPerMu.toFixed(1)} 万株/亩</span></td>
        <td>${s.avgHeightCm.toFixed(0)} cm<br><span class="sub">分蘖 ${s.avgTillers.toFixed(1)}</span></td>
      </tr>`,
      )
      .join('');
    const totalCount = stats.reduce((s, x) => s + x.count, 0);
    const totalArea = stats.reduce((s, x) => s + x.area, 0);
    this.root.innerHTML = `
      <style>${STYLE}</style>
      <div class="card">
        <h2>群体统计</h2>
        <table>
          <thead><tr><th>田块</th><th>株数</th><th>密度</th><th>预估株高</th></tr></thead>
          <tbody>
            ${rows}
            <tr class="total">
              <td>合计（${(totalArea / 666.67).toFixed(1)} 亩）</td>
              <td>${totalCount}</td>
              <td>${(totalCount / totalArea).toFixed(1)} 株/m²</td>
              <td>—</td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }
}

customElements.define('stats-panel', StatsPanel);
