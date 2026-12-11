<template>
  <MPullRefresh :on-refresh="load">
    <div class="m-page" :style="workflowRunVisualCssVars">
      <div v-if="loading && !mermaidText" role="status">
        <span class="sr-only">{{ t('mobile.common.loading') }}</span>
        <MSkeleton :count="2" />
      </div>
      <div v-else-if="errorMessage" class="m-empty m-load-error" role="alert">
        <span>{{ errorMessage }}</span>
        <button v-if="validId" class="m-btn" type="button" @click="load">
          {{ t('common.retry') }}
        </button>
      </div>

      <template v-else>
        <!-- 概要卡 -->
        <div v-if="detail" class="m-card">
          <div class="m-card__row">
            <div class="m-card__title">
              {{ detail.workflowName ?? detail.workflowCode }}
            </div>
          </div>
          <div class="m-card__sub">
            <template v-if="detail.workflowName && detail.workflowName !== detail.workflowCode">
              {{ detail.workflowCode }} ·
            </template>
            v{{ detail.version ?? '?' }}
          </div>
          <div class="m-card__meta">
            <div class="m-card__meta-wide m-card__meta-inline">
              <span class="m-card__meta-key">{{ t('mobile.workflowViewer.fldType') }}</span>
              <span>{{ enumLabel('workflowType', detail.workflowType) }}</span>
            </div>
          </div>
        </div>

        <!-- DAG(可横向 / 双指缩放) -->
        <div class="m-card m-card--graph">
          <div class="m-card__title m-graph-card__title">
            {{ t('mobile.workflowViewer.dag') }}
          </div>
          <div v-if="!mermaidText" class="m-empty m-empty--inline">
            {{ t('mobile.workflowViewer.noData') }}
          </div>
          <!-- 移动端用 .m-graph 包裹,水平滚动,捏合缩放交给浏览器(touch-action) -->
          <div v-else ref="graphRef" class="m-graph" />
        </div>

        <!-- 节点点击 → 弹底部 sheet(移动友好,比 drawer 小一截) -->
        <Teleport to="body">
          <div
            v-if="selectedNodeMeta"
            class="m-sheet-mask"
            role="dialog"
            aria-modal="true"
            :aria-label="selectedNodeMeta.nodeName || selectedNodeMeta.nodeCode"
            @click="selectedNodeMeta = null"
            @keydown.esc.stop="selectedNodeMeta = null"
            @keydown.tab="onNodeDetailTab"
          >
            <div ref="nodeDetailPanel" class="m-sheet" tabindex="-1" @click.stop>
              <div class="m-sheet__handle" />
              <div class="m-sheet__title">
                <code>{{ selectedNodeMeta.nodeCode }}</code>
                <span v-if="selectedNodeMeta.nodeName">· {{ selectedNodeMeta.nodeName }}</span>
              </div>
              <div class="m-sheet__row">
                <span class="m-sheet__key">{{ t('mobile.workflowViewer.fldNodeType') }}</span>
                <span>{{ enumLabel('workflowNodeType', selectedNodeMeta.nodeType) }}</span>
              </div>
              <div v-if="selectedNodeMeta.relatedJobCode" class="m-sheet__row">
                <span class="m-sheet__key">{{ t('mobile.workflowViewer.fldRelatedJob') }}</span>
                <code>{{ selectedNodeMeta.relatedJobCode }}</code>
              </div>
              <div v-if="selectedNodeMeta.workerGroup" class="m-sheet__row">
                <span class="m-sheet__key">{{ t('mobile.workflowViewer.fldWorkerGroup') }}</span>
                <span>{{ selectedNodeMeta.workerGroup }}</span>
              </div>
              <button type="button" class="m-btn m-sheet__close" @click="selectedNodeMeta = null">
                {{ t('common.close') }}
              </button>
            </div>
          </div>
        </Teleport>
      </template>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  /**
   * 移动端只读 workflow 视图。
   * 桌面 `WorkflowMermaidViewer.vue` 的简化版:
   *   - 只看不操作(无编辑、无复制 mermaid 文本)
   *   - mermaid SVG 横向滚动 + 浏览器双指缩放(touch-action)
   *   - 节点点击弹底部 sheet 而非右侧 drawer(移动友好)
   *   - 仅展示定义图；运行深链转到独立的冻结快照视图。
   */
  import { computed, nextTick, ref, shallowRef, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import { useMobileDialogFocus } from '@/layout-mobile/useMobileDialogFocus'
  import { workflowApi } from '@/api/workflow'
  import { clearTrustedSvg, setTrustedMermaidSvg } from '@/utils/trustedMermaidSvg'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { loadMermaid } from '@/utils/mermaid'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { workflowRunVisualCssVars } from '@/constants/workflowStatusTheme'
  import type { WorkflowDefinitionDetailResponse } from '@/types/console-api'

  const route = useRoute()
  const tenant = useTenantStore()
  const { t, te } = useI18n({ useScope: 'global' })

  function enumLabel(group: string, value?: string | null) {
    if (!value) return '?'
    const key = `enum.${group}.${value}`
    return te(key) ? t(key) : value
  }

  const id = computed(() => {
    if (
      route.path &&
      (!route.path.startsWith('/m/workflow/') || route.path.startsWith('/m/workflow/run/'))
    ) {
      return 0
    }
    return Number(route.params.id)
  })
  const validId = computed(() => Number.isSafeInteger(id.value) && id.value > 0)
  const detail = ref<WorkflowDefinitionDetailResponse | null>(null)
  const mermaidText = ref('')
  const graphRef = ref<HTMLDivElement | null>(null)
  const loading = ref(false)
  const errorMessage = ref('')
  const nodeCodeBySanitized = ref<Map<string, string>>(new Map())
  type NodeMeta = NonNullable<WorkflowDefinitionDetailResponse['nodes']>[number]
  const selectedNodeMeta = ref<NodeMeta | null>(null)
  const selectedNodeTrigger = shallowRef<SVGGElement | null>(null)
  const nodeDetailPanel = ref<HTMLDivElement | null>(null)
  const { onTab: onNodeDetailTab } = useMobileDialogFocus(
    () => selectedNodeMeta.value !== null,
    nodeDetailPanel,
    () => selectedNodeTrigger.value,
  )

  let loadRevision = 0
  function invalidateView() {
    loadRevision++
    clearTrustedSvg(graphRef.value)
    detail.value = null
    mermaidText.value = ''
    selectedNodeMeta.value = null
    nodeCodeBySanitized.value = new Map()
    loading.value = false
    errorMessage.value = ''
  }
  async function load() {
    invalidateView()
    const revision = loadRevision
    const tenantId = tenant.tenantId
    const workflowId = id.value
    const isCurrent = () =>
      revision === loadRevision && tenantId === tenant.tenantId && workflowId === id.value
    if (!tenantId) return
    if (!validId.value) {
      errorMessage.value = t('mobile.workflowViewer.invalidId')
      return
    }
    loading.value = true
    try {
      const [d, mer] = await Promise.all([
        workflowApi.detailById(workflowId, tenantId),
        workflowApi.mermaid(workflowId, tenantId),
      ])
      if (!isCurrent()) return
      detail.value = d
      mermaidText.value = mer.mermaid ?? ''
      buildNodeMap(d)
      const renderId = await renderMermaid(mermaidText.value, isCurrent)
      if (renderId && isCurrent()) bindNodeDetails(renderId)
    } catch (err: unknown) {
      if (isCurrent()) errorMessage.value = userErrorMessage(err)
    } finally {
      if (isCurrent()) loading.value = false
    }
  }

  function buildNodeMap(d: WorkflowDefinitionDetailResponse | null) {
    const m = new Map<string, string>()
    for (const n of d?.nodes ?? []) {
      if (n.nodeCode) m.set(sanitize(n.nodeCode), n.nodeCode)
    }
    nodeCodeBySanitized.value = m
  }

  const nodeMetaByCode = computed(() => {
    const index = new Map<string, NonNullable<typeof detail.value>['nodes'][number]>()
    for (const node of detail.value?.nodes ?? []) index.set(node.nodeCode, node)
    return index
  })

  function bindNodeDetails(renderId: string) {
    if (!graphRef.value) return
    const nodes = graphRef.value.querySelectorAll<SVGGElement>('g.node')
    const prefix = `${renderId}-flowchart-`
    nodes.forEach((n) => {
      if (!n.id.startsWith(prefix)) return
      const m = /^(.+)-\d+$/.exec(n.id.slice(prefix.length))
      if (!m) return
      const original = nodeCodeBySanitized.value.get(m[1])
      if (!original) return
      const meta = nodeMetaByCode.value.get(original)
      if (!meta) return
      const openDetails = () => {
        selectedNodeTrigger.value = n
        selectedNodeMeta.value = meta
      }
      n.style.cursor = 'pointer'
      n.setAttribute('role', 'button')
      n.setAttribute('tabindex', '0')
      n.setAttribute('aria-label', meta.nodeName || original)
      n.addEventListener('click', openDetails)
      n.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        openDetails()
      })
    })
  }

  function sanitize(raw: string) {
    let out = ''
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i)
      const alnum =
        (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95
      out += alnum ? raw[i] : '_'
    }
    const first = out.length ? out.charCodeAt(0) : 95
    const isLetter = (first >= 65 && first <= 90) || (first >= 97 && first <= 122)
    return isLetter ? out : 'n' + out
  }

  async function renderMermaid(text: string, isCurrent: () => boolean) {
    if (!text.trim()) {
      clearTrustedSvg(graphRef.value)
      return
    }
    try {
      const mermaid = await loadMermaid()
      if (!isCurrent()) return
      const renderTimestamp = Date.now()
      const randomSuffix = Math.floor(Math.random() * 1e4)
      const renderId = `m-wf-graph-${renderTimestamp}-${randomSuffix}`
      const { svg } = await mermaid.render(renderId, text)
      await nextTick()
      if (!isCurrent()) return
      setTrustedMermaidSvg(graphRef.value, svg)
      return renderId
    } catch (err: unknown) {
      if (isCurrent())
        errorMessage.value = t('mobile.workflowViewer.renderFailPrefix') + userErrorMessage(err)
    }
  }

  useTenantReload(load)
  watch(() => route.params.id, load)
