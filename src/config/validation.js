import { getVisibleFields } from './cardConfig.js'

/**
 * 处置卡提交前校验。
 * 返回 { valid, errors: { 字段key: 错误文案 } }
 */
export function validateCard(form) {
  const errors = {}
  const visibleFields = getVisibleFields(form.mediaType)

  visibleFields.forEach((field) => {
    const item = form.items?.[field.key]
    if (field.type === 'check') {
      if (!item || typeof item.done !== 'boolean') {
        errors[field.key] = `请确认「${field.name}」已做或未做`
      }
    } else if (field.type === 'protection') {
      if (!item?.protectionLevel) {
        errors[field.key] = '请选择防护等级'
      }
    }
  })

  // 业务规则：易燃液体事故，防护等级未选到正压式不能提交
  if (
    form.mediaType === 'flammable_liquid' &&
    form.items?.protection_level?.protectionLevel !== 'positive_pressure'
  ) {
    errors.protection_level = '易燃液体事故必须选用「正压式空气呼吸器」后方可提交'
  }

  if (!form.responderName?.trim()) {
    errors.responderName = '请填写处置人姓名'
  }
  if (!form.signature) {
    errors.signature = '请完成手写签名'
  }

  return { valid: Object.keys(errors).length === 0, errors }
}

/** 完成度（用于首页进度展示），只统计可见字段 */
export function completionRatio(form) {
  const visibleFields = getVisibleFields(form.mediaType)
  if (!visibleFields.length) return 0
  let done = 0
  visibleFields.forEach((field) => {
    const item = form.items?.[field.key]
    if (field.type === 'check') {
      if (typeof item?.done === 'boolean') done += 1
    } else if (item?.protectionLevel) {
      done += 1
    }
  })
  return Math.round((done / visibleFields.length) * 100)
}
