/** 移动端作业实例与步骤状态的统一语义色映射；桌面端仍由 constants/status 与 StatusTag 负责。 */
export function jobInstanceStatusChipClass(status?: string | null): string {
  switch (status) {
    case 'SUCCESS':
    case 'COMPLETED':
      return 'm-chip--success'
    case 'RUNNING':
      return 'm-chip--info'
    case 'FAILED':
    case 'CANCELLED':
      return 'm-chip--danger'
    case 'WAITING':
    case 'CREATED':
      return 'm-chip--warning'
    default:
      return ''
  }
}

export function jobStepStatusChipClass(status?: string | null): string {
  if (status === 'SUCCESS' || status === 'COMPLETED') return 'm-chip--success'
  if (status === 'RUNNING') return 'm-chip--info'
  if (status === 'FAILED' || status === 'CANCELLED') return 'm-chip--danger'
  if (status === 'WAITING' || status === 'READY' || status === 'RETRYING') return 'm-chip--warning'
  return ''
}
