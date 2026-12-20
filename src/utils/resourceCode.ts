/**
 * 业务资源编码（jobCode / workflowCode / templateCode / channelCode / calendarCode / windowCode 等）
 * 统一校验与长度约束，与后端 `ValidResourceCode` 注解保持完全一致。
 *
 * 规则：字母开头 + 字母/数字/下划线/连字符；默认最大长度 128 位（依赖作业编码 dependsOnJobCode 单独限 64 位）。
 */

export const RESOURCE_CODE_MAX_LENGTH = 128
export const DEPENDS_ON_JOB_CODE_MAX_LENGTH = 64

export const RESOURCE_CODE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/

/** 按指定最大长度构造业务编码正则（最小长度 1，首字符必须为英文字母） */
export function buildResourceCodePattern(maxLength = RESOURCE_CODE_MAX_LENGTH): RegExp {
  const safeMax = Math.max(1, Math.floor(maxLength))
  if (safeMax === RESOURCE_CODE_MAX_LENGTH) return RESOURCE_CODE_PATTERN
  return new RegExp(`^[a-zA-Z][a-zA-Z0-9_-]{0,${safeMax - 1}}$`)
}

/** 校验业务资源编码是否符合后端 ValidResourceCode 契约 */
export function isValidResourceCode(value: string, maxLength = RESOURCE_CODE_MAX_LENGTH): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLength) return false
  return buildResourceCodePattern(maxLength).test(trimmed)
}
