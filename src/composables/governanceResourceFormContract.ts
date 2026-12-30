import type { FormRules } from 'element-plus'
import { RESOURCE_CODE_PATTERN } from '@/utils/resourceCode'

export type TranslateFn = (key: string, params?: Record<string, unknown>) => string

/** 业务日历与批次窗口共用的常用 IANA 时区预置项（支持手输扩展）。 */
export const GOVERNANCE_TIMEZONE_OPTIONS = [
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Singapore',
  'UTC',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
] as const

/** 构造业务日历创建/编辑表单的统一校验规则（资源管理与作业配置现场创建共用）。 */
export function buildGovernanceCalendarRules(
  t: TranslateFn,
  options: { editing?: boolean } = {},
): FormRules {
  const editing = options.editing === true
  return {
    calendarCode: editing
      ? []
      : [
          {
            required: true,
            message: t('jobConfigBasic.miniCalendarCodeRequired'),
            trigger: ['blur', 'change'],
          },
          {
            pattern: RESOURCE_CODE_PATTERN,
            message: t('jobConfigBasic.miniCalendarCodePattern'),
            trigger: 'blur',
          },
        ],
    calendarName: [
      {
        required: true,
        message: t('jobConfigBasic.miniCalendarNameRequired'),
        trigger: ['blur', 'change'],
      },
      {
        validator: (_rule, value: unknown, callback) => {
          const text = typeof value === 'string' ? value.trim() : ''
          if (!text) {
            callback(new Error(t('jobConfigBasic.miniCalendarNameRequired')))
            return
          }
          if (text.length > 256) {
            callback(new Error(t('common.maxLength', { max: 256 })))
            return
          }
          callback()
        },
        trigger: 'blur',
      },
    ],
    timezone: [
      { required: true, message: t('jobConfigBasic.miniTimezoneRequired'), trigger: 'change' },
      {
        validator: (_rule, value: unknown, callback) => {
          if (typeof value === 'string' && value.length > 64) {
            callback(new Error(t('common.maxLength', { max: 64 })))
          } else {
            callback()
          }
        },
        trigger: 'change',
      },
    ],
  }
}

/** 构造批次窗口创建/编辑表单的统一校验规则（资源管理与作业配置现场创建共用）。 */
export function buildGovernanceBatchWindowRules(
  t: TranslateFn,
  options: { editing?: boolean } = {},
): FormRules {
  const editing = options.editing === true
  return {
    windowCode: editing
      ? []
      : [
          {
            required: true,
            message: t('jobConfigBasic.miniWindowCodeRequired'),
            trigger: ['blur', 'change'],
          },
          {
            pattern: RESOURCE_CODE_PATTERN,
            message: t('jobConfigBasic.miniCalendarCodePattern'),
            trigger: 'blur',
          },
        ],
    windowName: [
      {
        validator: (_rule, value: unknown, callback) => {
          const text = typeof value === 'string' ? value.trim() : ''
          if (text && text.length > 256) {
            callback(new Error(t('common.maxLength', { max: 256 })))
            return
          }
          callback()
        },
        trigger: 'blur',
      },
    ],
    timezone: [
      { required: true, message: t('jobConfigBasic.miniTimezoneRequired'), trigger: 'change' },
      {
        validator: (_rule, value: unknown, callback) => {
          if (typeof value === 'string' && value.length > 64) {
            callback(new Error(t('common.maxLength', { max: 64 })))
          } else {
            callback()
          }
        },
        trigger: 'change',
      },
    ],
    startTime: [
      { required: true, message: t('jobConfigBasic.miniWindowStartRequired'), trigger: 'change' },
    ],
    endTime: [
      { required: true, message: t('jobConfigBasic.miniWindowEndRequired'), trigger: 'change' },
    ],
  }
}
