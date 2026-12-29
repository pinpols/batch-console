<template>
  <JobDefinitionDrawer
    :visible="visible"
    mode="edit"
    :head-label="t('jobDefinitionList.jdDrawerKindLabel')"
    :title="editingJobCode"
    :pill="drawerPill"
    :saving="saving"
    :save-label="t('jobDefinitionList.drawerSave')"
    @close="onClose"
    @cancel="onClose"
    @save="submitEdit"
  >
    <el-form
      ref="formRef"
      :model="editForm"
      :rules="editFormRules"
      label-position="top"
      @submit.prevent
    >
      <el-alert
        class="jd-owner-hint"
        :title="t('jobDefinitionList.workflowOwnsScheduleHint')"
        type="info"
        :closable="false"
        show-icon
      >
        <template #default>
          <el-button
            link
            type="primary"
            class="jd-owner-hint__link"
            :disabled="saving"
            @click="openOwnerWorkflow"
          >
            <span>{{ t('jobDefinitionList.openWorkflowDefinitions') }}</span>
            <ArrowUpRight :size="13" aria-hidden="true" />
          </el-button>
        </template>
      </el-alert>
      <JobConfigBasicForm
        :model="editForm"
        :tenant-id="editingTenantId"
        :execution-mode-options="executionModeOptions"
        :queue-options="queueOptions"
        :worker-group-options="workerGroupOptions"
        :can-configure-routing="canManageSystem"
        :sections="['basic', 'resource', 'retry', 'params']"
        collapsible-advanced
      />
    </el-form>
  </JobDefinitionDrawer>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { ElMessage, ElMessageBox, type FormInstance } from 'element-plus'
  import { ArrowUpRight } from '@lucide/vue'
  import { jobApi } from '@/api/job'
  import { getMetaQueues, type MetaOption } from '@/api/meta'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useDrawerAutoClose } from '@/composables/useDrawerAutoClose'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantStore } from '@/stores/tenant'
  import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import JobDefinitionDrawer from './JobDefinitionDrawer.vue'
  import JobConfigBasicForm from './JobConfigBasicForm.vue'
  import {
    type JobEditFormState,
    createEmptyJobEditForm,
    jobResponseToEditForm,
  } from '../jobEditFormTypes'
  import { buildJobEditUpdateRequest, createJobEditFormRules } from '../jobEditFormRules'

  const visible = defineModel<boolean>('visible', { required: true })

  const props = defineProps<{
    job: ConsoleJobDefinitionResponse | null
  }>()

  const emit = defineEmits<{ saved: [] }>()

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenant = useTenantStore()
  const { canMutateConfig, canManageSystem } = usePermission()
  const { data: metaEnumsData } = useConsoleMetaEnumsQuery()

  const formRef = ref<FormInstance>()
  const saving = ref(false)
  const editingId = ref<number | null>(null)
  const editingTenantId = ref('')
  const editingJobCode = ref('')
  const editingVersion = ref<number | undefined>(undefined)
  const queueOptions = ref<MetaOption[]>([])
  const editForm = reactive<JobEditFormState>(createEmptyJobEditForm())

  let queueRequestSeq = 0

  useDrawerAutoClose(visible)

  const editDirty = useDirtyForm(() => editForm, {
    enabled: () => visible.value,
  })
  useFormFocus(formRef, () => visible.value)

  const executionModeOptions = computed(() =>
    pickMetaEnumGroup(metaEnumsData.value, 'executionMode'),
  )

  const workerGroupOptions = computed<MetaOption[]>(() => {
    const currentGroup = editForm.workerGroup.trim()
    return currentGroup ? [{ value: currentGroup, label: currentGroup }] : []
  })

  const drawerPill = computed(() => ({
    text: editForm.enabled ? t('jobDefinitionList.optEnabled') : t('jobDefinitionList.optDisabled'),
    on: !!editForm.enabled,
  }))

  const editFormRules = createJobEditFormRules(editForm, t)

  // 切出 INCREMENTAL 时自动清空水位字段，避免残留无效配置
  watch(
    () => editForm.executionMode,
    (mode) => {
      if (mode !== 'INCREMENTAL') editForm.watermarkField = ''
    },
  )

  async function loadQueueOptions(targetTenantId: string) {
    if (!canManageSystem.value || !targetTenantId) {
      queueOptions.value = []
      return
    }
    const seq = ++queueRequestSeq
    try {
      const queues = await getMetaQueues(targetTenantId)
      if (seq === queueRequestSeq) queueOptions.value = queues
    } catch {
      if (seq === queueRequestSeq) queueOptions.value = []
    }
  }

  function hydrateFromJob(row: ConsoleJobDefinitionResponse) {
    editingId.value = row.id
    editingTenantId.value = row.tenantId || tenant.tenantId
    editingJobCode.value = row.jobCode
    editingVersion.value =
      typeof row.version === 'number' && Number.isInteger(row.version) && row.version > 0
        ? row.version
        : undefined
    Object.assign(editForm, jobResponseToEditForm(row))
    void formRef.value?.clearValidate()
    editDirty.markPristine()
    void loadQueueOptions(editingTenantId.value)
  }

  watch(
    () => visible.value,
    (open) => {
      if (open && props.job) hydrateFromJob(props.job)
    },
    { immediate: true },
  )

  async function onClose() {
    if (saving.value) return
    const discarded = await editDirty.confirmDiscard()
    if (!discarded) return
    visible.value = false
  }

  async function submitEdit() {
    if (
      editingId.value == null ||
      !canMutateConfig.value ||
      editingTenantId.value !== tenant.tenantId
    )
      return
    const valid = await formRef.value
      ?.validate()
      .catch((errors: Record<string, Array<{ message?: string }>> | unknown) => {
        const firstField =
          errors && typeof errors === 'object' ? Object.keys(errors as object)[0] : null
        if (firstField) formRef.value?.scrollToField(firstField)
        return false
      })
    if (!valid) return

    saving.value = true
    try {
      const payload = buildJobEditUpdateRequest(
        editForm,
        editingTenantId.value,
        canManageSystem.value,
        editingVersion.value,
      )
      await jobApi.updateDefinition(editingId.value, payload)
      ElMessage.success(t('jobDefinitionList.updateSuccess', { code: editingJobCode.value }))
      editDirty.markPristine()
      visible.value = false
      emit('saved')
    } catch (error: unknown) {
      const err = error as { status?: number; code?: string; response?: { status?: number } } | null
      if (err?.response?.status === 409 || err?.status === 409 || err?.code === 'CONFLICT') {
        ElMessage.warning(t('jobDefinitionList.versionConflictReloadHint'))
        return
      }
      throw error
    } finally {
      saving.value = false
    }
  }

  async function openOwnerWorkflow() {
    if (saving.value) return
    // useDirtyForm.confirmDiscard 按普通关闭约定恒返 true；跨页跳转须显式二次确认防止丢失未保存编辑
    if (editDirty.isDirty.value) {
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
      } catch {
        return
      }
      editDirty.markPristine()
    }
    visible.value = false
    if (props.job?.defaultWorkflowDefinitionId) {
      void router.push(`/workflow/viewer/${props.job.defaultWorkflowDefinitionId}`)
      return
    }
    const code = props.job?.jobCode?.trim()
    void router.push(
      code
        ? { path: '/workflow/definitions', query: { relatedJobCode: code } }
        : '/workflow/definitions',
    )
  }
</script>

<style scoped>
  .jd-owner-hint {
    margin-bottom: var(--space-md);
  }
</style>
