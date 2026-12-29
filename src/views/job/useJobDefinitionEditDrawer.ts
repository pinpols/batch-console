/**
 * 作业定义列表页新建/编辑抽屉的状态、校验规则、脏表单保护与提交编排。
 *
 * 从 `JobDefinitionList.vue` 抽离，控制单文件体积并保持抽屉写操作逻辑内聚。
 */
import { computed, reactive, ref, watch, type Ref } from 'vue'
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'
import {
  ElMessage,
  ElMessageBox,
  type FormInstance,
  type FormItemRule,
  type FormRules,
} from 'element-plus'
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
import {
  buildJobEditUpdateRequest,
  createJobEditFormRules,
  createRequiredRule,
  createWatermarkRule,
} from './jobEditFormRules'

export interface UseJobDefinitionEditDrawerOptions {
  route: RouteLocationNormalizedLoaded
  router: Router
  getTenantId: () => string
  filters: {
    jobCode: string
  }
  page: Ref<number>
  canMutateConfig: Ref<boolean>
  canManageSystem: Ref<boolean>
  refetch: () => Promise<unknown>
  t: (key: string, params?: Record<string, unknown>) => string
  /** 统一编辑抽屉回调：传入后旧编辑深链 (?action=edit&editId=...) 复用同一共享编辑器 */
  onDeepLinkEdit?: (row: ConsoleJobDefinitionResponse) => void
  /** 外部共享编辑抽屉是否已打开，避免重复触发深链回填 */
  isExternalEditOpen?: () => boolean
}

import { RESOURCE_CODE_PATTERN } from '@/utils/resourceCode'

// jobCode 格式:字母开头 + 字母/数字/下划线/连字符,长度 ≤ 128。
// 不限制时用户可以输入含空格的字符串,后端可入库但 URL 解码 / 路由会出错。
const JOB_CODE_PATTERN = RESOURCE_CODE_PATTERN

export function useJobDefinitionEditDrawer(options: UseJobDefinitionEditDrawerOptions) {
  const {
    route,
    router,
    getTenantId,
    filters,
    page,
    canMutateConfig,
    canManageSystem,
    refetch,
    t,
    onDeepLinkEdit,
    isExternalEditOpen,
  } = options

  // 查看统一到详情页（/jobs/definitions/:id），列表抽屉只负责新建与编辑
  const jdVisible = ref(false)
  const jdMode = ref<'edit' | 'create'>('create')

  const editFormRef = ref<FormInstance>()
  const editSaving = ref(false)
  const editingId = ref<number | null>(null)
  const editingTenantId = ref('')
  const editingJobCode = ref('')
  const editingVersion = ref<number | undefined>(undefined)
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

  const editFormRules: FormRules = createJobEditFormRules(editForm, t)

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
    jobCode: [createRequiredRule(t('jobDefinitionList.ruleJobCodeRequired')), jobCodePatternRule],
    jobType: [createRequiredRule(t('jobDefinitionList.ruleJobTypeRequired'))],
    watermarkField: [createWatermarkRule(() => createForm.executionMode, t)],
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
      const submittedCode = createForm.jobCode.trim()
      const createdEnabled = createForm.enabled
      const createdId = await jobApi.createDefinition({
        tenantId: getTenantId(),
        jobCode: submittedCode,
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
        enabled: createdEnabled,
      })
      createDirty.markPristine()
      jdVisible.value = false
      const statusLabel = createdEnabled
        ? t('jobDefinitionList.optEnabled')
        : t('jobDefinitionList.optDisabled')
      void refetch()
      void router.replace({
        query: { ...route.query, action: undefined },
      })
      if (typeof createdId === 'number' && createdId > 0) {
        try {
          await ElMessageBox.confirm(
            t('jobDefinitionList.createReceiptMessage', {
              code: submittedCode,
              status: statusLabel,
            }),
            t('jobDefinitionList.createReceiptTitle'),
            {
              type: 'success',
              confirmButtonText: t('jobDefinitionList.createReceiptOpenDetail'),
              cancelButtonText: t('jobDefinitionList.createReceiptStay'),
            },
          )
          void router.push(`/jobs/definitions/${createdId}`)
        } catch {
          /* 用户选择留在当前列表，保留来源筛选条件 */
        }
      } else {
        ElMessage.success(t('jobDefinitionList.createSuccess', { code: submittedCode }))
      }
    } finally {
      createSaving.value = false
    }
  }

  function openEdit(row: ConsoleJobDefinitionResponse) {
    editingId.value = row.id
    editingTenantId.value = row.tenantId || getTenantId()
    editingJobCode.value = row.jobCode
    editingVersion.value =
      typeof row.version === 'number' && Number.isInteger(row.version) && row.version > 0
        ? row.version
        : undefined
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
      const currentTenant = getTenantId()
      const requestedTenant = typeof queryTenant === 'string' ? queryTenant.trim() : ''
      const targetTenant = requestedTenant || currentTenant
      const editAlreadyOpen = jdVisible.value || Boolean(isExternalEditOpen?.())
      if (action !== 'edit' || !Number.isSafeInteger(id) || id <= 0 || editAlreadyOpen) return
      if (!canMutateConfig.value) {
        ElMessage.warning(t('common.permissionDenied'))
        return
      }
      if (requestedTenant && currentTenant && requestedTenant !== currentTenant) {
        ElMessage.warning(
          t('jobDefinitionDetail.switchTenantForDetails', { tenant: requestedTenant }),
        )
        return
      }
      if (!targetTenant) return
      try {
        const row = await jobApi.getDefinition(id, targetTenant)
        if (request !== editLinkRequest || route.query.action !== 'edit') return
        await router.replace({
          query: { ...route.query, action: undefined, editId: undefined },
        })
        if (route.path === '/jobs/definitions') {
          if (onDeepLinkEdit) onDeepLinkEdit(row)
          else openEdit(row)
        }
      } catch {
        if (request === editLinkRequest) {
          ElMessage.warning(t('jobDefinitionDetail.loadFailed'))
        }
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
      await jobApi.updateDefinition(
        editingId.value,
        buildJobEditUpdateRequest(
          editForm,
          editingTenantId.value,
          canManageSystem.value,
          editingVersion.value,
        ),
      )
      ElMessage.success(t('jobDefinitionList.updateSuccess', { code: editingJobCode.value }))
      editDirty.markPristine()
      jdVisible.value = false
      await refetch()
    } catch (error: unknown) {
      const err = error as { status?: number; code?: string; response?: { status?: number } } | null
      if (err?.response?.status === 409 || err?.status === 409 || err?.code === 'CONFLICT') {
        ElMessage.warning(t('jobDefinitionList.versionConflictReloadHint'))
        return
      }
      throw error
    } finally {
      editSaving.value = false
    }
  }

  async function confirmLeaveCreate(): Promise<boolean> {
    if (!createDirty.isDirty.value) return true
    try {
      await ElMessageBox.confirm(
        t('common.unsavedChangesMessage'),
        t('common.unsavedChangesTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.discardChanges'),
          cancelButtonText: t('common.cancel'),
        },
      )
      createDirty.markPristine()
      return true
    } catch {
      return false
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
    confirmLeaveCreate,
  }
}