</script>

<style scoped>
  .m-load-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }
  .m-card--graph {
    /* graph 区可能很宽 */
    padding-right: 0;
  }
  .m-graph {
    /* 移动:水平滚 + 浏览器双指缩放 */
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-x pan-y pinch-zoom;
    padding: 4px 0 4px 4px;
  }
  .m-graph :deep(svg) {
    max-width: none;
    height: auto;
  }
  /* SVG 净化会移除 Mermaid 内联样式，使用应用样式恢复节点和连线。 */
  .m-graph :deep(.node rect),
  .m-graph :deep(.node polygon),
  .m-graph :deep(.node path) {
    fill: var(--el-fill-color-light);
    stroke: var(--el-border-color);
  }
  .m-graph :deep(.node text),
  .m-graph :deep(.edgeLabel text) {
    fill: var(--color-text-primary);
    text-anchor: middle;
  }
  .m-graph :deep(path.flowchart-link) {
    fill: none;
    stroke: var(--color-text-secondary);
  }
  .m-graph :deep(path.flowchart-link.edge-pattern-dotted) {
    stroke-dasharray: 2px;
  }
  .m-graph :deep(marker path) {
    fill: var(--color-text-secondary);
    stroke: var(--color-text-secondary);
  }
  .m-graph :deep(.edgeLabel rect) {
    fill: var(--el-bg-color);
  }
  .m-graph :deep(g.node:focus-visible) {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  /* 底部 sheet：与账号抽屉保持一致的现代磨砂弹窗语言 */
  .m-sheet-mask {
    position: fixed;
    inset: 0;
    background: rgb(15 23 42 / 42%);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    z-index: var(--z-modal);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    animation: m-sheet-mask-in 0.18s ease;
  }
  @keyframes m-sheet-mask-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  .m-sheet {
    width: 100%;
    max-width: 460px;
    background: var(--ios-bg-elevated, var(--color-bg-card));
    border-top: 1px solid var(--m-border);
    border-radius: 22px 22px 0 0;
    padding: 12px 16px calc(18px + env(safe-area-inset-bottom, 0));
    box-shadow: 0 -10px 34px rgb(15 23 42 / 22%);
    animation: m-sheet-in 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    max-height: 72dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  @keyframes m-sheet-in {
    from {
      transform: translateY(100%);
    }
    to {
      transform: translateY(0);
    }
  }
  .m-sheet__handle {
    width: 38px;
    height: 4px;
    background: var(--ios-separator);
    border-radius: 999px;
    margin: 0 auto 12px;
  }
  .m-sheet__title {
    font-size: 15px;
    font-weight: 600;
    color: var(--ios-label-primary);
    margin-bottom: 12px;
    word-break: break-all;
  }
  .m-sheet__row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 9px 0;
    border-bottom: 1px solid var(--m-border-subtle);
    font-size: 13px;
    color: var(--ios-label-primary);
  }
  .m-sheet__row > :last-child {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: right;
  }
  .m-sheet__row:last-of-type {
    border-bottom: none;
  }
  .m-sheet__key {
    flex: none;
    color: var(--ios-label-secondary);
  }
  .m-sheet__close {
    margin-top: 14px;
    width: 100%;
  }
  .m-empty--inline {
    padding: 24px 0;
    text-align: center;
  }
  .m-graph-card__title {
    margin-bottom: 6px;
  }
  @media (prefers-reduced-motion: reduce) {
    .m-sheet-mask,
    .m-sheet {
      animation: none;
    }
  }
</style>
