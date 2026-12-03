/** 将已有状态胶囊类名映射为卡片左侧语义色条类，避免在各移动列表页重复判断状态。 */
export function chipToCardTone(chipClass: string): string {
  switch (chipClass) {
    case 'm-chip--danger':
      return 'm-card--tone-danger'
    case 'm-chip--warning':
      return 'm-card--tone-warning'
    case 'm-chip--success':
      return 'm-card--tone-success'
    case 'm-chip--info':
      return 'm-card--tone-info'
    default:
      return ''
  }
}
