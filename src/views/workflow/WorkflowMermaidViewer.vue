<template>
  <PageContainer :style="workflowRunVisualCssVars">
    <!-- 顶部统一监控英雄头：运行态补齐返回运行详情/AI 排障/刷新，定义态单行紧凑呈现 -->
    <section
      class="monitor-hero"
      :class="[`is-${viewerHeroTone}`, { 'monitor-hero--compact-viewer': !runId }]"
      aria-live="polite"
    >
      <div class="monitor-hero__top">
        <div class="monitor-hero__identity">
          <span class="monitor-hero__beacon" aria-hidden="true">
            <span class="monitor-hero__lamp" />
          </span>
          <div class="monitor-hero__copy">
            <div class="monitor-hero__title-row">
              <h1 class="monitor-hero__title">{{ title }}</h1>
              <span class="monitor-hero__id-chip">#{{ runId ? runId : id }}</span>
              <span v-if="!runId && detail?.workflowCode" class="viewer-hero__meta mono">
                {{ detail.workflowCode
                }}<template v-if="detail?.nodes?.length">
                  · {{ detail.nodes.length }} / {{ detail.edges?.length ?? 0 }}</template
                >
              </span>
              <StatusTag v-if="runId && runStatus" :value="runStatus" category="workflow" />
            </div>
            <p v-if="runId && description" class="monitor-hero__subtitle">{{ description }}</p>
          </div>
        </div>

        <div class="monitor-hero__actions">
          <template v-if="runId">
            <el-button size="small" @click="goToRun">
              {{ t('workflowMermaidViewer.backToRun', { id: runId }) }}
            </el-button>
            <AiTroubleshootButton
              v-if="shouldShowAiTroubleshootForStatus(runStatus)"
              size="small"
              object-type="WORKFLOW_RUN"
              :object-id="runId"
              page-type="workflow-run"
              :label="t('aiDiag.evWorkflowRun', { id: runId })"
              :prompt="t('aiChat.starterWfWhyPromptWithId', { id: runId })"
            />
          </template>
          <template v-else>
            <el-tooltip :content="t('common.refresh')" placement="bottom" :trigger-keys="[]">
              <el-button
                size="small"
                class="viewer-hero__icon-btn"
                :icon="Refresh"
                :loading="loading || refresh.loading.value"
                :aria-label="t('common.refresh')"
                @click="refresh.run(reload)"
              />
            </el-tooltip>
            <el-button size="small" :icon="DocumentCopy" :disabled="!mermaidText" @click="copyText">
              {{ t('workflowMermaidViewer.btnCopyMermaid') }}
            </el-button>
            <WorkflowSettingsMenu
              v-if="detail?.singleJobDefinitionId != null"
              :workflow-id="id"
              :workflow-code="detail.workflowCode"
              @saved="reload"
            />
          </template>
        </div>
      </div>

      <div v-if="runId" class="monitor-meta-strip">
        <div v-if="detail?.workflowCode" class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailDefId') }}</span>
          <span class="monitor-meta-item__value monitor-meta-item__value--mono">
            {{ detail.workflowCode }} (#{{ id }})
          </span>
        </div>
        <div class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('monitor.runDetailRunId') }}</span>
          <button type="button" class="monitor-meta-item__btn" @click="goToRun">
            #{{ runId }}
          </button>
        </div>
        <div v-if="detail?.nodes?.length" class="monitor-meta-item">
          <span class="monitor-meta-item__label">{{ t('workflowMermaidViewer.dagHeader') }}</span>
          <span class="monitor-meta-item__value monitor-meta-item__value--mono">
            {{ detail.nodes.length }} / {{ detail.edges?.length ?? 0 }}
          </span>
        </div>
      </div>
    </section>

    <WorkflowExecutionPanel v-if="runId" :run-id="runId" @snapshot="onRunSnapshot" />
    <!-- DAG 主体:Vue Flow 定义态直接展示画布，去掉多余的“DAG 视图”标题栏，为源码展开留足一屏空间 -->
    <SectionCard
      v-if="!runId"
      ref="dagCardRef"
      class="dag-card"
      :class="{ 'dag-card--headless': useFlowDag }"
    >
      <template #header>
        <div class="dag-header">
          <div class="dag-header__left">
            <span class="dag-header__title">{{ t('workflowMermaidViewer.dagHeader') }}</span>
            <!-- 节点状态计数 chip(有 runId 时显示) -->
            <span v-if="runId && totalNodes > 0" class="dag-header__counts">
              <span
                v-if="statusCounts.success > 0"
                class="status-pill status-pill--success"
                :title="t('workflowMermaidViewer.statusSuccess')"
              >
                ✓ {{ statusCounts.success }}
              </span>
              <span
                v-if="statusCounts.running > 0"
                class="status-pill status-pill--running"
                :title="t('workflowMermaidViewer.statusRunning')"
              >
                ▶ {{ statusCounts.running }}
              </span>
              <span
                v-if="statusCounts.failed > 0"
                class="status-pill status-pill--failed"
                :title="t('workflowMermaidViewer.statusFailed')"
              >
                ✗ {{ statusCounts.failed }}
              </span>
              <span
                v-if="statusCounts.waiting > 0"
                class="status-pill status-pill--waiting"
                :title="t('workflowMermaidViewer.statusWaiting')"
              >
                ⧗ {{ statusCounts.waiting }}
              </span>
              <span
                v-if="statusCounts.cancelled > 0"
                class="status-pill status-pill--cancelled"
                :title="t('workflowMermaidViewer.statusCancelled')"
              >
                ⊘ {{ statusCounts.cancelled }}
              </span>
              <span
                class="status-pill status-pill--pending"
                :title="t('workflowMermaidViewer.statusPending')"
              >
                · {{ statusCounts.pending }}
              </span>
            </span>
            <el-tag
              v-if="runId && runStatus"
              size="small"
              :type="runStatusTagType"
              effect="plain"
              class="dag-header__status"
            >
              {{ runStatus }}
            </el-tag>
          </div>
          <!-- 工具栏:Vue Flow 定义态内置缩放/适配/横竖停靠坞，顶栏保留刷新与全屏 -->
          <div class="dag-header__tools">
            <template v-if="!useFlowDag">
              <el-tooltip
                :content="t('workflowMermaidViewer.tipZoomIn')"
                placement="top"
                :trigger-keys="[]"
              >
                <el-button
                  :icon="ZoomIn"
                  circle
                  size="small"
                  :aria-label="t('workflowMermaidViewer.tipZoomIn')"
                  @click="zoomIn"
                />
              </el-tooltip>
              <el-tooltip
                :content="t('workflowMermaidViewer.tipZoomOut')"
                placement="top"
                :trigger-keys="[]"
              >
                <el-button
                  :icon="ZoomOut"
                  circle
                  size="small"
                  :aria-label="t('workflowMermaidViewer.tipZoomOut')"
                  @click="zoomOut"
                />
              </el-tooltip>
              <el-tooltip
                :content="t('workflowMermaidViewer.tipFit')"
                placement="top"
                :trigger-keys="[]"
              >
                <el-button
                  :icon="FullScreen"
                  circle
                  size="small"
                  :aria-label="t('workflowMermaidViewer.tipFit')"
                  @click="fitGraph"
                />
              </el-tooltip>
              <el-tooltip
                :content="t('workflowMermaidViewer.tipReset')"
                placement="top"
                :trigger-keys="[]"
              >
                <el-button
                  :icon="RefreshLeft"
                  circle
                  size="small"
                  :aria-label="t('workflowMermaidViewer.tipReset')"
                  @click="resetGraph"
                />
              </el-tooltip>
              <el-divider direction="vertical" />
            </template>
            <el-tooltip
              v-if="runId"
              :content="
                paused
                  ? t('workflowMermaidViewer.tipResumePoll')
                  : t('workflowMermaidViewer.tipPausePoll', { n: pollCountdownSec })
              "
              placement="top"
              :trigger-keys="[]"
            >
              <el-button
                :icon="paused ? VideoPlay : VideoPause"
                circle
                size="small"
                :type="paused ? 'default' : 'primary'"
                :aria-label="
                  paused
                    ? t('workflowMermaidViewer.tipResumePoll')
                    : t('workflowMermaidViewer.tipPausePoll', { n: pollCountdownSec })
                "
                @click="togglePause"
              />
            </el-tooltip>
            <el-tooltip :content="t('common.refresh')" placement="top" :trigger-keys="[]">
              <el-button
                :icon="Refresh"
                circle
                size="small"
                :loading="loading || refresh.loading.value"
                :aria-label="t('common.refresh')"
                @click="refresh.run(reload)"
              />
            </el-tooltip>
            <el-tooltip
              v-if="!useFlowDag"
              :content="t('workflowMermaidViewer.tipDownload')"
              placement="top"
              :trigger-keys="[]"
            >
              <el-button
                :icon="Download"
                circle
                size="small"
                :disabled="!mermaidText"
                :aria-label="t('workflowMermaidViewer.tipDownload')"
                @click="downloadSvg"
              />
            </el-tooltip>
            <el-tooltip
              :content="
                isFullscreen
                  ? t('workflowMermaidViewer.tipExitFullscreen')
                  : t('workflowMermaidViewer.tipFullscreen')
              "
              placement="top"
              :trigger-keys="[]"
            >
              <el-button
                :icon="isFullscreen ? Aim : Rank"
                circle
                size="small"
                :aria-label="
                  isFullscreen
                    ? t('workflowMermaidViewer.tipExitFullscreen')
                    : t('workflowMermaidViewer.tipFullscreen')
                "
                @click="toggleFullscreen"
              />
            </el-tooltip>
          </div>
        </div>
        <!-- 紧凑 chip Legend:仅旧 Mermaid 模式显示，Vue Flow 定义态自带设计器同款可折叠图例 -->
        <div v-if="!useFlowDag" class="dag-legend">
          <span class="legend-chip legend-chip--running">{{
            t('workflowProgress.states.RUNNING')
          }}</span>
          <span class="legend-chip legend-chip--success">{{
            t('workflowProgress.states.SUCCESS')
          }}</span>
          <span class="legend-chip legend-chip--failed">{{
            t('workflowProgress.states.FAILED')
          }}</span>
          <span class="legend-chip legend-chip--waiting"
            >{{ t('workflowProgress.states.WAITING') }} /
            {{ t('workflowProgress.states.READY') }}</span
          >
          <span class="legend-chip legend-chip--cancelled"
            >{{ t('workflowProgress.states.CANCELLED') }} /
            {{ t('workflowProgress.states.SKIPPED') }}</span
          >
          <span class="legend-chip legend-chip--pending">
            {{ t('workflowMermaidViewer.legendPending') }}
          </span>
          <el-link
            v-if="runId"
            type="primary"
            underline="never"
            class="legend-back-link"
            @click="goToRun"
          >
            {{ t('workflowMermaidViewer.backToRun', { id: runId }) }}
          </el-link>
        </div>
      </template>

      <!-- 分屏:DAG 画布 + 右侧 inspector(节点选中时伸出) -->
      <div
        class="dag-split"
        :class="{
          'dag-split--with-inspector': inspectorOpen,
          'dag-split--fullscreen': isFullscreen,
        }"
      >
        <div class="dag-split__graph">
          <DataState
            :loading="loading"
            :error="errorMessage"
            :has-data="useFlowDag || Boolean(mermaidText)"
            :empty-text="t('workflowMermaidViewer.noRenderData')"
          >
            <div v-if="useFlowDag" class="workflow-mermaid-graph workflow-mermaid-graph--flow">
              <WorkflowExecutionFlowDag
                mode="definition"
                :nodes="definitionFlowGraph.nodes"
                :edges="definitionFlowGraph.edges"
                :selected-node="selectedNodeMeta?.nodeCode ?? null"
                :min-height="260"
                :max-height="300"
                @select-node="onSelectDefinitionNode"
              />
            </div>
            <div v-else ref="graphRef" class="workflow-mermaid-graph console-mermaid-graph" />
          </DataState>
        </div>
        <aside v-if="inspectorOpen" class="dag-split__inspector">
          <div class="inspector-header">
            <span class="inspector-title">
              {{
                selectedNodeMeta
                  ? `${selectedNodeMeta.nodeCode}${selectedNodeMeta.nodeName ? ' · ' + selectedNodeMeta.nodeName : ''}`
                  : t('workflowMermaidViewer.nodeDetailTitle')
              }}
            </span>
            <el-button
              text
              :icon="Close"
              size="small"
              :aria-label="t('common.close')"
              @click="closeInspector"
            />
          </div>
          <div class="inspector-body">
            <el-descriptions v-if="selectedNodeMeta" :column="1" border size="small">
              <el-descriptions-item :label="t('workflowMermaidViewer.fldNodeCode')">
                <code>{{ selectedNodeMeta.nodeCode }}</code>
              </el-descriptions-item>
              <el-descriptions-item :label="t('workflowMermaidViewer.fldNodeName')">
                {{ selectedNodeMeta.nodeName || '—' }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('workflowMermaidViewer.fldNodeType')">
                <el-tag size="small" effect="plain">{{ selectedNodeMeta.nodeType || '?' }}</el-tag>
              </el-descriptions-item>
              <el-descriptions-item
                v-if="selectedNodeMeta.relatedJobCode"
                :label="t('workflowMermaidViewer.fldRelatedJob')"
              >
                <el-link
                  type="primary"
                  underline="never"
                  @click="goToJobDef(selectedNodeMeta.relatedJobCode)"
                >
                  {{ selectedNodeMeta.relatedJobCode }}
                </el-link>
              </el-descriptions-item>
              <el-descriptions-item
                v-if="selectedNodeMeta.workerGroup"
                :label="t('workflowMermaidViewer.fldWorkerGroup')"
              >
                {{ selectedNodeMeta.workerGroup }}
              </el-descriptions-item>
              <el-descriptions-item
                v-if="selectedNodeMeta.retryPolicy"
                :label="t('workflowMermaidViewer.fldRetryPolicy')"
              >
                {{ selectedNodeMeta.retryPolicy }}
                <span v-if="selectedNodeMeta.retryMaxCount != null" class="cell-mute">
                  × {{ selectedNodeMeta.retryMaxCount }}
                </span>
              </el-descriptions-item>
              <el-descriptions-item
                v-if="selectedNodeMeta.timeoutSeconds != null"
                :label="t('workflowMermaidViewer.fldTimeout')"
              >
                {{ selectedNodeMeta.timeoutSeconds }} s
              </el-descriptions-item>
              <!-- ADR-018 跨日依赖摘要(节点存在跨日依赖才展示) -->
              <el-descriptions-item
                v-if="crossDayInfo.count > 0"
                :label="t('workflowMermaidViewer.fldCrossDayDeps')"
              >
                <div class="cross-day-info">
                  <el-tag size="small" type="warning" effect="plain">
                    {{ crossDayInfo.count }} {{ t('workflowMermaidViewer.crossDayCountSuffix') }}
                  </el-tag>
                  <span v-if="crossDayInfo.timeoutSeconds != null" class="cell-mute">
                    · {{ t('workflowMermaidViewer.crossDayTimeoutLabel') }}:
                    {{ crossDayInfo.timeoutSeconds }} s
                  </span>
                </div>
                <ul class="cross-day-list">
                  <li v-for="(line, idx) in crossDayInfo.lines" :key="idx">{{ line }}</li>
                </ul>
              </el-descriptions-item>
              <el-descriptions-item
                v-if="selectedNodeDescription"
                :label="t('workflowMermaidViewer.fldDescription')"
              >
                {{ selectedNodeDescription }}
              </el-descriptions-item>
              <el-descriptions-item
                v-if="selectedNodeMeta.nodeParams"
                :label="t('workflowMermaidViewer.fldParams')"
              >
                <JsonPreview :data="selectedNodeMeta.nodeParams" />
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </aside>
      </div>
    </SectionCard>

    <!-- mermaid 源默认折叠,大多数用户不关心;需要时点开复制即可 -->
    <SectionCard v-if="!runId && mermaidText">
      <template #header>
        <span>{{ t('workflowMermaidViewer.mermaidSrcHeader') }}</span>
        <div class="mermaid-toggle">
          <el-button
            text
            size="small"
            :icon="DocumentCopy"
            :aria-label="t('workflowMermaidViewer.btnCopyMermaid')"
            @click="copyText"
            >{{ t('common.copy') }}</el-button
          >
          <el-button
            text
            size="small"
            :icon="showSource ? ChevronUp : ChevronDown"
            @click="showSource = !showSource"
            >{{
              showSource
                ? t('workflowMermaidViewer.btnCollapse')
                : t('workflowMermaidViewer.btnExpand')
            }}</el-button
          >
        </div>
      </template>
      <pre v-if="showSource" class="workflow-mermaid-source">{{ mermaidText }}</pre>
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import type { DeepReadonly } from 'vue'
  import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
  import WorkflowExecutionPanel from '@/components/workflow/WorkflowExecutionPanel.vue'
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { downloadText } from '@/utils/download'
  import { copyText as copyToClipboard } from '@/utils/clipboard'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import {
    Crosshair as Aim,
    ChevronDown,
    ChevronUp,
    X as Close,
    Copy as DocumentCopy,
    Download,
    Maximize as FullScreen,
    ArrowUpDown as Rank,
    RefreshCw as Refresh,
    RotateCcw as RefreshLeft,
    Pause as VideoPause,
    Play as VideoPlay,
    ZoomIn,
    ZoomOut,
  } from '@lucide/vue'
  import svgPanZoom from 'svg-pan-zoom'
  import { useRefreshAction } from '@/composables/useRefreshAction'

  const refresh = useRefreshAction()
  import PageContainer from '@/components/common/PageContainer.vue'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import { shouldShowAiTroubleshootForStatus } from '@/utils/aiTroubleshootEligibility'
  import StatusTag from '@/components/common/StatusTag.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import DataState from '@/components/common/DataState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { clearTrustedSvg, setTrustedMermaidSvg } from '@/utils/trustedMermaidSvg'
  import { expandSvgViewBoxToContent } from './expandSvgViewBox'
  import { applyMermaidEdgeTypeClasses } from '@/utils/mermaidEdgeTypeClasses'
  import { workflowApi } from '@/api/workflow'
  import { injectCrossDayEdges, describeCrossDayDeps } from '@/utils/crossDayMermaid'
  import { queryWorkflowNodeRuns } from '@/api/workflowQueries'
  import { instanceApi } from '@/api/instance'
  import { useTenantStore } from '@/stores/tenant'
  import WorkflowSettingsMenu from '@/components/workflow/WorkflowSettingsMenu.vue'
  import WorkflowExecutionFlowDag from '@/components/workflow/WorkflowExecutionFlowDag.vue'
  import { workflowDefinitionToFlowGraph } from '@/components/workflow/executionFlowLayout'
  import { loadMermaid } from '@/utils/mermaid'
  import { useAppStore } from '@/stores/app'
  import { sanitizeMermaidId } from '@/utils/mermaidId'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import {
    workflowRunMermaidClassDefs,
    workflowRunStatusClass,
    workflowRunVisualCssVars,
  } from '@/constants/workflowStatusTheme'
  import type {
    ConsoleWorkflowNodeRunResponse,
    WorkflowDefinitionDetailResponse,
  } from '@/types/console-api'

  const pollIntervalMs = 8000
  const terminalStatuses = new Set(['SUCCESS', 'COMPLETED', 'FAILED', 'CANCELLED', 'TERMINATED'])

  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()

  const id = computed(() => Number(route.params.id))
  /** 可选 ?runId=NNN —— 存在则叠加该 run 的节点状态着色 */
  const runId = computed(() => {
    const raw = route.query.runId
    const n = Number(Array.isArray(raw) ? raw[0] : raw)
    return Number.isFinite(n) && n > 0 ? n : null
  })

  const detail = ref<WorkflowDefinitionDetailResponse | null>(null)
  const definitionFlowGraph = computed(() => workflowDefinitionToFlowGraph(detail.value))
  const useFlowDag = computed(() => !runId.value && definitionFlowGraph.value.nodes.length > 0)

  function onSelectDefinitionNode(code: string | null) {
    if (!code) {
      selectedNodeMeta.value = null
      inspectorOpen.value = false
      return
    }
    const meta = detail.value?.nodes?.find((n) => n.nodeCode === code) ?? null
    selectedNodeMeta.value = meta
    inspectorOpen.value = Boolean(meta)
  }
  /** 后端原始 mermaid 文本(无状态) */
  const mermaidText = ref('')
  /** 含状态叠加的最终 mermaid 文本(渲染用) */
  const rendererText = ref('')
  const graphRef = ref<HTMLDivElement | null>(null)
  const loading = ref(false)
  const errorMessage = ref('')
  const runStatus = ref<string | null>(null)
  /** sanitized mermaid id → 原始 nodeCode 反查表,用于节点点击导航 */
  const nodeCodeBySanitizedId = ref<Map<string, string>>(new Map())
  let pollTimer: ReturnType<typeof setInterval> | null = null
  const pollingActive = ref(false)
  /** mermaid 源码默认折叠,大多数用户不关心 */
  const showSource = ref(false)
  /** 内嵌 inspector 是否展开;关闭后 DAG 占满宽度 */
  const inspectorOpen = ref(false)
  type NodeMeta = NonNullable<WorkflowDefinitionDetailResponse['nodes']>[number]
  const selectedNodeMeta = ref<NodeMeta | null>(null)
  /** svg-pan-zoom 实例,reload/卸载时销毁 */
  let panZoomInstance: ReturnType<typeof svgPanZoom> | null = null
  /** 节点状态计数(给 DAG header 的状态 pill) */
  const nodeRunsCache = ref<ConsoleWorkflowNodeRunResponse[]>([])
  const totalNodes = computed(() => detail.value?.nodes?.length ?? 0)
  const statusCounts = computed(() => {
    const counts = { success: 0, running: 0, failed: 0, waiting: 0, cancelled: 0, pending: 0 }
    // 单次遍历取每个 nodeCode 的最新 run（id 最大），避免在循环内反复 find/filter。
    const latestByCode = new Map<string, ConsoleWorkflowNodeRunResponse>()
    for (const run of nodeRunsCache.value) {
      const code = run.nodeCode
      if (!code) continue
      const current = latestByCode.get(code)
      if (!current || (run.id ?? 0) >= (current.id ?? 0)) latestByCode.set(code, run)
    }
    for (const run of latestByCode.values()) {
      const status = run.nodeStatus ?? ''
      const klass = workflowRunStatusClass(status)
      if (klass === 'success') counts.success++
      else if (klass === 'running') counts.running++
      else if (klass === 'failed') counts.failed++
      else if (klass === 'waiting') counts.waiting++
      else if (klass === 'cancelled') counts.cancelled++
    }
    counts.pending = Math.max(
      0,
      totalNodes.value -
        (counts.success + counts.running + counts.failed + counts.waiting + counts.cancelled),
    )
    return counts
  })
  /** 暂停轮询 + 倒计时 */
  const paused = ref(false)
  const pollCountdownSec = ref(0)
  let countdownTimer: ReturnType<typeof setInterval> | null = null
  /** 全屏切换 */
  const dagCardRef = ref<{ $el?: HTMLElement } | null>(null)
  const isFullscreen = ref(false)
  // description 字段在 OpenAPI schema 上是节点 extras 的可选字段;此处单独 computed 取值,
  // 模板不能写 `(x as T).description`(Vue 编译器不接受 TS 断言)。
  const selectedNodeDescription = computed<string | undefined>(
    () => (selectedNodeMeta.value as { description?: string } | null)?.description,
  )

  /** ADR-018 跨日依赖摘要,供 inspector 展示 */
  const crossDayInfo = computed(() => {
    if (!selectedNodeMeta.value) return { count: 0, timeoutSeconds: null, lines: [] as string[] }
    return describeCrossDayDeps(selectedNodeMeta.value)
  })

  function onRunSnapshot(snapshot: DeepReadonly<WorkflowExecutionProgress>) {
    if (snapshot.workflowRunId !== runId.value) return
    runStatus.value = snapshot.runStatus ?? null
  }

  const viewerHeroTone = computed<'neutral' | 'info' | 'success' | 'warning' | 'danger'>(() => {
    if (!runId.value) return 'info'
    const s = (runStatus.value ?? '').toUpperCase()
    if (['SUCCESS', 'COMPLETED', 'SUCCEEDED'].includes(s)) return 'success'
    if (['FAILED', 'ERROR', 'CANCELLED', 'CANCELED', 'TERMINATED'].includes(s)) return 'danger'
    if (['RUNNING', 'EXECUTING', 'CLAIMED', 'DISPATCHED'].includes(s)) return 'info'
    if (['WAITING', 'PENDING', 'QUEUED', 'PAUSED', 'COMPENSATING'].includes(s)) return 'warning'
    return 'neutral'
  })

  const runStatusTagType = computed<'primary' | 'success' | 'warning' | 'danger' | 'info'>(() => {
    const s = (runStatus.value || '').toUpperCase()
    if (s === 'RUNNING') return 'primary'
    if (s === 'SUCCESS' || s === 'COMPLETED') return 'success'
    if (s === 'PARTIAL_FAILED') return 'warning'
    if (s === 'FAILED' || s === 'TERMINATED') return 'danger'
    return 'info'
  })

  const title = computed(() => {
    if (!detail.value) return t('workflowMermaidViewer.defaultTitle')
    return `${detail.value.workflowName ?? detail.value.workflowCode} · v${detail.value.version ?? '?'}`
  })

  const description = computed(() => {
    if (!detail.value) return ''
    const parts: string[] = []
    if (detail.value.workflowCode) parts.push(`code=${detail.value.workflowCode}`)
    if (detail.value.workflowType) parts.push(`type=${detail.value.workflowType}`)
    if (detail.value.enabled === false) parts.push(t('workflowMermaidViewer.disabledTag'))
    return parts.join(' · ')
  })

  async function reload() {
    stopPoll()
    if (runId.value) return
    if (!Number.isFinite(id.value) || id.value <= 0) {
      errorMessage.value = t('workflowMermaidViewer.invalidRouteParam')
      return
    }
    stopPoll()
    loading.value = true
    errorMessage.value = ''
    try {
      const [d, mer, nodeRuns, run] = await Promise.all([
        workflowApi.detailById(id.value, tenant.tenantId),
        workflowApi.mermaid(id.value, tenant.tenantId),
        runId.value
          ? queryWorkflowNodeRuns(tenant.tenantId, runId.value).catch(
              () => [] as ConsoleWorkflowNodeRunResponse[],
            )
          : Promise.resolve<ConsoleWorkflowNodeRunResponse[]>([]),
        runId.value
          ? instanceApi.workflowRunDetail(runId.value, tenant.tenantId).catch(() => null)
          : Promise.resolve(null),
      ])
      detail.value = d
      mermaidText.value = mer.mermaid ?? ''
      runStatus.value = run?.runStatus ?? null
      nodeRunsCache.value = nodeRuns
      buildNodeCodeMap(d)
      // 先把跨日依赖的幽灵节点 + 虚线边注入 BE mermaid,再叠加状态高亮
      const enrichedMermaid = injectCrossDayEdges(mermaidText.value, d?.nodes ?? [])
      rendererText.value = applyStateOverlay(enrichedMermaid, nodeRuns)
      await renderMermaid(rendererText.value)
      attachNodeClicks()
      maybeStartPoll()
    } catch (err: unknown) {
      errorMessage.value = userErrorMessage(err)
      mermaidText.value = ''
      rendererText.value = ''
      runStatus.value = null
      clearGraph()
    } finally {
      loading.value = false
    }
  }

  /**
   * 软刷新:不动整图骨架(detail/mermaidText 不重拉),只重新拉 nodeRuns + run.runStatus,
   * 重新生成叠加并重渲染。轮询期间不显 loading,避免页面闪。终态后停轮询。
   */
  async function tickPoll() {
    if (!runId.value) return
    try {
      const [nodeRuns, run] = await Promise.all([
        queryWorkflowNodeRuns(tenant.tenantId, runId.value),
        instanceApi.workflowRunDetail(runId.value, tenant.tenantId).catch(() => null),
      ])
      runStatus.value = run?.runStatus ?? null
      nodeRunsCache.value = nodeRuns
      // 先把跨日依赖的幽灵节点 + 虚线边注入 BE mermaid,再叠加状态高亮(tickPoll 不重拉 detail,沿用 detail.value)
      const enrichedMermaid = injectCrossDayEdges(mermaidText.value, detail.value?.nodes ?? [])
      rendererText.value = applyStateOverlay(enrichedMermaid, nodeRuns)
      await renderMermaid(rendererText.value)
      attachNodeClicks()
      if (run?.runStatus) {
        const currentRunStatus = run.runStatus.toUpperCase()
        const runStatusIsTerminal = terminalStatuses.has(currentRunStatus)
        if (runStatusIsTerminal) {
          stopPoll()
        }
      }
    } catch {
      // 轮询失败不打扰用户,等下次 tick 或手动刷新
    }
  }

  function maybeStartPoll() {
    stopPoll()
    if (!runId.value) return
    if (paused.value) return
    const s = (runStatus.value || '').toUpperCase()
    if (terminalStatuses.has(s)) return
    // tab 不可见时不开轮询,避免锁屏/切走还在打后端;visibilitychange 监听恢复
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      pollingActive.value = false
      return
    }
    pollingActive.value = true
    startCountdown()
    pollTimer = setInterval(() => {
      void tickPoll().then(() => {
        // 每次 tick 完重置倒计时,让用户看到下次刷新还有几秒
        if (pollingActive.value) startCountdown()
      })
    }, pollIntervalMs)
  }

  function stopPoll() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    pollingActive.value = false
    stopCountdown()
  }

  /** tab 切走停轮询;切回来一是立即 tick 一次,二是重启 interval */
  function onVisibilityChange() {
    if (!runId.value) return
    if (document.visibilityState === 'hidden') {
      stopPoll()
    } else {
      // 切回来:先补一次最新状态,再重启 interval
      void tickPoll().then(() => maybeStartPoll())
    }
  }

  function buildNodeCodeMap(d: WorkflowDefinitionDetailResponse | null) {
    const map = new Map<string, string>()
    for (const n of d?.nodes ?? []) {
      if (n.nodeCode) map.set(sanitizeMermaidId(n.nodeCode), n.nodeCode)
    }
    nodeCodeBySanitizedId.value = map
  }

  /**
   * mermaid 渲染后扫 SVG 里所有 g.node,根据渲染 ID 和节点 ID 反查原始
   * nodeCode 并挂点击事件:有 runId 跳运行详情;无 runId 仅展示节点元数据。
   */
  function attachNodeClicks() {
    if (!graphRef.value) return
    const renderId = graphRef.value.querySelector('svg')?.id
    if (!renderId) return
    const nodes = graphRef.value.querySelectorAll<SVGGElement>('g.node')
    const prefix = `${renderId}-flowchart-`
    nodes.forEach((node) => {
      if (!node.id.startsWith(prefix)) return
      const m = /^(.+)-\d+$/.exec(node.id.slice(prefix.length))
      if (!m) return
      const original = nodeCodeBySanitizedId.value.get(m[1])
      if (!original) return
      node.style.cursor = 'pointer'
      node.addEventListener('click', () => onNodeClick(original))
    })
  }

  function onNodeClick(nodeCode: string) {
    // 统一走内嵌 inspector(Dagster 风),不再跳走或弹 drawer 遮挡 DAG;
    // 有 runId 时 inspector 顶部加"跳运行详情看此节点"按钮(下方 goToRunNode)
    const meta = detail.value?.nodes?.find((n) => n.nodeCode === nodeCode)
    if (!meta) {
      ElMessage.info(nodeCode)
      return
    }
    selectedNodeMeta.value = meta
    inspectorOpen.value = true
    // 给 pan-zoom 留 100ms 让 layout reflow 后再 resize(否则视口尺寸是旧的)
    setTimeout(safeResize, 100)
  }

  function closeInspector() {
    inspectorOpen.value = false
    selectedNodeMeta.value = null
    setTimeout(safeResize, 100)
  }

  /**
   * 把每个 nodeCode 的最新状态映射成 mermaid classDef 着色。同一 nodeCode 在 nodeRuns 里可能
   * 有多条(retry 产生多个 run_seq 行),取 id 最大的那条作为最终状态(后端 run_seq 跟 id 同向增长)。
   */
  function applyStateOverlay(text: string, nodeRuns: ConsoleWorkflowNodeRunResponse[]): string {
    if (!text || nodeRuns.length === 0) return text
    const latest = new Map<string, ConsoleWorkflowNodeRunResponse>()
    for (const r of nodeRuns) {
      const code = r.nodeCode
      if (!code) continue
      const prior = latest.get(code)
      if (!prior || (r.id ?? 0) > (prior.id ?? 0)) latest.set(code, r)
    }
    const classLines: string[] = []
    for (const [code, r] of latest) {
      const klass = workflowRunStatusClass(r.nodeStatus)
      if (klass) classLines.push(`class ${sanitizeMermaidId(code)} ${klass}`)
    }
    return (
      text.trimEnd() +
      '\n' +
      // classDef 与后端 sanitize 同源 ASCII 化
      workflowRunMermaidClassDefs() +
      '\n' +
      classLines.map((l) => '  ' + l).join('\n') +
      '\n'
    )
  }

  function goToRun() {
    if (runId.value) void router.push(`/monitor/workflow-runs/${runId.value}`)
  }

  function goToJobDef(jobCode: string) {
    void router.push({ path: '/jobs/definitions', query: { jobCode } })
  }
  async function renderMermaid(text: string) {
    if (!text.trim()) {
      clearGraph()
      return
    }
    try {
      const mermaid = await loadMermaid()
      // 唯一 renderId 防 mermaid 内部 cache 影响刷新
      const renderId = `wf-graph-${Date.now()}-${Math.floor(Math.random() * 1e4)}`
      const { svg } = await mermaid.render(renderId, text)
      await nextTick()
      setTrustedMermaidSvg(graphRef.value, svg)
      if (graphRef.value) applyMermaidEdgeTypeClasses(graphRef.value)
      // 销毁旧 pan-zoom 实例(reload 时 svg 元素被替换,旧实例引用悬挂)
      if (panZoomInstance) {
        try {
          panZoomInstance.destroy()
        } catch {
          // ignore: 旧 svg 已被 innerHTML 覆盖,destroy 内部可能找不到引用
        }
        panZoomInstance = null
      }
      const svgEl = graphRef.value?.querySelector<SVGSVGElement>('svg')
      if (svgEl && graphRef.value) {
        // Mermaid 的 viewBox 经常矮于实际节点。先扩到内容包围盒，再让 svg 铺满画布，
        // 否则 svg-pan-zoom 只适配那条矮视口，上下节点被 overflow:hidden 裁掉。
        expandSvgViewBoxToContent(svgEl)
        const width = Math.max(graphRef.value.clientWidth, 1)
        const height = Math.max(graphRef.value.clientHeight, 1)
        svgEl.setAttribute('width', String(width))
        svgEl.setAttribute('height', String(height))
        svgEl.style.maxWidth = 'none'
        svgEl.style.width = '100%'
        svgEl.style.height = '100%'
        panZoomInstance = svgPanZoom(svgEl, {
          panEnabled: true,
          zoomEnabled: true,
          controlIconsEnabled: false,
          fit: true,
          center: true,
          minZoom: 0.2,
          maxZoom: 8,
          zoomScaleSensitivity: 0.4,
          dblClickZoomEnabled: false,
        })
      }
    } catch (err: unknown) {
      errorMessage.value = t('workflowMermaidViewer.renderFailPrefix') + userErrorMessage(err)
      clearGraph()
    }
  }

  /**
   * 安全 resize:svg-pan-zoom 的 resize() 会读取 viewport 元素的 class 调 .indexOf,若此时 SVG 已被
   * innerHTML 覆盖 / 组件正在卸载,内部拿到 undefined.indexOf 会抛「Cannot read properties of undefined
   * (reading 'indexOf')」。这些 resize 多由 setTimeout / fullscreenchange / visibilitychange 异步触发,
   * 可能落在卸载之后,故统一吞掉异常,避免 beforeUnmount 期间未捕获报错。
   */
  function safeResize() {
    try {
      const svgEl = graphRef.value?.querySelector<SVGSVGElement>('svg')
      const width = graphRef.value?.clientWidth ?? 0
      const height = graphRef.value?.clientHeight ?? 0
      if (svgEl && width > 0 && height > 0) {
        svgEl.setAttribute('width', String(width))
        svgEl.setAttribute('height', String(height))
      }
      panZoomInstance?.resize()
    } catch {
      // SVG 已脱离文档(卸载 / 重渲染),resize 无意义,忽略
    }
  }

  // ── DAG 工具栏函数 ────────────────────────────────────────────────
  function zoomIn() {
    panZoomInstance?.zoomIn()
  }
  function zoomOut() {
    panZoomInstance?.zoomOut()
  }
  function fitGraph() {
    safeResize()
    panZoomInstance?.fit()
    panZoomInstance?.center()
  }
  function resetGraph() {
    panZoomInstance?.resetZoom()
    panZoomInstance?.resetPan()
  }

  function togglePause() {
    if (paused.value) {
      paused.value = false
      maybeStartPoll()
    } else {
      paused.value = true
      stopPoll()
    }
  }

  function startCountdown() {
    stopCountdown()
    pollCountdownSec.value = Math.round(pollIntervalMs / 1000)
    countdownTimer = setInterval(() => {
      pollCountdownSec.value =
        pollCountdownSec.value <= 1 ? Math.round(pollIntervalMs / 1000) : pollCountdownSec.value - 1
    }, 1000)
  }
  function stopCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer)
      countdownTimer = null
    }
    pollCountdownSec.value = 0
  }

  function downloadSvg() {
    const svgEl = graphRef.value?.querySelector<SVGSVGElement>('svg')
    if (!svgEl) return
    // 克隆 + serialize,避免 pan-zoom 注入的 transform 干扰
    const clone = svgEl.cloneNode(true) as SVGSVGElement
    // 节点样式由可信组件 CSS 提供，导出时转为 SVG 属性以保留颜色和文字。
    const selector = 'rect, polygon, path, text, tspan, line, polyline, circle, ellipse'
    const renderedElements = svgEl.querySelectorAll<SVGElement>(selector)
    const exportedElements = clone.querySelectorAll<SVGElement>(selector)
    const properties = [
      'fill',
      'stroke',
      'stroke-width',
      'stroke-dasharray',
      'font-family',
      'font-size',
      'font-weight',
      'text-anchor',
    ]
    renderedElements.forEach((element, index) => {
      const styles = getComputedStyle(element)
      for (const property of properties) {
        const value = styles.getPropertyValue(property)
        if (value) exportedElements[index]?.setAttribute(property, value)
      }
    })
    // 重置 viewport transform,导出干净的 SVG
    const viewport = clone.querySelector('.svg-pan-zoom_viewport')
    if (viewport) viewport.removeAttribute('transform')
    const serializer = new XMLSerializer()
    const xml = serializer.serializeToString(clone)
    const svgDocument = `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`
    downloadText(
      svgDocument,
      `workflow-${detail.value?.workflowCode ?? id.value}.svg`,
      'image/svg+xml;charset=utf-8',
    )
  }

  async function toggleFullscreen() {
    const el = (dagCardRef.value as { $el?: HTMLElement } | null)?.$el
    if (!el) return
    if (!document.fullscreenElement) {
      try {
        await el.requestFullscreen()
        isFullscreen.value = true
      } catch {
        ElMessage.warning(t('workflowMermaidViewer.fullscreenFail'))
      }
    } else {
      await document.exitFullscreen()
      isFullscreen.value = false
    }
    // 退出全屏后视口尺寸变,重新 fit
    setTimeout(safeResize, 200)
  }

  function onFullscreenChange() {
    isFullscreen.value = !!document.fullscreenElement
    setTimeout(safeResize, 200)
  }

  function clearGraph() {
    clearTrustedSvg(graphRef.value)
  }

  async function copyText() {
    const ok = await copyToClipboard(mermaidText.value)
    if (ok) ElMessage.success(t('workflowMermaidViewer.copiedToast'))
    else ElMessage.warning(t('workflowMermaidViewer.copyFailWarn'))
  }

  onMounted(() => {
    void reload()
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
      document.addEventListener('fullscreenchange', onFullscreenChange)
    }
  })
  // route.params.id 与 /monitor/workflow-runs/:id 共享 :id 占位:导航去运行详情页时本组件在
  // 路由过渡期间仍挂载,route.params.id 会先变成 runId(如 17),触发 watch 用它当 workflowDefinitionId
  // 重新 reload() → /workflow-definitions/17 + /mermaid 404「definition not found」、且叠加 run 查询
  // 报「workflow run not found」。仅当当前路由仍是本 DAG 查看页时才重载,避免误用对方的 id。
  const appStore = useAppStore()
  watch([() => route.params.id, () => route.query.runId], () => {
    if (route.name !== 'workflow-viewer') return
    void reload()
  })
  watch(
    () => [appStore.theme, appStore.themeAccent],
    () => {
      if (route.name !== 'workflow-viewer' || runId.value || !mermaidText.value) return
      void renderMermaid(mermaidText.value)
    },
  )
  onBeforeUnmount(() => {
    stopPoll()
    if (panZoomInstance) {
      try {
        panZoomInstance.destroy()
      } catch {
        // ignore
      }
      panZoomInstance = null
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
    }
  })
</script>

<style scoped src="./WorkflowMermaidViewer.css"></style>
