<template>
  <PageContainer>
    <div class="workspace-card workspace-card--flat-body">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="diagStatusFilter"
            :items="diagStatusItems"
            :aria-label="t('common.status')"
            @update:model-value="onDiagStatusFilterChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <div
            class="diag-layout-switch"
            role="group"
            :aria-label="t('opsDiagnostic.viewModeAria')"
          >
            <el-tooltip :content="t('opsDiagnostic.viewSplit')" placement="top" :trigger-keys="[]">
              <button
                type="button"
                class="diag-layout-switch__btn"
                :class="{ 'is-active': diagViewMode === 'split' }"
                :aria-pressed="diagViewMode === 'split'"
                :aria-label="t('opsDiagnostic.viewSplit')"
                @click="diagViewMode = 'split'"
              >
                <Columns2 :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
            <el-tooltip :content="t('opsDiagnostic.viewCards')" placement="top" :trigger-keys="[]">
              <button
                type="button"
                class="diag-layout-switch__btn"
                :class="{ 'is-active': diagViewMode === 'cards' }"
                :aria-pressed="diagViewMode === 'cards'"
                :aria-label="t('opsDiagnostic.viewCards')"
                @click="diagViewMode = 'cards'"
              >
                <LayoutGrid :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </div>
          <el-button plain :icon="Tools" @click="remediationDialogVisible = true">
            {{ t('opsDiagnostic.cardRemediation') }}
          </el-button>
          <el-button
            v-if="canExportForensics"
            plain
            :icon="FileArchive"
            @click="forensicDialogVisible = true"
          >
            {{ t('opsDiagnostic.forensicTitle') }}
          </el-button>
          <el-button :icon="Refresh" :loading="anyLoading" @click="runAll">
            {{ t('opsDiagnostic.btnRunAll') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <section class="diag-section">
          <div v-if="diagCards.length && diagViewMode === 'split'" class="diag-workbench">
            <div
              class="diag-list"
              role="listbox"
              :aria-label="t('opsDiagnostic.sectionDiagnostics')"
            >
              <article
                v-for="card in diagCards"
                :key="card.key"
                class="diag-card diag-list__item"
                role="option"
                tabindex="0"
                :aria-selected="selectedDiagKey === card.key"
                :class="[
                  {
                    'is-active': selectedDiagKey === card.key,
                    'is-error': card.error,
                    'is-warning': !card.error && card.hasIssue,
                  },
                  cardHighlightClass(card),
                ]"
                @click="selectDiagCard(card.key)"
                @keydown.enter.prevent="selectDiagCard(card.key)"
                @keydown.space.prevent="selectDiagCard(card.key)"
              >
                <span class="diag-card__icon">
                  <el-icon><component :is="card.icon" /></el-icon>
                </span>
                <div class="diag-card__title">
                  <div class="diag-card__title-row">
                    <h3>{{ card.title }}</h3>
                    <el-tag size="small" effect="plain" :type="diagStatusMeta(card).type">
                      {{ diagStatusMeta(card).label }}
                    </el-tag>
                  </div>
                  <p>{{ card.desc }}</p>
                </div>
              </article>
            </div>

            <article
              v-if="selectedDiagCard"
              class="diag-detail"
              :class="{
                'is-error': selectedDiagCard.error,
                'is-warning': !selectedDiagCard.error && selectedDiagCard.hasIssue,
              }"
            >
              <header class="diag-detail__head">
                <div class="diag-card__head">
                  <span class="diag-card__icon">
                    <el-icon><component :is="selectedDiagCard.icon" /></el-icon>
                  </span>
                  <div class="diag-card__title">
                    <div class="diag-card__title-row">
                      <h3>{{ selectedDiagCard.title }}</h3>
                      <el-tag
                        size="small"
                        effect="plain"
                        :type="diagStatusMeta(selectedDiagCard).type"
                      >
                        {{ diagStatusMeta(selectedDiagCard).label }}
                      </el-tag>
                    </div>
                    <p>{{ selectedDiagCard.desc }}</p>
                  </div>
                </div>
                <div v-if="selectedDiagCard.lastRunAt" class="diag-detail__actions">
                  <span class="diag-card__time">
                    {{ t('opsDiagnostic.lastRunAt', { time: selectedDiagCard.lastRunAt }) }}
                  </span>
                </div>
              </header>

              <div v-if="selectedDiagCard.hasData" class="diag-card__result diag-detail__body">
                <component :is="selectedDiagCard.resultRender" />
              </div>
              <div v-else-if="selectedDiagCard.loading" class="diag-detail__empty">
                <el-skeleton :rows="4" animated />
              </div>
              <div v-else class="diag-detail__empty">
                <span>{{ t('opsDiagnostic.statusIdle') }}</span>
              </div>
            </article>
          </div>

          <!-- 卡片总览形态：一屏 3×3 齐整展示所有诊断项，点击任意卡片弹出居中详情弹窗 -->
          <div v-else-if="diagCards.length && diagViewMode === 'cards'" class="diag-overview-grid">
            <article
              v-for="card in diagCards"
              :key="card.key"
              class="diag-card diag-overview-card"
              role="button"
              tabindex="0"
              :class="[
                {
                  'is-error': card.error,
                  'is-warning': !card.error && card.hasIssue,
                },
                cardHighlightClass(card),
              ]"
              @click="openCardModal(card.key)"
              @keydown.enter.prevent="openCardModal(card.key)"
              @keydown.space.prevent="openCardModal(card.key)"
            >
              <header class="diag-card__head">
                <span class="diag-card__icon">
                  <el-icon><component :is="card.icon" /></el-icon>
                </span>
                <div class="diag-card__title">
                  <div class="diag-card__title-row">
                    <h3>{{ card.title }}</h3>
                    <el-tag size="small" effect="plain" :type="diagStatusMeta(card).type">
                      {{ diagStatusMeta(card).label }}
                    </el-tag>
                  </div>
                  <p>{{ card.desc }}</p>
                </div>
              </header>
              <footer class="diag-overview-card__foot">
                <span v-if="card.lastRunAt" class="diag-card__time">
                  {{ t('opsDiagnostic.lastRunAt', { time: card.lastRunAt }) }}
                </span>
                <span class="diag-overview-card__cta">
                  {{ t('opsDiagnostic.clickToInspect') }}
                  <ArrowUpRight :size="12" aria-hidden="true" />
                </span>
              </footer>
            </article>
          </div>
        </section>
      </div>
    </div>

    <!-- 卡片视图点击放大详情弹窗 -->
    <el-dialog
      v-model="detailDialogVisible"
      :title="selectedDiagCard?.title ?? ''"
      width="760px"
      align-center
      class="diag-inspect-dialog"
    >
      <div v-if="selectedDiagCard" class="diag-dialog-body">
        <div class="diag-dialog-lead">
          <p class="diag-dialog-desc">{{ selectedDiagCard.desc }}</p>
          <span v-if="selectedDiagCard.lastRunAt" class="diag-card__time">
            {{ t('opsDiagnostic.lastRunAt', { time: selectedDiagCard.lastRunAt }) }}
          </span>
        </div>
        <div v-if="selectedDiagCard.hasData" class="diag-card__result diag-inspect-dialog__body">
          <component :is="selectedDiagCard.resultRender" />
        </div>
        <div v-else-if="selectedDiagCard.loading" class="diag-detail__empty">
          <el-skeleton :rows="4" animated />
        </div>
        <div v-else class="diag-detail__empty">
          <span>{{ t('opsDiagnostic.statusIdle') }}</span>
        </div>
      </div>
    </el-dialog>

    <!-- Outbox 补救：高危低频操作，居中弹窗承载 -->
    <el-dialog
      v-model="remediationDialogVisible"
      :title="t('opsDiagnostic.cardRemediation')"
      width="480px"
      align-center
    >
      <div class="diag-dialog-body diag-card--danger">
        <p class="diag-dialog-desc">{{ t('opsDiagnostic.descRemediation') }}</p>
        <div class="diag-card__hint">
          <el-icon><InfoFilled /></el-icon>
          <span>{{ t('opsDiagnostic.remediationPrereq') }}</span>
        </div>
        <footer class="diag-card__action diag-card__action--dual button-row--gap">
          <el-tooltip
            :content="cleanupDisableReason || t('opsDiagnostic.cleanupTip')"
            placement="top"
            :trigger-keys="[]"
          >
            <span class="diag-card__btn-wrap">
              <el-button
                type="warning"
                plain
                size="small"
                :icon="Delete"
                :loading="cleaning"
                :disabled="!!cleanupDisableReason || writesFrozen"
                v-track-click="t('opsDiagnostic.trackCleanup')"
                @click="doCleanup"
              >
                {{ t('opsDiagnostic.btnCleanup') }}
              </el-button>
            </span>
          </el-tooltip>
          <el-tooltip
            :content="republishDisableReason || t('opsDiagnostic.republishTip')"
            placement="top"
            :trigger-keys="[]"
          >
            <span class="diag-card__btn-wrap">
              <el-button
                type="primary"
                plain
                size="small"
                :icon="Promotion"
                :loading="republishing"
                :disabled="!!republishDisableReason || writesFrozen"
                v-track-click="t('opsDiagnostic.trackRepublish')"
                @click="doRepublish"
              >
                {{ t('opsDiagnostic.btnRepublish') }}
              </el-button>
            </span>
          </el-tooltip>
        </footer>
      </div>
    </el-dialog>

    <!-- 取证包导出：管理员低频导出工具，居中弹窗承载 -->
    <el-dialog
      v-if="canExportForensics"
      v-model="forensicDialogVisible"
      :title="t('opsDiagnostic.forensicTitle')"
      width="580px"
      align-center
    >
      <div id="forensic-export-card" class="diag-dialog-body forensic-export">
        <div class="diag-dialog-lead">
          <p class="diag-dialog-desc">{{ t('opsDiagnostic.forensicDescription') }}</p>
          <span class="diag-card__title-badges">
            <el-tag size="small" effect="plain" type="warning">
              {{ t('opsDiagnostic.forensicAdminOnly') }}
            </el-tag>
            <el-tooltip
              :content="t('opsDiagnostic.forensicSensitiveDataNotice')"
              placement="top"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="diag-card__info-btn"
                :aria-label="t('opsDiagnostic.forensicSensitiveDataNotice')"
              >
                <el-icon><InfoFilled /></el-icon>
              </button>
            </el-tooltip>
          </span>
        </div>

        <el-form label-position="top" size="small" class="forensic-export__form" @submit.prevent>
          <el-form-item :label="t('opsDiagnostic.forensicDateFrom')">
            <el-date-picker
              v-model="forensicDateFrom"
              type="date"
              value-format="YYYY-MM-DD"
              :placeholder="t('opsDiagnostic.forensicDatePlaceholder')"
              :disabled="forensicPending || forensicDownloading"
            />
          </el-form-item>
          <el-form-item :label="t('opsDiagnostic.forensicDateTo')">
            <el-date-picker
              v-model="forensicDateTo"
              type="date"
              value-format="YYYY-MM-DD"
              :placeholder="t('opsDiagnostic.forensicDatePlaceholder')"
              :disabled="forensicPending || forensicDownloading"
            />
          </el-form-item>
          <el-form-item class="forensic-export__codes" :label="t('opsDiagnostic.forensicJobCodes')">
            <el-input
              v-model="forensicJobCodeText"
              clearable
              :placeholder="t('opsDiagnostic.forensicJobCodesPlaceholder')"
              :disabled="forensicPending || forensicDownloading"
            />
          </el-form-item>
        </el-form>

        <p v-if="forensicValidationKey" class="forensic-export__validation" role="alert">
          {{ t(`opsDiagnostic.${forensicValidationKey}`) }}
        </p>
        <el-alert
          v-if="forensicErrorKey"
          class="forensic-export__error"
          type="error"
          :closable="false"
          show-icon
          :title="t(`opsDiagnostic.${forensicErrorKey}`)"
        />

        <footer class="diag-card__action forensic-export__actions button-row--gap">
          <el-button
            type="warning"
            plain
            size="small"
            :icon="FileArchive"
            :loading="forensicPending"
            :disabled="
              writesFrozen || !tenant.tenantId || !!forensicValidationKey || forensicDownloading
            "
            @click="submitForensicExport"
          >
            {{ t('opsDiagnostic.forensicCreate') }}
          </el-button>
          <el-button
            type="primary"
            plain
            size="small"
            :icon="Download"
            :loading="forensicDownloading"
            :disabled="
              !forensicExport || forensicExport.status !== 'COMPLETED' || !forensicExport.sha256
            "
            @click="downloadForensicBundle"
          >
            {{ t('opsDiagnostic.forensicDownload') }}
          </el-button>
        </footer>

        <div v-if="forensicExport" class="diag-card__result forensic-export__result">
          <table class="diag-mini-table">
            <tbody>
              <tr>
                <th>{{ t('opsDiagnostic.forensicExportId') }}</th>
                <td class="mono">{{ forensicExport.exportId }}</td>
              </tr>
              <tr>
                <th>{{ t('opsDiagnostic.forensicStatus') }}</th>
                <td>{{ forensicStatusLabel }}</td>
              </tr>
              <tr>
                <th>{{ t('opsDiagnostic.forensicFileSize') }}</th>
                <td class="mono">{{ forensicSizeText }}</td>
              </tr>
              <tr>
                <th>{{ t('opsDiagnostic.forensicSha256') }}</th>
                <td>
                  <code>{{ forensicExport.sha256 || '—' }}</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </el-dialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import {
    computed,
    h,
    inject,
    nextTick,
    onMounted,
    reactive,
    ref,
    watch,
    type Component,
  } from 'vue'
  import { routeLocationKey } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import {
    Activity,
    ArrowUpRight,
    BarChart3,
    Columns2,
    Cpu,
    Database,
    Trash2 as Delete,
    Download,
    FileArchive,
    Gauge,
    Hourglass,
    Info as InfoFilled,
    LayoutGrid,
    Lock,
    Monitor,
    Send as Promotion,
    RefreshCw as Refresh,
    Wrench as Tools,
    TriangleAlert as Warning,
  } from '@lucide/vue'
  import { getKafkaLag, getOutboxStats, cleanupOutbox, republishOutbox } from '@/api/ops'
  import {
    getClusterDiagnostic,
    getShedLockStatus,
    getWorkerConsistency,
    getOutboxHealth,
    getTerminalChildrenHealth,
    getStalePipelinesHealth,
    getStorageRetentionHealth,
    type StalePipelinesResponse,
    type StorageRetentionResponse,
  } from '@/api/clusterDiagnostic'
  import { downloadBlob } from '@/utils/download'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { purifyHtml } from '@/utils/safeHtml'
  import { createIdempotencyKey } from '@/utils/idempotency'
  import { todayBusinessDate } from '@/utils/datetime'
  import {
    downloadForensicExport,
    requestForensicExport,
    type ForensicExportResponse,
  } from '@/api/forensic'
  import PageContainer from '@/components/common/PageContainer.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import StalePipelineDiagnosticBody from './components/StalePipelineDiagnosticBody.vue'
  import StorageRetentionHealthBody from './components/StorageRetentionHealthBody.vue'
  import { fmtClockTime } from '@/utils/datetime'
  import { createOpsDiagnosticSummaries, hasDiagnosticCardIssue } from './opsDiagnosticPresentation'
  import { positiveLongId } from '@/utils/positiveLongId'

  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const {
    writesFrozen,
    disabledReason: maintenanceWriteReason,
    ensureWriteAvailable,
  } = useWriteAvailability()
  const auth = useAuthStore()
  const canExportForensics = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const forensicDateFrom = ref(todayBusinessDate())
  const forensicDateTo = ref(todayBusinessDate())
  const forensicJobCodeText = ref('')
  const forensicPending = ref(false)
  const forensicDownloading = ref(false)
  const forensicErrorKey = ref('')
  const forensicExport = ref<ForensicExportResponse | null>(null)
  const forensicStatusLabel = computed(() => {
    const status = forensicExport.value?.status ?? ''
    const key = `opsDiagnostic.forensicExportStatus.${status}`
    return te(key) ? t(key) : status
  })
  const forensicExportTenantId = ref('')
  let forensicRequestSequence = 0

  const forensicJobCodes = computed(() =>
    forensicJobCodeText.value
      .split(/[\s,，]+/u)
      .map((code) => code.trim())
      .filter(Boolean),
  )

  function parseBusinessDate(value: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null
    const timestamp = Date.parse(`${value}T00:00:00Z`)
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
      return null
    }
    return timestamp
  }

  const forensicValidationKey = computed(() => {
    const from = parseBusinessDate(forensicDateFrom.value)
    const to = parseBusinessDate(forensicDateTo.value)
    if (from == null || to == null) return 'forensicInvalidDate'
    if (from > to) return 'forensicDateOrderError'
    if (Math.floor((to - from) / 86_400_000) + 1 > 31) return 'forensicRangeTooLong'
    if (forensicJobCodes.value.length > 100) return 'forensicTooManyJobCodes'
    if (forensicJobCodes.value.some((code) => code.length > 128)) {
      return 'forensicJobCodeTooLong'
    }
    return ''
  })

  const forensicSizeText = computed(() => {
    const size = forensicExport.value?.fileSizeBytes
    return typeof size === 'number' && Number.isFinite(size)
      ? new Intl.NumberFormat().format(size)
      : '—'
  })

  watch(
    () => tenant.tenantId,
    () => {
      forensicRequestSequence += 1
      forensicExport.value = null
      forensicExportTenantId.value = ''
      forensicErrorKey.value = ''
      forensicPending.value = false
      forensicDownloading.value = false
    },
    { flush: 'sync' },
  )

  async function submitForensicExport() {
    if (!canExportForensics.value || !tenant.tenantId || !ensureWriteAvailable()) return
    if (forensicValidationKey.value) return
    const tenantId = tenant.tenantId
    const dateFrom = forensicDateFrom.value
    const dateTo = forensicDateTo.value
    const jobCodes = forensicJobCodes.value
    const sequence = ++forensicRequestSequence
    try {
      await confirmDanger({
        verb: t('opsDiagnostic.forensicConfirmTitle'),
        target: t('opsDiagnostic.forensicConfirmTarget', {
          from: dateFrom,
          to: dateTo,
          jobs: jobCodes.length,
        }),
        consequence: t('opsDiagnostic.forensicConfirmConsequence'),
        irreversible: true,
      })
    } catch {
      return
    }
    if (sequence !== forensicRequestSequence || tenant.tenantId !== tenantId) return
    forensicPending.value = true
    forensicErrorKey.value = ''
    forensicExport.value = null
    try {
      const response = await requestForensicExport(
        {
          tenantId,
          bizDateFrom: dateFrom,
          bizDateTo: dateTo,
          jobCodes: jobCodes.length ? jobCodes : undefined,
          exportFormat: 'BUNDLE',
        },
        createIdempotencyKey(),
      )
      if (sequence !== forensicRequestSequence || tenant.tenantId !== tenantId) return
      forensicExport.value = response
      forensicExportTenantId.value = tenantId
    } catch {
      if (sequence === forensicRequestSequence) forensicErrorKey.value = 'forensicCreateUnknown'
    } finally {
      if (sequence === forensicRequestSequence) forensicPending.value = false
    }
  }

  async function downloadForensicBundle() {
    const exportResult = forensicExport.value
    const tenantId = forensicExportTenantId.value
    if (
      !exportResult ||
      exportResult.status !== 'COMPLETED' ||
      !exportResult.sha256 ||
      !tenantId ||
      tenant.tenantId !== tenantId ||
      !canExportForensics.value
    ) {
      return
    }
    const sequence = forensicRequestSequence
    forensicDownloading.value = true
    forensicErrorKey.value = ''
    try {
      const response = await downloadForensicExport(exportResult.exportId, tenantId)
      if (sequence !== forensicRequestSequence || tenant.tenantId !== tenantId) return
      downloadBlob(response.data, `${exportResult.exportId.replace(/[^a-zA-Z0-9_-]/gu, '_')}.zip`)
    } catch {
      if (sequence === forensicRequestSequence) forensicErrorKey.value = 'forensicDownloadFailed'
    } finally {
      if (sequence === forensicRequestSequence) forensicDownloading.value = false
    }
  }

  const {
    summarizeOutbox,
    summarizeCluster,
    summarizeWorker,
    summarizeOutboxHealth,
    summarizeTerminalChildrenHealth,
  } = createOpsDiagnosticSummaries((key, params) => t(key, params ?? {}))

  // ──────────────────────────────────────────────
  // 7 张诊断卡片状态机
  // ──────────────────────────────────────────────
  interface DiagCard {
    key: string
    icon: Component
    title: string
    desc: string
    loading: boolean
    error: boolean
    expanded: boolean
    data: unknown
    lastRunAt: string
    hasData: boolean
    hasIssue: boolean
    run: () => Promise<void>
    cancel: () => void
    resultRender: () => unknown
  }

  function fmtNow() {
    const currentTime = new Date()
    return fmtClockTime(currentTime)
  }

  function createCard(opts: {
    key: string
    icon: Component
    title: string
    desc: string
    fetch: (tenantId: string) => Promise<unknown>
    /** 渲染展开后的卡片结果体(JsonPreview / el-table 等) */
    render: (data: unknown) => unknown
  }): DiagCard {
    let requestSequence = 0
    const state = reactive({
      loading: false,
      error: false,
      expanded: false,
      data: null as unknown,
      lastRunAt: '',
    }) as Pick<DiagCard, 'loading' | 'error' | 'expanded' | 'data' | 'lastRunAt'>

    async function run() {
      const sequence = ++requestSequence
      const tenantId = tenant.tenantId
      if (!tenantId) return
      state.loading = true
      state.error = false
      try {
        const data = await opts.fetch(tenantId)
        if (sequence !== requestSequence || tenant.tenantId !== tenantId) return
        state.data = data
        state.lastRunAt = fmtNow()
        // 默认仅展开检出异常的卡片，健康卡片保持最小收起态以便一屏扫览
        state.expanded = hasDiagnosticCardIssue(opts.key, data)
      } catch {
        if (sequence !== requestSequence || tenant.tenantId !== tenantId) return
        state.data = null
        state.error = true
      } finally {
        if (sequence === requestSequence) state.loading = false
      }
    }

    function cancel() {
      requestSequence += 1
      state.loading = false
      state.data = null
      state.error = false
      state.expanded = false
      state.lastRunAt = ''
    }

    return reactive({
      key: opts.key,
      icon: opts.icon,
      title: opts.title,
      desc: opts.desc,
      get loading() {
        return state.loading
      },
      get error() {
        return state.error
      },
      get expanded() {
        return state.expanded
      },
      set expanded(v: boolean) {
        state.expanded = v
      },
      get data() {
        return state.data
      },
      get lastRunAt() {
        return state.lastRunAt
      },
      get hasData() {
        return state.data != null
      },
      get hasIssue() {
        return (
          Boolean(state.error) ||
          (state.data != null && hasDiagnosticCardIssue(opts.key, state.data))
        )
      },
      run,
      cancel,
      resultRender: () => opts.render(state.data),
    }) as DiagCard
  }

  // 渲染助手：展开卡片后直接展示核心摘要 + 默认展开第一层的交互式 JSON（去重掉多余的键值列表与二次折叠）
  function renderJsonWithSummary(summarizer: (data: unknown) => string) {
    return (data: unknown) => {
      const safeSummary = purifyHtml(summarizer(data))
      return h('div', { class: 'diag-structured' }, [
        h('p', { class: 'diag-summary', innerHTML: safeSummary }),
        h(JsonPreview, { data }),
      ])
    }
  }

  // Kafka lag 用专属表格
  function renderKafkaLag(data: unknown) {
    if (!Array.isArray(data) || data.length === 0) {
      return h('div', { class: 'diag-empty' }, t('opsDiagnostic.emptyData'))
    }
    const headerCells = [
      h('th', null, 'Group ID'),
      h('th', { class: 'num' }, 'Lag'),
      h('th', { class: 'num' }, 'Partitions'),
    ]
    const headerRow = h('tr', null, headerCells)
    const tableHead = h('thead', null, headerRow)
    const tableRows = (data as Array<Record<string, unknown>>).map((row) => {
      const rowKey = String(row.groupId)
      const groupId = String(row.groupId ?? '')
      const groupCell = h('td', { class: 'mono' }, groupId)
      if (row.error != null || row.totalLag == null || row.partitionCount == null) {
        const message =
          typeof row.error === 'string' && row.error.trim()
            ? row.error
            : t('opsDiagnostic.kafkaLagUnavailable')
        const errorCell = h('td', { class: 'lag-bad', colspan: 2 }, message)
        return h('tr', { key: rowKey }, [groupCell, errorCell])
      }
      const lagValue = Number(row.totalLag)
      const lagLabel = String(row.totalLag)
      const lagClass = lagValue > 0 ? 'lag-bad' : 'lag-ok'
      const partitionCount = String(row.partitionCount)
      const lagBadge = h('span', { class: lagClass }, lagLabel)
      const lagCell = h('td', { class: 'num' }, lagBadge)
      const partitionCell = h('td', { class: 'num' }, partitionCount)
      const rowCells = [groupCell, lagCell, partitionCell]
      return h('tr', { key: rowKey }, rowCells)
    })
    const tableBody = h('tbody', null, tableRows)
    const tableSections = [tableHead, tableBody]
    const table = h('table', { class: 'diag-mini-table' }, tableSections)
    const content = h('div', { class: 'diag-kafka-lag' }, [table])
    return content
  }

  function renderShedLock(data: unknown) {
    const locks = data && typeof data === 'object' && 'locks' in data ? data.locks : undefined
    if (!Array.isArray(locks) || locks.length === 0) {
      return h(JsonPreview, { data })
    }
    const lockNameHeader = h('th', null, t('opsDiagnostic.colLockName'))
    const lockUntilHeader = h('th', null, t('opsDiagnostic.colLockUntil'))
    const lockedByHeader = h('th', null, t('opsDiagnostic.colLockedBy'))
    const headerCells = [lockNameHeader, lockUntilHeader, lockedByHeader]
    const headerRow = h('tr', null, headerCells)
    const tableHead = h('thead', null, headerRow)
    const tableRows = (locks as Array<Record<string, unknown>>).map((row, index) => {
      const rowKey = index
      const lockName = String(row.name ?? '')
      const lockUntil = String(row.lockUntil ?? '')
      const lockedBy = String(row.lockedBy ?? '')
      const lockNameCell = h('td', { class: 'mono' }, lockName)
      const lockUntilCell = h('td', null, lockUntil)
      const lockedByCell = h('td', { class: 'mono' }, lockedBy)
      const rowCells = [lockNameCell, lockUntilCell, lockedByCell]
      return h('tr', { key: rowKey }, rowCells)
    })
    const tableBody = h('tbody', null, tableRows)
    const tableSections = [tableHead, tableBody]
    const table = h('table', { class: 'diag-mini-table' }, tableSections)
    const content = h('div', { class: 'diag-shedlock' }, [table])
    return content
  }

  const cardKafkaLag = createCard({
    key: 'kafkaLag',
    icon: Gauge,
    title: t('opsDiagnostic.sectionKafkaLag'),
    desc: t('opsDiagnostic.descKafkaLag'),
    fetch: getKafkaLag,
    render: renderKafkaLag,
  })
  const cardOutboxStats = createCard({
    key: 'outboxStats',
    icon: BarChart3,
    title: t('opsDiagnostic.sectionOutboxStats'),
    desc: t('opsDiagnostic.descOutboxStats'),
    fetch: getOutboxStats,
    render: renderJsonWithSummary(summarizeOutbox),
  })
  const cardCluster = createCard({
    key: 'cluster',
    icon: Monitor,
    title: t('opsDiagnostic.sectionClusterOverview'),
    desc: t('opsDiagnostic.descCluster'),
    fetch: getClusterDiagnostic,
    render: renderJsonWithSummary(summarizeCluster),
  })
  const cardShedLock = createCard({
    key: 'shedLock',
    icon: Lock,
    title: t('opsDiagnostic.sectionShedLock'),
    desc: t('opsDiagnostic.descShedLock'),
    fetch: getShedLockStatus,
    render: renderShedLock,
  })
  const cardWorker = createCard({
    key: 'worker',
    icon: Cpu,
    title: t('opsDiagnostic.sectionWorkerConsistency'),
    desc: t('opsDiagnostic.descWorker'),
    fetch: getWorkerConsistency,
    render: renderJsonWithSummary(summarizeWorker),
  })
  const cardOutboxHealth = createCard({
    key: 'outboxHealth',
    icon: Activity,
    title: t('opsDiagnostic.sectionOutboxHealth'),
    desc: t('opsDiagnostic.descOutboxHealth'),
    fetch: getOutboxHealth,
    render: renderJsonWithSummary(summarizeOutboxHealth),
  })
  const cardTerminalChildren = createCard({
    key: 'terminalChildren',
    icon: Warning,
    title: t('opsDiagnostic.sectionTerminalChildren'),
    desc: t('opsDiagnostic.descTerminalChildren'),
    fetch: getTerminalChildrenHealth,
    render: renderJsonWithSummary(summarizeTerminalChildrenHealth),
  })
  const cardStalePipelines = createCard({
    key: 'stalePipelines',
    icon: Hourglass,
    title: t('opsDiagnostic.sectionStalePipelines'),
    desc: t('opsDiagnostic.descStalePipelines'),
    fetch: (tenantId) => getStalePipelinesHealth(tenantId),
    render: (data) => h(StalePipelineDiagnosticBody, { data: data as StalePipelinesResponse }),
  })
  const cardStorageRetention = createCard({
    key: 'storageRetention',
    icon: Database,
    title: t('opsDiagnostic.sectionStorageRetention'),
    desc: t('opsDiagnostic.descStorageRetention'),
    fetch: getStorageRetentionHealth,
    render: (data) => h(StorageRetentionHealthBody, { data: data as StorageRetentionResponse }),
  })

  // 卡片顺序按 oncall 排障扫读心智:
  // 集群概览(top-down)→ Worker 一致性 → Kafka Lag(消息层)→ Outbox 统计 → Outbox 健康
  // → 终态子节点 → 滞留 Pipeline → 热表保留与分区健康 → ShedLock(底层锁,低频)。
  const diagCards = computed<DiagCard[]>(() => [
    cardCluster,
    cardWorker,
    cardKafkaLag,
    cardOutboxStats,
    cardOutboxHealth,
    cardTerminalChildren,
    cardStalePipelines,
    cardStorageRetention,
    cardShedLock,
  ])

  type DiagStatusFilter = 'ISSUES' | 'ALL' | 'OK' | 'FAILED' | 'IDLE'
  const diagViewMode = ref<'split' | 'cards'>('split')
  const detailDialogVisible = ref(false)
  const remediationDialogVisible = ref(false)
  const forensicDialogVisible = ref(false)
  const diagStatusFilter = ref<DiagStatusFilter>('ALL')

  function diagStatusMeta(card: DiagCard): {
    type: 'info' | 'danger' | 'warning' | 'success'
    label: string
  } {
    if (card.loading) return { type: 'info', label: t('opsDiagnostic.statusRunning') }
    if (card.error) return { type: 'danger', label: t('opsDiagnostic.statusFailed') }
    if (card.hasIssue) return { type: 'warning', label: t('opsDiagnostic.statusIssues') }
    if (card.hasData) return { type: 'success', label: t('opsDiagnostic.statusOk') }
    return { type: 'info', label: t('opsDiagnostic.statusIdle') }
  }

  function openCardModal(key: string) {
    selectedDiagKey.value = key
    detailDialogVisible.value = true
  }
  const userPickedDiagFilter = ref(false)
  const diagIssueCount = computed(
    () => diagCards.value.filter((c) => !c.loading && c.hasIssue).length,
  )
  const diagStatusItems = computed<StatusSegmentItem[]>(() => {
    const issueCount = diagIssueCount.value
    const okCount = diagCards.value.filter(
      (c) => !c.loading && !c.error && c.hasData && !c.hasIssue,
    ).length
    const failedCount = diagCards.value.filter((c) => !c.loading && Boolean(c.error)).length
    const idleCount = diagCards.value.filter((c) => !c.loading && !c.error && !c.hasData).length
    const items: StatusSegmentItem[] = [
      { value: 'ALL', label: t('common.all'), count: diagCards.value.length, tone: 'neutral' },
      {
        value: 'ISSUES',
        label: t('opsDiagnostic.statusIssues'),
        count: issueCount,
        tone: issueCount > 0 ? 'warning' : 'success',
      },
      { value: 'OK', label: t('opsDiagnostic.statusOk'), count: okCount, tone: 'success' },
    ]
    if (failedCount > 0) {
      items.push({
        value: 'FAILED',
        label: t('opsDiagnostic.statusFailed'),
        count: failedCount,
        tone: 'danger',
      })
    }
    if (idleCount > 0) {
      items.push({
        value: 'IDLE',
        label: t('opsDiagnostic.statusIdle'),
        count: idleCount,
        tone: 'muted',
      })
    }
    return items
  })
  function cardMatchesFilter(card: DiagCard, filter: DiagStatusFilter): boolean {
    if (filter === 'ISSUES') return !card.loading && card.hasIssue
    if (filter === 'OK') return !card.loading && !card.error && card.hasData && !card.hasIssue
    if (filter === 'FAILED') return !card.loading && Boolean(card.error)
    if (filter === 'IDLE') return !card.loading && !card.error && !card.hasData
    return true
  }

  function cardHighlightClass(card: DiagCard): string {
    const filter = diagStatusFilter.value
    if (filter === 'ALL') return ''
    if (!cardMatchesFilter(card, filter)) return 'is-dimmed'
    if (filter === 'ISSUES') return 'is-spotlight is-spotlight--warning'
    if (filter === 'FAILED') return 'is-spotlight is-spotlight--danger'
    if (filter === 'IDLE') return 'is-spotlight is-spotlight--idle'
    return 'is-spotlight is-spotlight--ok'
  }

  function onDiagStatusFilterChange(next: string) {
    userPickedDiagFilter.value = true
    const nextFilter = next as DiagStatusFilter
    diagStatusFilter.value =
      nextFilter !== 'ALL' && nextFilter === diagStatusFilter.value ? 'ALL' : nextFilter
    if (diagStatusFilter.value !== 'ALL') {
      const firstMatch = diagCards.value.find((c) => cardMatchesFilter(c, diagStatusFilter.value))
      if (firstMatch) selectedDiagKey.value = firstMatch.key
    }
  }

  const selectedDiagKey = ref<string>('')
  function selectDiagCard(key: string) {
    selectedDiagKey.value = key
  }

  const selectedDiagCard = computed<DiagCard | null>(() => {
    const list = diagCards.value
    if (!list.length) return null
    return list.find((c) => c.key === selectedDiagKey.value) ?? list[0]
  })

  watch(
    diagCards,
    (list) => {
      if (!list.length) return
      if (!list.some((c) => c.key === selectedDiagKey.value)) {
        const firstIssue = list.find((c) => c.hasIssue)
        selectedDiagKey.value = (firstIssue ?? list[0]).key
      }
    },
    { immediate: true },
  )

  // 首次/切租户加载完后：保持「全部」一屏展示，自动在左侧高亮并聚焦第一条异常项到右侧详情
  watch(diagIssueCount, (count) => {
    if (!userPickedDiagFilter.value && count > 0) {
      const firstIssue = diagCards.value.find((c) => !c.loading && c.hasIssue)
      if (firstIssue) selectedDiagKey.value = firstIssue.key
    }
  })

  let tenantRevision = 0
  watch(
    () => tenant.tenantId,
    (tenantId) => {
      tenantRevision += 1
      diagCards.value.forEach((card) => {
        card.cancel()
        if (tenantId) void card.run()
      })
    },
    { flush: 'sync' },
  )

  const anyLoading = computed(() => diagCards.value.some((c) => c.loading))

  async function runAll() {
    // 并发跑全部诊断卡片,容忍单个失败
    await Promise.all(diagCards.value.map((c) => c.run().catch(() => undefined)))
    const failed = diagCards.value.filter((c) => c.error).length
    if (failed === 0) ElMessage.success(t('opsDiagnostic.refreshDone'))
    else if (failed === diagCards.value.length) ElMessage.error(t('opsDiagnostic.refreshAllFailed'))
    else ElMessage.warning(t('opsDiagnostic.refreshPartial', { n: failed }))
  }

  // ──────────────────────────────────────────────
  // 补救卡片:cleanup + republish
  // ──────────────────────────────────────────────
  const cleaning = ref(false)
  const republishing = ref(false)

  /**
   * 前置条件:Outbox 补救按钮在不满足条件时禁用,tooltip 给出原因。
   *  - 清理:需 ADMIN + 统计中存在已发布或已放弃事件，保留期由服务端判断
   *  - 重发布:需 ADMIN + 统计中存在失败或已放弃事件
   */
  const isAdmin = computed(() => auth.role === 'ADMIN')

  const cleanupDisableReason = computed<string>(() => {
    if (writesFrozen.value) return maintenanceWriteReason.value ?? ''
    if (!isAdmin.value) return t('opsDiagnostic.needAdmin')
    const stats = cardOutboxStats.data as Record<string, unknown> | null
    if (!stats) return t('opsDiagnostic.needOutboxStats')
    const breakdown = Array.isArray(stats.statusBreakdown) ? stats.statusBreakdown : []
    const total = breakdown.reduce((sum: number, row: Record<string, unknown>) => {
      const eligible = row.publishStatus === 'PUBLISHED' || row.publishStatus === 'GIVE_UP'
      return sum + (eligible ? Number(row.count ?? 0) : 0)
    }, 0)
    if (total === 0) return t('opsDiagnostic.cleanupNoTargets')
    return ''
  })

  const republishDisableReason = computed<string>(() => {
    if (writesFrozen.value) return maintenanceWriteReason.value ?? ''
    if (!isAdmin.value) return t('opsDiagnostic.needAdmin')
    const stats = cardOutboxStats.data as Record<string, unknown> | null
    if (!stats) return t('opsDiagnostic.needOutboxStats')
    const breakdown = Array.isArray(stats.statusBreakdown) ? stats.statusBreakdown : []
    const republishableEventCount = breakdown.reduce(
      (sum: number, row: Record<string, unknown>) => {
        const eligible = row.publishStatus === 'FAILED' || row.publishStatus === 'GIVE_UP'
        return sum + (eligible ? Number(row.count ?? 0) : 0)
      },
      0,
    )
    if (republishableEventCount === 0) return t('opsDiagnostic.republishNoTargets')
    return ''
  })

  async function doCleanup() {
    if (!ensureWriteAvailable()) return
    const tenantId = tenant.tenantId
    const revision = tenantRevision
    try {
      await confirmDanger({
        verb: t('opsDiagnostic.cleanupConfirmTitle'),
        target: '',
        consequence: t('opsDiagnostic.cleanupConfirmText'),
      })
      if (!tenantId || revision !== tenantRevision || !isAdmin.value || !ensureWriteAvailable())
        return
      cleaning.value = true
      await cleanupOutbox(tenantId)
      ElMessage.success(t('opsDiagnostic.cleanupDoneToast'))
      // 顺手刷新一下 outbox 卡片
      void cardOutboxStats.run()
    } catch {
      /* cancel */
    } finally {
      cleaning.value = false
    }
  }

  async function doRepublish() {
    if (!ensureWriteAvailable()) return
    const tenantId = tenant.tenantId
    const revision = tenantRevision
    try {
      const { value: idsText } = await ElMessageBox.prompt(
        t('opsDiagnostic.republishPromptText'),
        t('opsDiagnostic.republishPromptTitle'),
        {
          inputPattern: /^\s*\d+(\s*,\s*\d+)*\s*$/,
          inputErrorMessage: t('opsDiagnostic.republishPromptError'),
          type: 'warning',
        },
      )
      if (!tenantId || revision !== tenantRevision || !isAdmin.value || !ensureWriteAvailable())
        return
      const parts = idsText.split(',').map((value: string) => value.trim())
      const ids = parts.map(positiveLongId)
      if (ids.some((id: string | null) => id === null)) {
        ElMessage.warning(t('opsDiagnostic.noValidIds'))
        return
      }
      republishing.value = true
      const result = await republishOutbox(tenantId, ids as string[])
      if (revision !== tenantRevision) return
      if (result.resetCount < result.requestedCount) {
        ElMessage.warning(
          t('opsDiagnostic.republishPartialToast', {
            requested: result.requestedCount,
            reset: result.resetCount,
          }),
        )
      } else {
        ElMessage.success(t('opsDiagnostic.republishDoneToast', { n: result.resetCount }))
      }
      void cardOutboxStats.run()
    } catch {
      /* cancel */
    } finally {
      republishing.value = false
    }
  }

  const injectedRoute = inject(routeLocationKey, null)

  function scrollToForensicIfRequested() {
    if (injectedRoute?.query.section === 'forensic' && canExportForensics.value) {
      forensicDialogVisible.value = true
    }
  }

  if (injectedRoute) {
    watch(() => injectedRoute.query.section, scrollToForensicIfRequested)
  }

  // 进页面并发预热所有卡，避免用户手动逐个点"加载"
  onMounted(() => {
    void Promise.all(diagCards.value.map((c) => c.run().catch(() => undefined)))
    scrollToForensicIfRequested()
  })
</script>

<style scoped src="./OpsDiagnostic.css"></style>
