<template>
  <span v-if="allowedTabs.length" ref="anchorRef" class="ai-object-picker__anchor">
    <el-button
      class="ai-object-picker__trigger"
      :class="{ 'is-active': hasReference || popoverOpen, 'is-labeled': showLabel && !mobile }"
      text
      size="small"
      :icon="AtSign"
      :disabled="disabled"
      :title="mobile || popoverOpen ? undefined : t('aiPanel.pickObjectTooltip')"
      :aria-label="t('aiPanel.pickObjectTooltip')"
      :aria-expanded="popoverOpen"
      @click.stop="togglePopover"
    >
      <span v-if="showLabel && !mobile">{{ t('aiPanel.pickObjectTitle') }}</span>
    </el-button>

    <!-- 直接吸附在 .composer 正上方外侧等宽弹出，绝不遮挡输入框且保证 7 类 Tab 完整展示 -->
    <Transition name="ai-picker-pop">
      <div
        v-if="popoverOpen"
        ref="panelRef"
        class="ai-object-picker-panel"
        role="dialog"
        :aria-label="t('aiPanel.pickObjectTitle')"
      >
        <div class="ai-object-picker__head">
          <div v-if="tabOptions.length > 1" class="ai-object-picker__tabs" role="tablist">
            <button
              v-for="tab in tabOptions"
              :key="tab.value"
              type="button"
              role="tab"
              class="ai-object-picker__tab"
              :class="{ 'is-active': activeTab === tab.value }"
              :aria-selected="activeTab === tab.value"
              :data-capability="tab.supportsServerContext ? 'server-context' : 'text-reference'"
              :title="
                tab.supportsServerContext
                  ? t('aiPanel.pickObjectCapabilityServerHint')
                  : t('aiPanel.pickObjectCapabilityTextHint')
              "
              @click="selectTab(tab.value)"
            >
              {{ tab.label }}
            </button>
          </div>
          <span v-else-if="tabOptions.length === 1" class="ai-object-picker__single-tag">
            {{ tabOptions[0].label }}
          </span>
          <div class="ai-object-picker__head-actions">
            <el-input
              ref="searchInputRef"
              v-model="searchQuery"
              size="small"
              clearable
              :prefix-icon="Search"
              :placeholder="t('aiPanel.pickObjectSearchPlaceholder')"
              :aria-label="t('aiPanel.pickObjectSearchPlaceholder')"
              class="ai-object-picker__search"
              @keydown.enter.prevent="selectFirstMatch"
            />
            <button
              type="button"
              class="ai-object-picker__icon-btn"
              :class="{ 'is-spinning': loading }"
              :disabled="loading"
              :aria-label="t('common.refresh')"
              @click="loadActiveTab(true)"
            >
              <RefreshCw :size="13" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="ai-object-picker__icon-btn"
              :aria-label="t('common.close')"
              @click="close"
            >
              <X :size="14" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          class="ai-object-picker__capability"
          :class="activeTabSupportsServerContext ? 'is-server' : 'is-text-only'"
          role="note"
        >
          <span class="ai-object-picker__capability-badge">
            {{
              activeTabSupportsServerContext
                ? t('aiPanel.pickObjectCapabilityServerBadge')
                : t('aiPanel.pickObjectCapabilityTextBadge')
            }}
          </span>
          <span class="ai-object-picker__capability-text">
            {{
              activeTabSupportsServerContext
                ? t('aiPanel.pickObjectCapabilityServerHint')
                : t('aiPanel.pickObjectCapabilityTextHint')
            }}
          </span>
        </div>

        <div class="ai-object-picker__body">
          <div v-if="loadError" class="ai-object-picker__empty">
            {{ t('aiPanel.pickObjectLoadFailed') }}
          </div>
          <div
            v-else-if="loading && !filteredItems.length"
            class="ai-object-picker__skeleton"
            aria-busy="true"
          >
            <div v-for="n in 4" :key="n" class="ai-object-picker__skeleton-row">
              <span class="ai-object-picker__skeleton-line is-primary" />
              <span class="ai-object-picker__skeleton-line is-sub" />
            </div>
          </div>
          <div v-else-if="!filteredItems.length" class="ai-object-picker__empty">
            {{
              searchQuery.trim()
                ? t('aiPanel.pickObjectNoMatch', { keyword: searchQuery.trim() })
                : t('aiPanel.pickObjectEmpty')
            }}
          </div>
          <div v-else class="ai-object-picker__list">
            <button
              v-for="item in filteredItems"
              :key="item.key"
              type="button"
              class="ai-object-picker__item"
              @click="selectItem(item)"
            >
              <span class="ai-object-picker__item-main">
                <span class="ai-object-picker__item-head">
                  <span
                    class="ai-object-picker__dot"
                    :class="`is-${item.tone}`"
                    aria-hidden="true"
                  />
                  <strong class="ai-object-picker__item-title">{{ item.label }}</strong>
                </span>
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
    </Transition>
  </span>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { AtSign, RefreshCw, Search, X } from '@lucide/vue'
  import { queryAlertsPage } from '@/api/alertsQuery'
  import { queryApprovalsPage } from '@/api/approvals'
  import { fileApi } from '@/api/file'
  import { instanceApi } from '@/api/instance'
  import { jobApi } from '@/api/job'
  import { queryDeadLetters, queryOutboxDeliveriesPage } from '@/api/observabilityQueries'
  import { getSchedulerSnapshot } from '@/api/scheduler'
  import { queryFileTemplates } from '@/api/system'
  import { useTenantStore } from '@/stores/tenant'
  import type { AiGuideScene } from '@/utils/aiPageContext'
  import { isServerObjectContextType } from '@/stores/aiAssistant'
  import type { AiObjectReference, AiReferenceObjectType } from '@/stores/aiAssistant'

  type PickerTab =
    | 'workflow'
    | 'job'
    | 'deadLetter'
    | 'alert'
    | 'file'
    | 'outbox'
    | 'jobDef'
    | 'approval'
    | 'worker'
    | 'queue'
    | 'fileTemplate'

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
    targetRoute?: string
  }

  const props = withDefaults(
    defineProps<{
      disabled?: boolean
      mobile?: boolean
      showLabel?: boolean
      hasReference?: boolean
      scene?: AiGuideScene
      routeName?: string
      routePath?: string
    }>(),
    {
      disabled: false,
      mobile: false,
      showLabel: false,
      hasReference: false,
      scene: undefined,
      routeName: '',
      routePath: '',
    },
  )

  const emit = defineEmits<{
    select: [reference: AiObjectReference]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()

  const anchorRef = ref<HTMLElement | null>(null)
  const panelRef = ref<HTMLElement | null>(null)
  const popoverOpen = ref(false)

  const ALL_TABS: PickerTab[] = [
    'workflow',
    'job',
    'deadLetter',
    'alert',
    'file',
    'outbox',
    'jobDef',
  ]

  // 单领域业务页只展示当前页对应对象；控制面板与完整 AI 助手页展示全局分组；无实体页返回空数组并隐藏 @ 按钮
  function tabsForContext(
    scene?: AiGuideScene,
    routeName?: string,
    routePath?: string,
  ): PickerTab[] {
    if (!scene && !routeName && !routePath) return ALL_TABS
    if (routeName === 'ai-chat' || routePath === '/system/ai-chat' || scene === 'ops-summary') {
      return ALL_TABS
    }
    if (routeName === 'job-definition-list' || routeName === 'job-definition-detail') {
      return ['jobDef']
    }
    if (routeName === 'approvals' || routeName === 'm-approvals' || routePath === '/approvals') {
      return ['approval']
    }
    if (routeName === 'file-template-list' || routePath?.startsWith('/files/templates')) {
      return ['fileTemplate']
    }
    if (routeName === 'scheduler-snapshot' || routePath === ROUTE_PATHS.schedulerSnapshot) {
      return ['worker', 'queue']
    }
    if (routeName === 'my-workers' || routePath?.startsWith('/workers')) {
      return ['worker']
    }
    if (routePath?.startsWith('/governance/queues')) {
      return ['queue']
    }
    switch (scene) {
      case 'alerts':
        return ['alert']
      case 'files':
      case 'import-preflight':
        return ['file']
      case 'outbox':
        return ['outbox', 'deadLetter']
      case 'job-instance':
        return ['job']
      case 'workflow-run':
      case 'workflow-definition':
        return ['workflow']
      case 'trace':
        return ['workflow', 'job', 'deadLetter']
      default:
        return []
    }
  }

  const allowedTabs = computed<PickerTab[]>(() =>
    tabsForContext(props.scene, props.routeName, props.routePath),
  )
  const activeTab = ref<PickerTab>(allowedTabs.value[0] ?? 'workflow')
  const searchInputRef = ref<{ focus?: () => void } | null>(null)
  const searchQuery = ref('')
  const loading = ref(false)
  const loadError = ref(false)
  const loadedTenantId = ref('')
  const loadedTabs = ref<Set<PickerTab>>(new Set())
  const lastRemoteQueryByTab = new Map<PickerTab, string>()
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
  const PICKER_FETCH_LIMIT = 30

  const workflowItems = ref<PickerCandidate[]>([])
  const jobItems = ref<PickerCandidate[]>([])
  const deadLetterItems = ref<PickerCandidate[]>([])
  const alertItems = ref<PickerCandidate[]>([])
  const fileItems = ref<PickerCandidate[]>([])
  const outboxItems = ref<PickerCandidate[]>([])
  const jobDefItems = ref<PickerCandidate[]>([])
  const approvalItems = ref<PickerCandidate[]>([])
  const workerItems = ref<PickerCandidate[]>([])
  const queueItems = ref<PickerCandidate[]>([])
  const fileTemplateItems = ref<PickerCandidate[]>([])
  let loadSeq = 0

  const tabLabelMap = computed<Record<PickerTab, string>>(() => ({
    workflow: t('aiPanel.pickTabWorkflow'),
    job: t('aiPanel.pickTabJob'),
    deadLetter: t('aiPanel.pickTabDeadLetter'),
    alert: t('aiPanel.pickTabAlert'),
    file: t('aiPanel.pickTabFile'),
    outbox: t('aiPanel.pickTabOutbox'),
    jobDef: t('aiPanel.pickTabJobDef'),
    approval: t('aiPanel.pickTabApproval'),
    worker: t('aiPanel.pickTabWorker'),
    queue: t('aiPanel.pickTabQueue'),
    fileTemplate: t('aiPanel.pickTabFileTemplate'),
  }))

  const TAB_OBJECT_TYPE_MAP: Record<PickerTab, AiReferenceObjectType> = {
    workflow: 'WORKFLOW_RUN',
    job: 'JOB_INSTANCE',
    deadLetter: 'DEAD_LETTER',
    alert: 'ALERT',
    file: 'FILE',
    outbox: 'OUTBOX',
    jobDef: 'JOB_DEFINITION',
    approval: 'APPROVAL',
    worker: 'WORKER',
    queue: 'QUEUE',
    fileTemplate: 'FILE_TEMPLATE',
  }

  const tabOptions = computed<
    Array<{ label: string; value: PickerTab; supportsServerContext: boolean }>
  >(() =>
    allowedTabs.value.map((value) => ({
      label: tabLabelMap.value[value],
      value,
      supportsServerContext: isServerObjectContextType(TAB_OBJECT_TYPE_MAP[value]),
    })),
  )

  const activeTabSupportsServerContext = computed(() =>
    isServerObjectContextType(TAB_OBJECT_TYPE_MAP[activeTab.value]),
  )

  const currentItems = computed(() => {
    switch (activeTab.value) {
      case 'job':
        return jobItems.value
      case 'deadLetter':
        return deadLetterItems.value
      case 'alert':
        return alertItems.value
      case 'file':
        return fileItems.value
      case 'outbox':
        return outboxItems.value
      case 'jobDef':
        return jobDefItems.value
      case 'approval':
        return approvalItems.value
      case 'worker':
        return workerItems.value
      case 'queue':
        return queueItems.value
      case 'fileTemplate':
        return fileTemplateItems.value
      default:
        return workflowItems.value
    }
  })

  const filteredItems = computed(() => {
    const raw = searchQuery.value.trim().toLowerCase()
    if (!raw) return currentItems.value
    const normalized = raw.replace(/^#/, '')
    return currentItems.value.filter((item) => {
      const haystack = `${item.label} ${item.meta} ${item.objectId} ${item.status}`.toLowerCase()
      return haystack.includes(raw) || (Boolean(normalized) && haystack.includes(normalized))
    })
  })

  function supportsRemoteKeyword(tab: PickerTab): boolean {
    return tab === 'jobDef' || tab === 'file' || tab === 'job'
  }

  // 远端按编码/文件名查询时保留已加载候选并去重合并，避免按中文名称、状态或 ID 搜索时被清空
  function mergeCandidates(
    incoming: PickerCandidate[],
    existing: PickerCandidate[],
    isSearch: boolean,
  ): PickerCandidate[] {
    if (!isSearch) return incoming
    const seen = new Set(incoming.map((item) => item.key))
    return [...incoming, ...existing.filter((item) => !seen.has(item.key))]
  }

  function statusTone(status?: string | null): 'danger' | 'warning' | 'info' {
    const s = (status ?? '').toUpperCase()
    if (
      s.includes('FAIL') ||
      s.includes('DEAD') ||
      s.includes('ERROR') ||
      s.includes('CRITICAL') ||
      s.includes('TERMINATED')
    ) {
      return 'danger'
    }
    if (
      s.includes('WAIT') ||
      s.includes('BLOCK') ||
      s.includes('RETRY') ||
      s.includes('WARN') ||
      s.includes('PENDING')
    ) {
      return 'warning'
    }
    return 'info'
  }

  function isCoreTab(tab: PickerTab): boolean {
    return tab === 'workflow' || tab === 'job' || tab === 'deadLetter'
  }

  async function loadCoreTabs(tenantId: string, seq: number, keyword = ''): Promise<boolean> {
    const trimmed = keyword.trim()
    const [runsRes, jobsRes, dlRes] = await Promise.allSettled([
      instanceApi.workflowRuns({ tenantId, page: 1, pageSize: PICKER_FETCH_LIMIT }),
      instanceApi.list({
        tenantId,
        page: 1,
        pageSize: PICKER_FETCH_LIMIT,
        instanceStatus: 'FAILED',
        ...(trimmed ? { jobCode: trimmed } : {}),
      }),
      queryDeadLetters(tenantId),
    ])
    if (seq !== loadSeq || tenant.tenantId !== tenantId) return false
    const allRejected =
      runsRes.status === 'rejected' && jobsRes.status === 'rejected' && dlRes.status === 'rejected'
    if (allRejected) {
      loadError.value = true
      return false
    }

    const runs = runsRes.status === 'fulfilled' ? runsRes.value.records : []
    workflowItems.value = runs.slice(0, PICKER_FETCH_LIMIT).map((run) => ({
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
    const mappedJobs: PickerCandidate[] = jobs.slice(0, PICKER_FETCH_LIMIT).map((job) => ({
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
    jobItems.value = mergeCandidates(mappedJobs, jobItems.value, Boolean(trimmed))

    const deadLetters = dlRes.status === 'fulfilled' ? dlRes.value : []
    deadLetterItems.value = deadLetters.slice(0, PICKER_FETCH_LIMIT).map((dl) => ({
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

    loadedTabs.value.add('workflow')
    loadedTabs.value.add('job')
    loadedTabs.value.add('deadLetter')
    lastRemoteQueryByTab.set('job', trimmed)
    return true
  }

  async function loadExtendedTab(
    tab: PickerTab,
    tenantId: string,
    seq: number,
    keyword = '',
  ): Promise<void> {
    const trimmed = keyword.trim()
    if (tab === 'alert') {
      const page = await queryAlertsPage(tenantId, 1, PICKER_FETCH_LIMIT, { status: 'OPEN' })
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      alertItems.value = (page.items ?? []).slice(0, PICKER_FETCH_LIMIT).map((item) => ({
        key: `alert-${item.id}`,
        objectType: 'ALERT',
        objectId: String(item.id),
        pageType: 'ops-summary',
        label: t('aiPanel.entityAlert', { id: item.id }),
        meta: [item.alertType, item.traceId].filter(Boolean).join(' · '),
        status: item.severity ?? item.status ?? '',
        tone: statusTone(item.severity ?? item.status),
        prompt: t('aiPanel.promptAlert', {
          type: item.alertType || `#${item.id}`,
          trace: item.traceId || '-',
        }),
        targetRoute: item.traceId
          ? `/observability/alerts?traceId=${encodeURIComponent(item.traceId)}`
          : '/observability/alerts?status=OPEN',
      }))
      loadedTabs.value.add('alert')
      return
    }
    if (tab === 'file') {
      const res = await fileApi.list({
        tenantId,
        page: 1,
        pageSize: PICKER_FETCH_LIMIT,
        ...(trimmed ? { fileName: trimmed } : {}),
      })
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      const mappedFiles: PickerCandidate[] = (res.records ?? [])
        .slice(0, PICKER_FETCH_LIMIT)
        .map((file) => {
          const displayName = file.fileName || String(file.id)
          return {
            key: `file-${file.id}`,
            objectType: 'FILE',
            objectId: String(file.id),
            pageType: 'ops-summary',
            label: t('aiPanel.entityFile', { name: displayName }),
            meta: [file.bizType, file.bizDate].filter(Boolean).join(' · '),
            status: file.fileStatus ?? '',
            tone: statusTone(file.fileStatus),
            prompt: t('aiPanel.promptFileRef', {
              name: displayName,
              bizType: file.bizType || '-',
              status: file.fileStatus || '-',
            }),
            targetRoute: file.traceId
              ? `/files/list?traceId=${encodeURIComponent(file.traceId)}`
              : '/files/list',
          }
        })
      fileItems.value = mergeCandidates(mappedFiles, fileItems.value, Boolean(trimmed))
      loadedTabs.value.add('file')
      lastRemoteQueryByTab.set('file', trimmed)
      return
    }
    if (tab === 'outbox') {
      const page = await queryOutboxDeliveriesPage(tenantId, 1, PICKER_FETCH_LIMIT)
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      outboxItems.value = (page.items ?? []).slice(0, PICKER_FETCH_LIMIT).map((ev) => ({
        key: `outbox-${ev.id}`,
        objectType: 'OUTBOX',
        objectId: String(ev.id),
        pageType: 'trace',
        label: t('aiPanel.entityOutbox', { id: ev.id }),
        meta: [ev.eventType, ev.eventKey].filter(Boolean).join(' · '),
        status: ev.deliveryStatus ?? '',
        tone: statusTone(ev.deliveryStatus),
        prompt: t('aiPanel.promptOutboxError', {
          id: ev.id,
          type: ev.eventType || '-',
        }),
        targetRoute: '/observability/outbox?tab=delivery',
      }))
      loadedTabs.value.add('outbox')
      return
    }
    if (tab === 'jobDef') {
      const page = await jobApi.listDefinitionsPaged({
        tenantId,
        pageNo: 1,
        pageSize: PICKER_FETCH_LIMIT,
        ...(trimmed ? { jobCode: trimmed } : {}),
      })
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      const mappedDefs: PickerCandidate[] = (page.records ?? [])
        .slice(0, PICKER_FETCH_LIMIT)
        .map((def) => ({
          key: `jobdef-${def.id}`,
          objectType: 'JOB_DEFINITION',
          objectId: String(def.id),
          pageType: 'job-definition',
          label: t('aiPanel.entityJobDef', { code: def.jobCode || `#${def.id}` }),
          meta: [def.jobName, def.jobType].filter(Boolean).join(' · '),
          status: def.enabled ? 'ENABLED' : 'DISABLED',
          tone: def.enabled ? 'info' : 'warning',
          prompt: t('aiPanel.promptJobDefRef', {
            code: def.jobCode || `#${def.id}`,
            name: def.jobName || '-',
          }),
          targetRoute: `/jobs/definitions/${def.id}`,
        }))
      jobDefItems.value = mergeCandidates(mappedDefs, jobDefItems.value, Boolean(trimmed))
      loadedTabs.value.add('jobDef')
      lastRemoteQueryByTab.set('jobDef', trimmed)
      return
    }
    if (tab === 'approval') {
      const page = await queryApprovalsPage(tenantId, 1, PICKER_FETCH_LIMIT, {
        approvalStatus: 'PENDING',
      })
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      approvalItems.value = (page.items ?? []).slice(0, PICKER_FETCH_LIMIT).map((item) => {
        const code = item.approvalNo || `#${item.id}`
        return {
          key: `approval-${item.id}`,
          objectType: 'APPROVAL',
          objectId: String(item.id),
          pageType: 'ops-summary',
          label: t('aiPanel.entityApproval', { code }),
          meta: [item.actionType, item.requesterId].filter(Boolean).join(' · '),
          status: item.approvalStatus ?? '',
          tone: statusTone(item.approvalStatus),
          prompt: t('aiPanel.promptApprovalRef', {
            code,
            action: item.actionType || '-',
            status: item.approvalStatus || '-',
          }),
          targetRoute: '/approvals',
        }
      })
      loadedTabs.value.add('approval')
      return
    }
    if (tab === 'worker' || tab === 'queue') {
      const snapshot = await getSchedulerSnapshot(tenantId, true)
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      workerItems.value = (snapshot.workers ?? []).slice(0, PICKER_FETCH_LIMIT).map((w) => {
        const loadText = String(w.currentLoad ?? 0)
        return {
          key: `worker-${w.workerCode}`,
          objectType: 'WORKER',
          objectId: String(w.workerCode),
          pageType: 'ops-summary',
          label: t('aiPanel.entityWorker', { id: w.workerCode }),
          meta: [w.workerGroup, loadText].filter(Boolean).join(' · '),
          status: w.status ?? '',
          tone: statusTone(w.status),
          prompt: t('aiPanel.promptWorkerRef', {
            id: w.workerCode,
            status: w.status || '-',
            load: loadText,
          }),
          targetRoute: '/workers/management',
        }
      })
      queueItems.value = (snapshot.queues ?? []).slice(0, PICKER_FETCH_LIMIT).map((q) => ({
        key: `queue-${q.queueCode}`,
        objectType: 'QUEUE',
        objectId: String(q.queueCode),
        pageType: 'ops-summary',
        label: t('aiPanel.entityQueue', { code: q.queueCode }),
        meta: `${q.activeJobs ?? 0}/${q.effectiveMaxRunningJobs ?? 0}`,
        status: (q.waitingPartitions ?? 0) > 0 ? `WAIT ${q.waitingPartitions}` : 'OK',
        tone: (q.waitingPartitions ?? 0) > 0 ? 'warning' : 'info',
        prompt: t('aiPanel.promptQueueRef', {
          code: q.queueCode,
          active: q.activeJobs ?? 0,
          waiting: q.waitingPartitions ?? 0,
        }),
        targetRoute: '/governance/queues',
      }))
      loadedTabs.value.add('worker')
      loadedTabs.value.add('queue')
      return
    }
    if (tab === 'fileTemplate') {
      const page = await queryFileTemplates(tenantId, 1, PICKER_FETCH_LIMIT)
      if (seq !== loadSeq || tenant.tenantId !== tenantId) return
      fileTemplateItems.value = (page.items ?? []).slice(0, PICKER_FETCH_LIMIT).map((tpl) => {
        const code = tpl.templateCode || `#${tpl.id}`
        return {
          key: `tpl-${tpl.id}`,
          objectType: 'FILE_TEMPLATE',
          objectId: String(tpl.id),
          pageType: 'ops-summary',
          label: t('aiPanel.entityFileTemplate', { code }),
          meta: [tpl.templateName, tpl.bizType].filter(Boolean).join(' · '),
          status: tpl.enabled ? 'ENABLED' : 'DISABLED',
          tone: tpl.enabled ? 'info' : 'warning',
          prompt: t('aiPanel.promptFileTemplateRef', {
            code,
            name: tpl.templateName || '-',
          }),
          targetRoute: '/files/templates',
        }
      })
      loadedTabs.value.add('fileTemplate')
    }
  }

  async function loadActiveTab(force = false) {
    const tenantId = tenant.tenantId
    if (!tenantId) return
    if (loadedTenantId.value !== tenantId) {
      loadedTenantId.value = tenantId
      loadedTabs.value = new Set()
      lastRemoteQueryByTab.clear()
    }
    const tab = activeTab.value
    const keyword = supportsRemoteKeyword(tab) ? searchQuery.value.trim() : ''
    const remoteQueryChanged =
      supportsRemoteKeyword(tab) && (lastRemoteQueryByTab.get(tab) ?? '') !== keyword
    if (!force && !remoteQueryChanged && loadedTabs.value.has(tab) && !loadError.value) return
    const seq = ++loadSeq
    loading.value = true
    loadError.value = false
    try {
      if (isCoreTab(tab)) {
        await loadCoreTabs(tenantId, seq, tab === 'job' ? keyword : '')
      } else {
        await loadExtendedTab(tab, tenantId, seq, keyword)
      }
    } catch {
      if (seq === loadSeq) loadError.value = true
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  function selectFirstMatch() {
    const first = filteredItems.value[0]
    if (first) selectItem(first)
  }

  function selectTab(tab: PickerTab) {
    activeTab.value = tab
    void loadActiveTab(false)
  }

  function selectItem(item: PickerCandidate) {
    popoverOpen.value = false
    emit('select', {
      pageType: item.pageType,
      objectType: item.objectType,
      objectId: item.objectId,
      label: item.label,
      prompt: item.prompt,
      targetRoute: item.targetRoute,
    })
  }

  function togglePopover() {
    if (props.disabled) return
    if (popoverOpen.value) {
      popoverOpen.value = false
      return
    }
    open()
  }

  function open() {
    if (props.disabled || !allowedTabs.value.length) return
    activeTab.value = allowedTabs.value[0]
    searchQuery.value = ''
    popoverOpen.value = true
    void loadActiveTab(false)
  }

  function close() {
    popoverOpen.value = false
    searchQuery.value = ''
  }

  watch(searchQuery, () => {
    if (!popoverOpen.value || !supportsRemoteKeyword(activeTab.value)) return
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
    searchDebounceTimer = setTimeout(() => {
      void loadActiveTab(false)
    }, 240)
  })

  function onGlobalKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && popoverOpen.value) {
      popoverOpen.value = false
    }
  }

  function onGlobalPointerDown(event: PointerEvent) {
    if (!popoverOpen.value) return
    const target = event.target as Node | null
    if (!target) return
    if (anchorRef.value?.contains(target) || panelRef.value?.contains(target)) return
    popoverOpen.value = false
  }

  watch(popoverOpen, (visible) => {
    if (typeof window === 'undefined') return
    if (visible) {
      window.addEventListener('keydown', onGlobalKeydown)
      window.addEventListener('pointerdown', onGlobalPointerDown)
    } else {
      window.removeEventListener('keydown', onGlobalKeydown)
      window.removeEventListener('pointerdown', onGlobalPointerDown)
    }
  })

  onBeforeUnmount(() => {
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer)
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', onGlobalKeydown)
      window.removeEventListener('pointerdown', onGlobalPointerDown)
    }
  })

  defineExpose({ open, close })
</script>

<style scoped>
  .ai-object-picker__anchor {
    display: inline-flex;
    align-items: center;
  }

  .ai-object-picker__trigger.is-labeled {
    padding: 0 11px;
    height: 28px;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-secondary);
    background: color-mix(in srgb, var(--surface-recessed) 66%, var(--color-bg-card));
  }

  .ai-object-picker__trigger.is-labeled:hover {
    color: var(--color-text-primary);
    border-color: var(--color-border);
    background: var(--surface-recessed);
  }

  .ai-object-picker__trigger.is-active {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    background: var(--color-primary-soft);
  }

  .ai-object-picker-panel {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(100% + 8px);
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 14px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-surface-hover);
  }

  .ai-picker-pop-enter-active,
  .ai-picker-pop-leave-active {
    transition:
      opacity 140ms var(--motion-ease-standard),
      transform 140ms var(--motion-ease-standard);
  }

  .ai-picker-pop-enter-from,
  .ai-picker-pop-leave-to {
    opacity: 0;
    transform: translateY(6px);
  }

  .ai-object-picker__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding-bottom: 8px;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 82%, transparent);
  }

  .ai-object-picker__single-tag {
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-size: 12px;
    font-weight: 600;
  }

  .ai-object-picker__head-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    min-width: 0;
  }

  .ai-object-picker__search {
    width: clamp(164px, 22vw, 224px);
  }

  .ai-object-picker__search :deep(.el-input__wrapper) {
    height: 26px;
    min-height: 26px;
    padding: 0 10px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--surface-recessed) 72%, var(--color-bg-card));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-border-light) 90%, transparent) inset;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-object-picker__search :deep(.el-input__wrapper:hover) {
    background: var(--surface-recessed);
    box-shadow: 0 0 0 1px var(--color-border) inset;
  }

  .ai-object-picker__search :deep(.el-input__wrapper.is-focus) {
    background: var(--color-bg-card);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--color-primary) 42%, var(--color-border)) inset,
      0 0 0 2px color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  .ai-object-picker__search :deep(.el-input__inner) {
    height: 24px;
    line-height: 24px;
    font-size: 12px;
    /* focus-ring-override: 外层 .el-input__wrapper.is-focus 已提供焦点环 */
    outline: none;
  }

  .ai-object-picker__search :deep(.el-input__prefix-inner) {
    color: var(--color-text-tertiary);
  }

  .ai-object-picker__icon-btn {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--surface-recessed) 72%, var(--color-bg-card));
    color: var(--color-text-secondary);
    cursor: pointer;
    flex: none;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-object-picker__icon-btn:hover:not(:disabled) {
    background: var(--surface-recessed);
    border-color: var(--color-border);
    color: var(--color-text-primary);
  }

  .ai-object-picker__icon-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .ai-object-picker__icon-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-object-picker__icon-btn.is-spinning svg {
    animation: ai-picker-spin 0.9s linear infinite;
  }

  @keyframes ai-picker-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .ai-object-picker__tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px;
    min-width: 0;
  }

  .ai-object-picker__tab {
    flex: none;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-object-picker__tab:hover {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .ai-object-picker__tab.is-active {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .ai-object-picker__tab:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-object-picker__capability {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 85%, transparent);
    background: color-mix(in srgb, var(--surface-recessed) 55%, var(--color-bg-card));
    font-size: 11px;
    line-height: 1.4;
    color: var(--color-text-secondary);
  }

  .ai-object-picker__capability-badge {
    flex: none;
    padding: 1px 6px;
    border-radius: 999px;
    font-weight: 600;
    font-size: 10.5px;
    white-space: nowrap;
  }

  .ai-object-picker__capability.is-server .ai-object-picker__capability-badge {
    color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  }

  .ai-object-picker__capability.is-text-only .ai-object-picker__capability-badge {
    color: var(--color-text-secondary);
    background: color-mix(in srgb, var(--color-border) 45%, transparent);
  }

  .ai-object-picker__capability-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-object-picker__body {
    height: 264px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }

  .ai-object-picker__skeleton {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 4px 2px;
  }

  .ai-object-picker__skeleton-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 8px;
  }

  .ai-object-picker__skeleton-line {
    display: block;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-border-light) 75%, var(--surface-recessed));
    animation: ai-picker-pulse 1.3s ease-in-out infinite;
  }

  .ai-object-picker__skeleton-line.is-primary {
    width: 38%;
    height: 11px;
  }

  .ai-object-picker__skeleton-line.is-sub {
    width: 62%;
    height: 9px;
    opacity: 0.7;
  }

  @keyframes ai-picker-pulse {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 0.9;
    }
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
    gap: 2px;
  }

  /* 无框命令面板列表行：避免弹窗内框套框，悬停柔底反馈 */
  .ai-object-picker__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    padding: 7px 9px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--color-text-primary);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-object-picker__item:hover {
    background: var(--color-bg-subtle);
  }

  .ai-object-picker__item:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: -2px;
  }

  .ai-object-picker__item-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 2px;
  }

  .ai-object-picker__item-head {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .ai-object-picker__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex: none;
    background: var(--color-success);
  }

  .ai-object-picker__dot.is-danger {
    background: var(--color-danger);
  }

  .ai-object-picker__dot.is-warning {
    background: var(--color-warning);
  }

  .ai-object-picker__item-title {
    font-size: 12.5px;
    font-weight: 550;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-object-picker__item-meta {
    padding-left: 12px;
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-object-picker__badge {
    flex: none;
    font-size: 11px;
    font-weight: 500;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
  }

  .ai-object-picker__badge--danger {
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .ai-object-picker__badge--warning {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }
</style>
