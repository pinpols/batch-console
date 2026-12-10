export interface AlertSeverityMeta {
  color: string
  soft: string
}

/**
 * 告警严重度视觉映射：CRITICAL/ERROR/P0 用危险色，WARN/WARNING/P1 用警告色，
 * INFO 与未知级别使用中性灰，保证浅色、深色卡片上轮廓都清晰。
 */
export function alertSeverityMeta(sev: string | null | undefined): AlertSeverityMeta {
  const s = String(sev ?? '').toUpperCase()
  if (s === 'CRITICAL' || s === 'ERROR' || s === 'P0') {
    return {
      color: 'var(--color-danger)',
      soft: 'color-mix(in srgb, var(--color-danger) 12%, transparent)',
    }
  }
  if (s === 'WARN' || s === 'WARNING' || s === 'P1') {
    return {
      color: 'var(--color-warning)',
      soft: 'color-mix(in srgb, var(--color-warning) 12%, transparent)',
    }
  }
  return {
    color: 'var(--color-text-secondary)',
    soft: 'var(--color-bg-subtle)',
  }
}
