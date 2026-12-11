<template>
  <el-popover
    v-model:visible="popoverOpen"
    placement="top-start"
    :width="mobile ? 300 : 360"
    trigger="click"
    popper-class="ai-object-picker-popper"
    @show="loadCandidates"
  >
    <template #reference>
      <el-tooltip
        :content="t('aiPanel.pickObjectTooltip')"
        :trigger-keys="[]"
        :disabled="mobile"
        placement="top"
      >
        <el-button
          class="ai-object-picker__trigger"
          text
          size="small"
          :icon="Link2"
          :disabled="disabled"
          :aria-label="t('aiPanel.pickObjectTooltip')"
        />
      </el-tooltip>
    </template>

    <div class="ai-object-picker">
      <div class="ai-object-picker__head">
        <span class="ai-object-picker__title">{{ t('aiPanel.pickObjectTitle') }}</span>
        <el-button
          text
          size="small"
          :icon="RefreshCw"
          :loading="loading"
          :aria-label="t('common.refresh')"
          @click="loadCandidates(true)"
        />
      </div>

      <el-segmented
        v-model="activeTab"
        size="small"
        class="ai-object-picker__tabs"
        :options="tabOptions"
      />

      <div v-loading="loading" class="ai-object-picker__body">
        <div v-if="loadError" class="ai-object-picker__empty">
          {{ t('aiPanel.pickObjectLoadFailed') }}
        </div>
        <div v-else-if="!currentItems.length && !loading" class="ai-object-picker__empty">
          {{ t('aiPanel.pickObjectEmpty') }}
        </div>
        <div v-else class="ai-object-picker__list">
          <button
            v-for="item in currentItems"
            :key="item.key"
            type="button"
            class="ai-object-picker__item"
            @click="selectItem(item)"
          >
            <span class="ai-object-picker__item-main">
              <strong class="ai-object-picker__item-title">{{ item.label }}</strong>
              <span v-if="item.meta" class="ai-object-picker__item-meta">{{ item.meta }}</span>
            </span>
            <span
              v-if="item.status"
              class="ai-object-picker__badge"
              :class="`ai-object-picker__badge--${item.tone}`"
            >
              {{ item.status }}
            </span>
          </button>
        </div>
      </div>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Link2, RefreshCw } from '@lucide/vue'
  import { instanceApi } from '@/api/instance'
  import { queryDeadLetters } from '@/api/observabilityQueries'
  import { useTenantStore } from '@/stores/tenant'
  import type { AiObjectReference, AiReferenceObjectType } from '@/stores/aiAssistant'

  interface PickerCandidate {
    key: string
    objectType: AiReferenceObjectType
    objectId: string
    pageType: string
    label: string
    meta: string
    status: string
    tone: 'danger' | 'warning' | 'info'
    prompt: string
  }

  const props = withDefaults(
    defineProps<{
      disabled?: boolean
      mobile?: boolean
    }>(),
    { disabled: false, mobile: false },
  )

  const emit = defineEmits<{
    select: [reference: AiObjectReference]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()

  const popoverOpen = ref(false)
  const activeTab = ref<'workflow' | 'job' | 'deadLetter'>('workflow')
  const loading = ref(false)
  const loadError = ref(false)
  const loadedTenantId = ref('')
  const workflowItems = ref<PickerCandidate[]>([])
  const jobItems = ref<PickerCandidate[]>([])
  const deadLetterItems = ref<PickerCandidate[]>([])
  let loadSeq = 0

  const tabOptions = computed(() => [
    { label: t('aiPanel.pickTabWorkflow'), value: 'workflow' },
    { label: t('aiPanel.pickTabJob'), value: 'job' },
    { label: t('aiPanel.pickTabDeadLetter'), value: 'deadLetter' },
  ])

  const currentItems = computed(() => {
    if (activeTab.value === 'job') return jobItems.value
    if (activeTab.value === 'deadLetter') return deadLetterItems.value
    return workflowItems.value
  })

  function statusTone(status?: string | null): 'danger' | 'warning' | 'info' {
    const s = (status ?? '').toUpperCase()
    if (
      s.includes('FAIL') ||
      s.includes('DEAD') ||
      s.includes('ERROR') ||
      s.includes('TERMINATED')
    ) {
      return 'danger'
    }
    if (s.includes('WAIT') || s.includes('BLOCK') || s.includes('RETRY') || s.includes('RUNNING')) {
      return 'warning'
    }
    return 'info'
  }

  async function loadCandidates(force = false) {
    const tenantId = tenant.tenantId
    if (!tenantId) return
    if (!force && loadedTenantId.value === tenantId && !loadError.value) return
    const seq = ++loadSeq
    loading.value = true
    loadError.value = false
    try {
      const [runsRes, jobsRes, dlRes] = await Promise.allSettled([
        instanceApi.workflowRuns({ tenantId, page: 1, pageSize: 8 }),
        instanceApi.list({ tenantId, page: 1, pageSize: 8, instanceStatus: 'FAILED' }),
        queryDeadLetters(tenantId),
      ])
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return

      const allRejected =
        runsRes.status === 'rejected' &&
        jobsRes.status === 'rejected' &&
        dlRes.status === 'rejected'
      if (allRejected) {
        loadError.value = true
        return
      }

      const runs = runsRes.status === 'fulfilled' ? runsRes.value.records : []
      workflowItems.value = runs.slice(0, 6).map((run) => ({
        key: `wf-${run.id}`,
        objectType: 'WORKFLOW_RUN',
        objectId: String(run.id),
        pageType: 'workflow-run',
        label: t('aiDiag.evWorkflowRun', { id: run.id }),
        meta: [run.currentNodeCode, run.bizDate].filter(Boolean).join(' · '),
        status: run.runStatus ?? '',
        tone: statusTone(run.runStatus),
        prompt: t('aiPanel.promptWorkflowRun', {
          id: run.id,
          code: run.currentNodeCode || `#${run.id}`,
        }),
      }))

      const jobs = jobsRes.status === 'fulfilled' ? jobsRes.value.records : []
      jobItems.value = jobs.slice(0, 6).map((job) => ({
        key: `job-${job.id}`,
        objectType: 'JOB_INSTANCE',
        objectId: String(job.id),
        pageType: 'job-instance',
        label: t('aiPanel.entityJobInstance', { id: job.id }),
        meta: [job.jobCode, job.bizDate].filter(Boolean).join(' · '),
        status: job.instanceStatus ?? '',
        tone: statusTone(job.instanceStatus),
        prompt: t('aiPanel.promptJobInstance', {
          id: job.id,
          code: job.jobCode ?? `#${job.id}`,
        }),
      }))

      const deadLetters = dlRes.status === 'fulfilled' ? dlRes.value : []
      deadLetterItems.value = deadLetters.slice(0, 6).map((dl) => ({
        key: `dl-${dl.id}`,
        objectType: 'DEAD_LETTER',
        objectId: String(dl.id),
        pageType: 'trace',
        label: t('aiPanel.entityDeadLetter', { id: dl.id }),
        meta: [dl.sourceType, dl.deadLetterReason].filter(Boolean).join(' · '),
        status: dl.replayStatus || 'DEAD_LETTER',
        tone: 'danger',
        prompt: t('aiPanel.promptDeadLetter', { id: dl.id }),
      }))

      loadedTenantId.value = tenantId
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  function selectItem(item: PickerCandidate) {
    popoverOpen.value = false
    emit('select', {
      pageType: item.pageType,
      objectType: item.objectType,
      objectId: item.objectId,
      label: item.label,
      prompt: item.prompt,
    })
  }
  function open() {
    if (props.disabled) return
    popoverOpen.value = true
    void loadCandidates()
  }

  defineExpose({ open })
</script>

<style scoped>
  .ai-object-picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
  }

  .ai-object-picker__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .ai-object-picker__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .ai-object-picker__tabs {
    width: 100%;
  }

  .ai-object-picker__body {
    min-height: 120px;
    max-height: 240px;
    overflow-y: auto;
  }

  .ai-object-picker__empty {
    padding: var(--space-lg) var(--space-sm);
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .ai-object-picker__list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ai-object-picker__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
    width: 100%;
    padding: 7px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }

  .ai-object-picker__item:hover {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  }

  .ai-object-picker__item-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 2px;
  }

  .ai-object-picker__item-title {
    font-size: var(--font-size-xs);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-object-picker__item-meta {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-object-picker__badge {
    flex: none;
    font-size: var(--font-size-xs);
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
  }

  .ai-object-picker__badge--danger {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger);
  }

  .ai-object-picker__badge--warning {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning);
  }
</style>
