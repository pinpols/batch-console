import type { FormRules } from 'element-plus'
import type { ConsoleConfigReleaseResponse } from '@/types/console-api'
import { fmtDatetime } from '@/utils/datetime'
import { parseJsonSafe } from '@/utils/safeJson'

type StatusTone = 'success' | 'warning' | 'muted'
type Translate = (key: string) => string
type HasTranslation = (key: string) => boolean

export function configReleaseStatusTone(status?: string | null): StatusTone {
  const normalizedStatus = String(status ?? '').toUpperCase()
  if (normalizedStatus === 'PUBLISHED') return 'success'
  if (['DRAFT', 'GRAY', 'ROLLING_BACK'].includes(normalizedStatus)) return 'warning'
  return 'muted'
}

export function createConfigReleaseStatusLabel(
  translate: Translate,
  hasTranslation: HasTranslation,
) {
  return (status?: string | null): string => {
    const normalizedStatus = String(status ?? '')
    if (!normalizedStatus) return '—'
    const key = `enum.configStatus.${normalizedStatus}`
    return hasTranslation(key) ? translate(key) : normalizedStatus
  }
}

export function resolveConfigReleaseEnumLabel(
  translate: Translate,
  hasTranslation: HasTranslation,
  group: string,
  value?: string | null,
): string {
  const v = String(value ?? '')
  if (!v) return '—'
  const key = `configReleaseList.${group}.${v}`
  return hasTranslation(key) ? translate(key) : v
}

export function buildConfigReleasePanelInfoItems(
  row: ConsoleConfigReleaseResponse | null,
  translate: Translate,
  hasTranslation: HasTranslation,
) {
  if (!row) return []
  const enumLabel = (group: string, value?: string | null) =>
    resolveConfigReleaseEnumLabel(translate, hasTranslation, group, value)
  return [
    { label: translate('configReleaseList.colType'), value: row.configType || '—' },
    {
      label: translate('configReleaseList.configSource'),
      value: enumLabel('configSourceEnum', row.configSource),
    },
    {
      label: translate('configReleaseList.activationMode'),
      value: enumLabel('activationEnum', row.activationMode),
    },
    {
      label: translate('configReleaseList.restartRequired'),
      value: row.restartRequired ? translate('common.yes') : translate('common.no'),
    },
    {
      label: translate('configReleaseList.applyConfirmationStatus'),
      value: enumLabel('applyConfirmationEnum', row.applyConfirmationStatus),
    },
    { label: translate('configReleaseList.colPublishedAt'), value: fmtDatetime(row.publishedAt) },
    {
      label: translate('configReleaseList.colEffectiveFrom'),
      value: fmtDatetime(row.effectiveFromAt),
    },
    {
      label: translate('configReleaseList.colEffectiveTo'),
      value: fmtDatetime(row.effectiveToAt),
    },
    { label: translate('configReleaseList.colRolledBackAt'), value: fmtDatetime(row.rolledBackAt) },
  ]
}

export function createConfigReleaseFormRules(translate: Translate): FormRules {
  return {
    configKey: [
      { required: true, message: translate('configReleaseList.ruleCreateKey'), trigger: 'blur' },
    ],
    configType: [
      { required: true, message: translate('configReleaseList.ruleCreateType'), trigger: 'blur' },
    ],
    configName: [
      { required: true, message: translate('configReleaseList.ruleCreateName'), trigger: 'blur' },
    ],
    configPayloadJson: [
      {
        required: true,
        message: translate('configReleaseList.ruleCreatePayload'),
        trigger: 'blur',
      },
      {
        validator: (_rule, value: string, callback) => {
          try {
            const parsed = parseJsonSafe(value)
            if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
              const errorMessage = translate('configReleaseList.ruleCreatePayloadObject')
              callback(new Error(errorMessage))
              return
            }
            callback()
          } catch {
            const errorMessage = translate('configReleaseList.ruleCreatePayloadJson')
            callback(new Error(errorMessage))
          }
        },
        trigger: 'blur',
      },
    ],
  }
}
