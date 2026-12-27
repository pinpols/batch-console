import { describe, expect, it } from 'vitest'
import {
  PIPELINE_STAGE_ICONS,
  WORKER_TYPE_ICONS,
  resolveExecutionStepIcon,
  resolveWorkerTypeIcon,
} from './semanticIcons'

describe('semanticIcons 5 类 Worker 与 17 类阶段语义图标单一事实源', () => {
  it('5 类 Worker/作业域各自拥有独立图标，且 Bundle/General 映射到对应域', () => {
    const core = ['IMPORT', 'EXPORT', 'PROCESS', 'DISPATCH', 'ATOMIC'] as const
    const icons = core.map((k) => resolveWorkerTypeIcon(k))
    expect(new Set(icons).size).toBe(5)
    expect(resolveWorkerTypeIcon('BUNDLE_IMPORT')).toBe(WORKER_TYPE_ICONS.IMPORT)
    expect(resolveWorkerTypeIcon('BUNDLE_EXPORT')).toBe(WORKER_TYPE_ICONS.EXPORT)
    expect(resolveWorkerTypeIcon('BUNDLE_DISPATCH')).toBe(WORKER_TYPE_ICONS.DISPATCH)
    expect(resolveWorkerTypeIcon('GENERAL')).toBe(WORKER_TYPE_ICONS.ATOMIC)
  })

  it('17 类系统流水线阶段均解析到各自专属图标，不再退化为 JOB CPU 图标', () => {
    const jobIcon = resolveExecutionStepIcon('JOB', 'MY_CUSTOM_JOB')
    expect(Object.keys(PIPELINE_STAGE_ICONS)).toHaveLength(17)
    for (const stage of Object.keys(PIPELINE_STAGE_ICONS)) {
      const icon = resolveExecutionStepIcon('STAGE', stage)
      expect(icon).toBe(PIPELINE_STAGE_ICONS[stage])
      expect(icon).not.toBe(jobIcon)
    }
    expect(resolveExecutionStepIcon('WAIT_FILE', 'WAIT_FILE')).not.toBe(jobIcon)
    expect(resolveExecutionStepIcon('STEP', 'UNKNOWN_STEP')).not.toBe(jobIcon)
  })
})
