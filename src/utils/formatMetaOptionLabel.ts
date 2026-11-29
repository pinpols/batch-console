import type { MetaOption } from '@/api/meta'

/**
 * 带点号的稳定标识（指标编码、scope）适合在下拉里同时给出译文和编码。
 * SUCCESS、CRITICAL、EMAIL 这类已有完整译文的封闭枚举不重复显示编码，避免窄下拉把两种文字挤换行。
 */
export function showsMachineCode(value: string): boolean {
  return value.includes('.')
}

/**
 * 渲染 MetaOption 标签:
 *  - 没有独立译文，或封闭枚举 → 只显示译文（没有译文时就是 value）
 *  - 稳定标识 → `译文 (code)`
 *
 * 仅用于下拉选择器的 label;表格徽标保持纯译文。
 */
export function formatMetaOptionLabel(opt: MetaOption): string {
  const label = opt.label || opt.value
  if (!label || label === opt.value || !showsMachineCode(opt.value)) return label
  return `${label} (${opt.value})`
}
