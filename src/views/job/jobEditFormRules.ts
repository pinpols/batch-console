/**
 * 作业定义编辑表单共享的校验规则与更新请求构造器。
 *
 * 由列表页 `useJobDefinitionEditDrawer` 与详情页 `JobDefinitionEditDrawer` 共用，
 * 确保两处编辑入口字段规则与后端 `JobDefinitionUpdateRequest` 映射保持单一事实源。
 */
import type { FormItemRule, FormRules } from 'element-plus'
import { parseJsonSafe } from '@/utils/safeJson'
import type { JobDefinitionUpdateRequest } from '@/types/console-api'
import type { JobEditFormState } from './jobEditFormTypes'

export type JobEditTranslate = (key: string, params?: Record<string, unknown>) => string

export function createRequiredRule(message: string): FormItemRule {
  return { required: true, message, trigger: ['blur', 'change'] }
}

export function createWatermarkRule(
  getExecutionMode: () => string,
  t: JobEditTranslate,
): FormItemRule {
  return {
    validator: (_rule, value: unknown, callback) => {
      if (getExecutionMode() !== 'INCREMENTAL') return callback()
      const trimmed = typeof value === 'string' ? value.trim() : ''
      if (!trimmed) {
        const errorMessage = t('jobDefinitionList.ruleWatermarkRequired')
        return callback(new Error(errorMessage))
      }
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(trimmed)) {
        const errorMessage = t('jobDefinitionList.ruleWatermarkPattern')
        return callback(new Error(errorMessage))
      }
      return callback()
    },
    trigger: 'blur',
  }
}

export function createJobEditFormRules(
  editForm: Pick<JobEditFormState, 'executionMode'>,
  t: JobEditTranslate,
): FormRules {
  // paramSchema / defaultParams 是 JSON 字符串，非空时必须语法合法，否则后端返回 500
  const jsonValidator = (
    _rule: unknown,
    value: string | undefined,
    callback: (err?: Error) => void,
  ) => {
    if (!value || !value.trim()) return callback()
    try {
      parseJsonSafe(value)
      callback()
    } catch {
      const errorMessage = t('jobConfigBasic.ruleInvalidJson')
      callback(new Error(errorMessage))
    }
  }

  return {
    jobName: [createRequiredRule(t('jobDefinitionList.ruleJobNameRequired'))],
    executionMode: [
      {
        required: true,
        message: t('jobDefinitionList.ruleExecutionModeRequired'),
        trigger: 'change',
      },
    ],
    watermarkField: [createWatermarkRule(() => editForm.executionMode, t)],
    paramSchema: [{ validator: jsonValidator, trigger: 'blur' }],
    defaultParams: [{ validator: jsonValidator, trigger: 'blur' }],
  }
}

export function buildJobEditUpdateRequest(
  editForm: JobEditFormState,
  tenantId: string,
  canManageSystem: boolean,
  expectedVersion?: number,
): JobDefinitionUpdateRequest {
  return {
    tenantId,
    ...(typeof expectedVersion === 'number' &&
    Number.isInteger(expectedVersion) &&
    expectedVersion > 0
      ? { expectedVersion }
      : {}),
    jobName: editForm.jobName.trim() || undefined,
    bizType: editForm.bizType.trim() || undefined,
    ...(canManageSystem
      ? {
          workerGroup: editForm.workerGroup.trim() || undefined,
          queueCode: editForm.queueCode || undefined,
        }
      : {}),
    dagEnabled: editForm.dagEnabled,
    shardStrategy: editForm.shardStrategy.trim() || undefined,
    executionMode: editForm.executionMode,
    // 仅 INCREMENTAL 时回写值；其它模式回写空串让后端清空水位字段
    watermarkField: editForm.executionMode === 'INCREMENTAL' ? editForm.watermarkField.trim() : '',
    retryPolicy: editForm.retryPolicy.trim() || undefined,
    retryMaxCount: editForm.retryMaxCount,
    timeoutSeconds: editForm.timeoutSeconds,
    executionHandler: editForm.executionHandler.trim() || undefined,
    paramSchema: editForm.paramSchema.trim() || undefined,
    defaultParams: editForm.defaultParams.trim() || undefined,
    priority: editForm.priority,
    // 启停由独立开关接口维护，普通编辑不回写 enabled，避免并发停用后被旧表单重新启用
    description: editForm.description.trim() || undefined,
  }
}

export { isVersionConflictError } from '@/utils/versionConflict'
