/**
 * 全局主题令牌 —— 全系统唯一的配色来源。
 * 新增一个流域品牌色：只需在 BASIN_THEMES 里加一个键值对，其余什么都不用改
 * （theme store 会据此自动生成 CSS 变量与切换器选项）。
 *
 * 结构约定：
 *   SEMANTIC[light|dark]    中性表面/文本/边框等语义变量
 *   LEVEL_TOKENS[level][light|dark]  水情分级色（正常/警戒/保证…）
 *   BASIN_THEMES[slug][light|dark]   各流域品牌色
 */

export const LIGHT = 'light'
export const DARK = 'dark'

/** 中性语义变量（亮/暗两套） */
export const SEMANTIC = {
  light: {
    'bg': '#f4f7fb',
    'bg-elevated': '#ffffff',
    'surface': '#ffffff',
    'surface-2': '#f0f4fa',
    'border': '#dde5f0',
    'text': '#1c2733',
    'text-2': '#5a6b7f',
    'text-3': '#8aa0b5',
    'shadow': '0 6px 20px rgba(28, 39, 51, 0.08)',
    'skeleton-base': '#e6edf5',
    'skeleton-highlight': '#f6f9fd',
    'header-text': '#ffffff'
  },
  dark: {
    'bg': '#0f1620',
    'bg-elevated': '#16202e',
    'surface': '#182434',
    'surface-2': '#1f2e42',
    'border': '#2c3e55',
    'text': '#e6eef8',
    'text-2': '#a7b8cc',
    'text-3': '#7488a0',
    'shadow': '0 6px 20px rgba(0, 0, 0, 0.35)',
    'skeleton-base': '#223044',
    'skeleton-highlight': '#2c3d54',
    'header-text': '#ffffff'
  }
}

/**
 * 水情分级语义色。超警戒站点的醒目色条、徽章、走势图阈值线全部引用这些变量。
 */
export const LEVEL_TOKENS = {
  normal: {
    label: '正常',
    light: { color: '#1f9d63', soft: '#e3f6ec', onSoft: '#12714a' },
    dark: { color: '#3ddc97', soft: 'rgba(61,220,151,0.14)', onSoft: '#7ff0bd' }
  },
  attention: {
    label: '关注',
    light: { color: '#d9820b', soft: '#fdf1dd', onSoft: '#a76205' },
    dark: { color: '#ffb84d', soft: 'rgba(255,184,77,0.15)', onSoft: '#ffd08a' }
  },
  warning: {
    label: '超警戒',
    light: { color: '#e0492d', soft: '#fde7e2', onSoft: '#b5341d' },
    dark: { color: '#ff7a5c', soft: 'rgba(255,122,92,0.16)', onSoft: '#ffa48d' }
  },
  guarantee: {
    label: '超保证',
    light: { color: '#b31942', soft: '#fbe2e9', onSoft: '#8e1134' },
    dark: { color: '#ff5c8a', soft: 'rgba(255,92,138,0.17)', onSoft: '#ff97b5' }
  }
}

export const LEVEL_ORDER = ['normal', 'attention', 'warning', 'guarantee']

/**
 * 流域品牌色。slug 与数据库 basins.slug 对应。
 * brand   主品牌色（按钮、链接、头部渐变起点）
 * brand-2 渐变辅色（头部横幅）
 * soft    品牌色浅底（选中标签等）
 */
export const BASIN_THEMES = {
  yangtze: {
    name: '长江流域',
    light: { brand: '#0b6e99', 'brand-2': '#1296c8', soft: '#e1f1f8', 'on-soft': '#0a5577' },
    dark: { brand: '#45b6e8', 'brand-2': '#2a86c4', soft: 'rgba(69,182,232,0.15)', 'on-soft': '#9cdcf7' }
  },
  yellow: {
    name: '黄河流域',
    light: { brand: '#b07614', 'brand-2': '#d99a2b', soft: '#f8efdd', 'on-soft': '#85580d' },
    dark: { brand: '#e3b458', 'brand-2': '#c08a2e', soft: 'rgba(227,180,88,0.15)', 'on-soft': '#f0d190' }
  },
  huaihe: {
    name: '淮河流域',
    light: { brand: '#1f7a5a', 'brand-2': '#2fa37b', soft: '#e0f3ec', 'on-soft': '#145a42' },
    dark: { brand: '#4cc99c', 'brand-2': '#2f9a76', soft: 'rgba(76,201,156,0.15)', 'on-soft': '#93e4c5' }
  },
  pearl: {
    name: '珠江流域',
    light: { brand: '#7a3fb2', 'brand-2': '#a05fd4', soft: '#f0e6f9', 'on-soft': '#5d2d8c' },
    dark: { brand: '#b98cf0', 'brand-2': '#9466d1', soft: 'rgba(185,140,240,0.16)', 'on-soft': '#d4b8f7' }
  }
}

/** 根据当前亮暗模式拼出一份完整 CSS 变量表（theme store 注入用） */
export function buildThemeStylesheet() {
  const lines = []
  for (const mode of [LIGHT, DARK]) {
    const vars = Object.entries(SEMANTIC[mode])
      .map(([k, v]) => `--${k}: ${v};`)
      .join(' ')
    lines.push(`:root[data-theme="${mode}"] { color-scheme: ${mode === DARK ? 'dark' : 'light'}; ${vars} }`)

    for (const [level, tok] of Object.entries(LEVEL_TOKENS)) {
      const lv = Object.entries(tok[mode])
        .map(([k, v]) => `--level-${level}-${k.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${v};`)
        .join(' ')
      lines.push(`:root[data-theme="${mode}"] { ${lv} }`)
    }

    for (const [slug, theme] of Object.entries(BASIN_THEMES)) {
      const bv = Object.entries(theme[mode]).map(([k, v]) => `--${k}: ${v};`).join(' ')
      lines.push(`:root[data-theme="${mode}"][data-basin="${slug}"] { ${bv} }`)
    }
  }
  return lines.join('\n')
}
