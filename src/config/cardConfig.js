/**
 * 处置介质与处置卡字段配置
 *
 * 字段通过 visibleWhen 控制在不同介质下的显隐：
 *  - 不写 visibleWhen 表示所有介质都显示
 *  - visibleWhen.media 指定仅在哪些介质下显示
 *
 * 提交前的业务级校验（如易燃液体必须选到正压式防护）见 validation.js
 */

export const MEDIA_TYPES = [
  {
    code: 'liquid_chlorine',
    name: '液氯',
    icon: '☣️',
    desc: '剧毒气体，强氧化性、强腐蚀性',
    hazardLevel: '剧毒',
  },
  {
    code: 'liquid_ammonia',
    name: '液氨',
    icon: '🧪',
    desc: '有毒、可燃、具刺激性，易溶于水',
    hazardLevel: '有毒',
  },
  {
    code: 'flammable_liquid',
    name: '易燃液体',
    icon: '🔥',
    desc: '易燃蒸气与空气可形成爆炸性混合物',
    hazardLevel: '易燃',
  },
]

export const mediaName = (code) =>
  MEDIA_TYPES.find((m) => m.code === code)?.name ?? code

/**
 * 防护等级选项
 * positive_pressure 为正压式（最高等级）
 */
export const PROTECTION_LEVELS = [
  { value: 'level_c', label: 'C级 · 简易防护' },
  { value: 'level_b', label: 'B级 · 隔绝式防护服' },
  { value: 'positive_pressure', label: 'A级 · 正压式空气呼吸器' },
]

export const protectionLabel = (value) =>
  PROTECTION_LEVELS.find((p) => p.value === value)?.label ?? value

/**
 * 处置卡检查项定义
 * type=check 时为「已做 / 未做」二态项，可附一张现场照片
 */
export const CARD_FIELDS = [
  {
    key: 'wind_direction',
    name: '风向判断',
    type: 'check',
    guidance: '观察风向标/抛撒轻物确定风向，人员向上风向、地势高处转移',
  },
  {
    key: 'warning_radius',
    name: '警戒半径',
    type: 'check',
    guidance: '按介质隔离距离划定警戒区，设置警戒带与警示标志',
  },
  {
    key: 'leak_equipment',
    name: '堵漏器材',
    type: 'check',
    guidance: '准备木楔、堵漏带、堵漏夹具、防爆工具等专用器材',
  },
  {
    key: 'neutralizing_agent',
    name: '中和药剂',
    type: 'check',
    guidance: '液氯用碱液（氢氧化钠/石灰水）吸收中和，禁止直接用水冲泄漏点',
  },
  {
    key: 'spray_dilution',
    name: '喷淋稀释',
    type: 'check',
    guidance: '启用雾状水/喷淋幕对泄漏蒸气进行稀释吸收，禁止用直流水冲击液氨',
    visibleWhen: { media: ['liquid_ammonia'] },
  },
  {
    key: 'protection_level',
    name: '防护等级',
    type: 'protection',
    guidance: '根据介质毒性与现场浓度选择防护等级；易燃液体事故必须使用正压式',
  },
]

/** 取某介质下实际可见的字段 */
export function getVisibleFields(mediaCode) {
  return CARD_FIELDS.filter(
    (f) => !f.visibleWhen || f.visibleWhen.media.includes(mediaCode),
  )
}

export const fieldName = (key) =>
  CARD_FIELDS.find((f) => f.key === key)?.name ?? key
