/**
 * 作业定义列表页新建/编辑抽屉的状态、校验规则、脏表单保护与提交编排。
 *
 * 从 `JobDefinitionList.vue` 抽离，控制单文件体积并保持抽屉写操作逻辑内聚。
 */
import { computed, reactive, ref, watch, type Ref } from 'vue'
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'
import { ElMessage, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'
import { jobApi } from '@/api/job'
import { useDirtyForm } from '@/composables/useDirtyForm'
import { useDrawerAutoClose } from '@/composables/useDrawerAutoClose'
import { useFormFocus } from '@/composables/useFormFocus'
import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
import { trimmedText } from '@/utils/trimmedText'
import {
  type JobEditFormState,
  createEmptyJobDefinitionCreateForm,
  createEmptyJobEditForm,
  jobResponseToEditForm,
} from './jobEditFormTypes'

export interface UseJobDefinitionEditDrawerOptions {
  route: RouteLocationNormalizedLoaded
  router: Router
  getTenantId: () => string
  filters: {
    tenantId: string
    jobCode: string
  }
  page: Ref<number>
  canMutateConfig: Ref<boolean>
  canManageSystem: Ref<boolean>
  refetch: () => Promise<unknown>
  t: (key: string, params?: Record<string, unknown>) => string
}

// jobCode 格式:字母开头 + 字母/数字/下划线/连字符,长度 ≤ 128。
// 不限制时用户可以输入含空格的字符串,后端可入库但 URL 解码 / 路由会出错。
const JOB_CODE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,127}$/

function rulesRequired(message: string): FormItemRule {
  return { required: true, message, trigger: ['blur', 'change'] }
}

export function useJobDefinitionEditDrawer(options: UseJobDefinitionEditDrawerOptions) {
  const { route, router, getTenantId, filters, page, canMutateConfig, canManageSystem, refetch, t } =
    options

  // 查看统一到详情页（/jobs/definitions/:id），列表抽屉只负责新建与编辑
  const jdVisible = ref(false)
  const jdMode = ref<'edit' | 'create'>('create')

  const editFormRef = ref<FormInstance>()
  const editSaving = ref(false)
  const editingId = ref<number | null>(null)
  const editingTenantId = ref('')
  const editingJobCode = ref('')
  const editForm = reactive<JobEditFormState>(createEmptyJobEditForm())

  const createFormRef = ref<FormInstance>()
  const createSaving = ref(false)
  const createForm = reactive(createEmptyJobDefinitionCreateForm())

  // 路由变化时自动关闭抽屉,避免跳到目标页 drawer 还罩着
  useDrawerAutoClose([jdVisible])

  // 脏数据保护:抽屉关闭前若有未保存修改弹 confirm,避免点 Esc 丢失输入
  const createDirty = useDirtyForm(() => createForm, {
    enabled: () => jdVisible.value && jdMode.value === 'create',
  })
  const editDirty = useDirtyForm(() => editForm, {
    enabled: () => jdVisible.value && jdMode.value === 'edit',
  })
  useFormFocus(createFormRef, () => jdVisible.value && jdMode.value === 'create')
  useFormFocus(editFormRef, () => jdVisible.value && jdMode.value === 'edit')

  const jdTitle = computed(() => {
    if (jdMode.value === 'create') return t('jobDefinitionList.jdDrawerCreateTitle')
    return editingJobCode.value
  })

  const jdPill = computed(() => {
    if (jdMode.value === 'create') return null
    const enabled = editForm.enabled
    return {
      text: enabled ? t('jobDefinitionList.optEnabled') : t('jobDefinitionList.optDisabled'),
      on: !!enabled,
    }
  })

  async function onJdClose() {
    if (jdMode.value === 'create') {
      if (createSaving.value) return
      if (!(await createDirty.confirmDiscard())) return
    } else if (jdMode.value === 'edit') {
      if (editSaving.value) return
      if (!(await editDirty.confirmDiscard())) return
    }
    jdVisible.value = false
  }

  async function onJdCancel() {
    await onJdClose()
  }

  function onJdSave() {
    if (jdMode.value === 'create') void submitCreate()
    else if (jdMode.value === 'edit') void submitEdit()
  }

  const watermarkRule: FormItemRule = {
    validator: (_rule, value: unknown, callback) => {
      if (editForm.executionMode !== 'INCREMENTAL') return callback()
      const v = typeof value === 'string' ? value.trim() : ''
      if (!v) {
        const errorMessage = t('jobDefinitionList.ruleWatermarkRequired')
        return callback(new Error(errorMessage))
      }
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(v)) {
        const errorMessage = t('jobDefinitionList.ruleWatermarkPattern')
        return callback(new Error(errorMessage))
      }
      return callback()
    },
    trigger: 'blur',
  }

  // paramSchema / defaultParams 是 JSON 字符串,非空时必须语法合法,否则 BE 报 500。
  const jsonValidator = (
    _rule: unknown,
    value: string | undefined,
    callback: (err?: Error) => void,
  ) => {
    if (!value || !value.trim()) return callback()
    try {
      JSON.parse(value)
      callback()
    } catch {
      const errorMessage = t('jobConfigBasic.ruleInvalidJson')
      callback(new Error(errorMessage))
    }
  }

  const editFormRules: FormRules = {
    jobName: [rulesRequired(t('jobDefinitionList.ruleJobNameRequired'))],
    executionMode: [
      {
        required: true,
        message: t('jobDefinitionList.ruleExecutionModeRequired'),
        trigger: 'change',
      },
    ],
    watermarkField: [watermarkRule],
    paramSchema: [{ validator: jsonValidator, trigger: 'blur' }],
    defaultParams: [{ validator: jsonValidator, trigger: 'blur' }],
  }

  const jobCodePatternRule: FormItemRule = {
    validator: (_r, v: unknown, cb) => {
      const value = typeof v === 'string' ? v.trim() : ''
      if (!value) return cb()
      if (JOB_CODE_PATTERN.test(value)) return cb()
      const errorMessage = t('jobDefinitionList.jobCodeRule')
      return cb(new Error(errorMessage))
    },
    trigger: 'blur',
  }

  const createFormRules: FormRules = {
    jobCode: [rulesRequired(t('jobDefinitionList.ruleJobCodeRequired')), jobCodePatternRule],
    jobType: [rulesRequired(t('jobDefinitionList.ruleJobTypeRequired'))],
    watermarkField: [watermarkRule],
  }

  // 切到 FULL/CDC 时自动清空水位字段
  watch(
    () => editForm.executionMode,
    (mode) => {
      if (mode !== 'INCREMENTAL') editForm.watermarkField = ''
    },
  )
  watch(
    () => createForm.executionMode,
    (mode) => {
      if (mode !== 'INCREMENTAL') createForm.watermarkField = ''
    },
  )
  watch(
    () => editForm.scheduleType,
    (type) => {
      if (type === 'MANUAL') {
        editForm.scheduleExpr = ''
        editForm.dependsOnJobCode = ''
        editForm.calendarCode = ''
        editForm.windowCode = ''
      }
    },
  )
  watch(
    () => createForm.scheduleType,
    (type) => {
      if (type === 'MANUAL') {
        createForm.scheduleExpr = ''
        createForm.dependsOnJobCode = ''
      }
    },
  )

  function resetCreateForm() {
    Object.assign(createForm, createEmptyJobDefinitionCreateForm())
  }

  function openCreate() {
    resetCreateForm()
    jdMode.value = 'create'
    jdVisible.value = true
    void createFormRef.value?.clearValidate()
    createDirty.markPristine()
  }

  async function submitCreate() {
    const valid = await createFormRef.value
      ?.validate()
      .catch((errors: Record<string, Array<{ message?: string }>> | unknown) => {
        const firstField =
          errors && typeof errors === 'object' ? Object.keys(errors as object)[0] : null
        if (firstField) createFormRef.value?.scrollToField(firstField)
        return false
      })
    if (!valid) return
    createSaving.value = true
    try {
      await jobApi.createDefinition({
        tenantId: filters.tenantId || getTenantId(),
        jobCode: createForm.jobCode.trim(),
        jobName: createForm.jobName.trim() || undefined,
        jobType: trimmedText(createForm.jobType),
        scheduleType: 'MANUAL',
        ...(canManageSystem.value
          ? {
              queueCode: trimmedText(createForm.queueCode) || undefined,
              workerGroup: trimmedText(createForm.workerGroup) || undefined,
            }
          : {}),
        executionMode: createForm.executionMode,
        watermarkField:
          createForm.executionMode === 'INCREMENTAL' ? createForm.watermarkField.trim() : '',
        enabled: createForm.enabled,
      })
      ElMessage.success(t('jobDefinitionList.createSuccess', { code: createForm.jobCode }))
      createDirty.markPristine()
      jdVisible.value = false
      filters.jobCode = createForm.jobCode.trim()
      page.value = 1
      await refetch()
      void router.replace({
        query: { ...route.query, action: undefined, jobCode: filters.jobCode },
      })
    } finally {
      createSaving.value = false
    }
  }

  function openEdit(row: ConsoleJobDefinitionResponse) {
    editingId.value = row.id
    editingTenantId.value = row.tenantId || filters.tenantId || getTenantId()
    editingJobCode.value = row.jobCode
    Object.assign(editForm, jobResponseToEditForm(row))
    jdMode.value = 'edit'
    jdVisible.value = true
    void editFormRef.value?.clearValidate()
    editDirty.markPristine()
  }

  let editLinkRequest = 0
  watch(
    [
      () => route.query.action,
      () => route.query.editId,
      () => route.query.tenantId,
      () => getTenantId(),
      () => canMutateConfig.value,
    ],
    async ([action, editId, queryTenant]) => {
      const request = ++editLinkRequest
      const id = Number(editId)
      const targetTenant = String(queryTenant || getTenantId())
      const editLinkRequestIsEligible =
        action === 'edit' &&
        canMutateConfig.value &&
        Number.isSafeInteger(id) &&
        id > 0 &&
        !!targetTenant &&
        !jdVisible.value
      if (!editLinkRequestIsEligible) return
      try {
        const row = await jobApi.getDefinition(id, targetTenant)
        if (request !== editLinkRequest || route.query.action !== 'edit') return
        await router.replace({
          query: { ...route.query, action: undefined, editId: undefined },
        })
        if (route.path === '/jobs/definitions') openEdit(row)
      } catch {
        // Keep the deep link intact so refresh can retry after a transient failure.
      }
    },
    { immediate: true },
  )

  async function submitEdit() {
    if (editingId.value == null) return
    const valid = await editFormRef.value
      ?.validate()
      .catch((errors: Record<string, Array<{ message?: string }>> | unknown) => {
        const firstField =
          errors && typeof errors === 'object' ? Object.keys(errors as object)[0] : null
        if (firstField) editFormRef.value?.scrollToField(firstField)
        return false
      })
    if (!valid) return
    editSaving.value = true
    try {
      await jobApi.updateDefinition(editingId.value, {
        tenantId: editingTenantId.value,
        jobName: editForm.jobName.trim() || undefined,
        bizType: editForm.bizType.trim() || undefined,
        ...(canManageSystem.value
          ? {
              workerGroup: editForm.workerGroup.trim() || undefined,
              queueCode: editForm.queueCode || undefined,
            }
          : {}),
        dagEnabled: editForm.dagEnabled,
        shardStrategy: editForm.shardStrategy.trim() || undefined,
        executionMode: editForm.executionMode,
        // 仅 INCREMENTAL 时回写值;其它模式回写空串让后端清字段
        watermarkField:
          editForm.executionMode === 'INCREMENTAL' ? editForm.watermarkField.trim() : '',
        retryPolicy: editForm.retryPolicy.trim() || undefined,
        retryMaxCount: editForm.retryMaxCount,
        timeoutSeconds: editForm.timeoutSeconds,
        executionHandler: editForm.executionHandler.trim() || undefined,
        paramSchema: editForm.paramSchema.trim() || undefined,
        defaultParams: editForm.defaultParams.trim() || undefined,
        priority: editForm.priority,
        enabled: editForm.enabled,
        description: editForm.description.trim() || undefined,
      })
      ElMessage.success(t('jobDefinitionList.updateSuccess', { code: editingJobCode.value }))
      editDirty.markPristine()
      jdVisible.value = false
      await refetch()
    } finally {
      editSaving.value = false
    }
  }

  return {
    jdVisible,
    jdMode,
    editFormRef,
    editSaving,
    editingId,
    editingTenantId,
    editingJobCode,
    editForm,
    createFormRef,
    createSaving,
    createForm,
    jdTitle,
    jdPill,
    editFormRules,
    createFormRules,
    onJdClose,
    onJdCancel,
    onJdSave,
    openCreate,
    openEdit,
    submitCreate,
    submitEdit,
  }
}
