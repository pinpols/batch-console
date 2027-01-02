<script setup lang="ts">
  import { rules as formRules } from '@/composables/useFormValidate'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  /**
   * Workflow DAG 设计器顶层容器(MVP 阶段)。
   *
   * 布局:
   *   ┌─────────────────────────────────────────────────────────┐
   *   │ Toolbar(undo / redo / 自动布局 / 校验 / 保存 / Mermaid) │
   *   ├─────────────────────────────────────────────────────────┤
   *   │ ErrorBanner(校验错误数 + 展开)                          │
   *   │ LockBanner(他人持锁只读提示)                            │
   *   ├────────┬────────────────────────────┬───────────────────┤
   *   │ 节点库 │ 画布(X6)+小地图          │ 检查器             │
   *   └────────┴────────────────────────────┴───────────────────┘
   *
   * 数据流:
   * - mount → workflowDesignerApi.getFull(:id) → 填 store.meta + reset(snapshot) →
   *   锁获取流程：useLockManager.acquire → setLock(isMine / readonly)
   * - 保存 → validateDag → 有错弹 drawer;无错走 putFull(/full) + markClean
   * - 锁丢失(续期失败/被夺) → setLock 只读 + banner
   * - 作用域销毁 → useLockManager 释放锁；窗口卸载时尝试 keepalive DELETE
   */

  import { computed, nextTick, onMounted, onBeforeUnmount, provide, ref, watch } from 'vue'
  import { useQuery } from '@tanstack/vue-query'
  import { jobApi } from '@/api/job'
  import { designerJobNames, resolveValidationErrorTarget } from './nodeDisplay'
  import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    CircleAlert,
    Save,
    ChevronRight,
    LayoutTemplate,
    History,
    Layers,
    WandSparkles,
    Shrink,
    Play,
    Undo2,
    Redo2,
  } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useDesignerStore } from './store/useDesignerStore'
  import type { DesignerNodeType, DesignerSnapshot } from './types'
  import { graphToDefinition } from './codec/graphToDefinition'
  import { definitionToGraph } from './codec/definitionToGraph'
  import { toWorkflowSaveEdges, toWorkflowSaveNodes } from './codec/workflowSaveMapper'
  import { validateDag } from './validators/dagValidators'
  import { workflowDesignerApi } from '@/api/workflowDesigner'
  import { workflowApi } from '@/api/workflow'
  import { useLockManager } from './composables/useLockManager'
  import { useDesignerLayout } from './composables/useDesignerLayout'
  import { formatDraftTime, useDesignerLocalDraft } from './composables/useDesignerLocalDraft'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { logRoute } from '@/utils/logger'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { parseJsonSafe } from '@/utils/safeJson'
  import DagCanvas from './canvas/DagCanvas.vue'
  import { findVacantNodePosition } from './canvas/nodePlacement'
  import {
    automaticNodeCenter,
    createUniqueNodeCode,
    resolveAutomaticPlacement,
  } from './canvas/automaticConnection'
  import DesignerToolbar from './toolbar/DesignerToolbar.vue'
  import { usePermission } from '@/composables/usePermission'
  import WorkflowScheduleDialog from '@/components/workflow/WorkflowScheduleDialog.vue'
  import WorkflowMonitoringPolicyDialog from '@/components/workflow/WorkflowMonitoringPolicyDialog.vue'
  import NodePalette from './toolbar/NodePalette.vue'
  import NodeInspector from './inspector/NodeInspector.vue'
  import QuickPalette from './palette/QuickPalette.vue'
  import TemplateLibrary from './templates/TemplateLibrary.vue'
  import JsonSyncPanel from './toolbar/JsonSyncPanel.vue'
  import { useDesignerKeyboardShortcuts } from './composables/useDesignerKeyboardShortcuts'

  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const tenantStore = useTenantStore()

  const store = useDesignerStore()
  const { data: jobNames } = useQuery({
    queryKey: computed(() => ['designer-job-names', tenantStore.tenantId] as const),
    enabled: computed(() =>
      Boolean(tenantStore.tenantId && store.nodes.some((n) => n.nodeType === 'JOB')),
    ),
    queryFn: ({ queryKey: [, tenantId] }) => jobApi.listCodes(tenantId),
    select: (rows) => new Map(rows.map((row) => [row.code, row.name])),
    staleTime: 5 * 60_000,
  })
  provide(designerJobNames, jobNames)
  const canvasRef = ref<InstanceType<typeof DagCanvas> | null>(null)
  const jsonPanelRef = ref<InstanceType<typeof JsonSyncPanel> | null>(null)
  const inspectorRef = ref<InstanceType<typeof NodeInspector> | null>(null)
  const errorDrawerVisible = ref(false)
  const composing = ref(false)
  const saving = ref(false)
  const loading = ref(false)

  const workflowId = computed<number | null>(() => {
    const raw = Array.isArray(route.params.id) ? route.params.id[0] : route.params.id
    if (typeof raw !== 'string' || raw.trim() === '') return null
    const id = Number(raw)
    return Number.isNaN(id) ? null : id
  })

  const lockMgr = useLockManager({
    onLost: (reason) => {
      ElMessage.warning(t(`workflowDesignerMvp.lock.lost_${reason}`))
    },
  })

  function hasUnsavedChanges() {
    return (
      composing.value ||
      store.dirty ||
      store.inspectorDrafts.length > 0 ||
      !!jsonPanelRef.value?.hasDraft?.() ||
      !!inspectorRef.value?.hasDraft?.()
    )
  }
  function getOverwriteState() {
    return JSON.stringify([
      hasUnsavedChanges(),
      store.snapshot,
      store.inspectorDrafts,
      jsonPanelRef.value?.getDraftState?.(),
    ])
  }
  useTenantChangeGuard(hasUnsavedChanges, () => [
    composing.value,
    store.snapshot,
    store.inspectorDrafts,
    inspectorRef.value?.getDraftState?.(),
    jsonPanelRef.value?.getDraftState?.(),
  ])

  /** 路由离开会销毁当前画布；确认离开时自动暂存本地草稿，取消时保留草稿、编辑锁和续租。 */
  async function confirmCanvasDiscard(): Promise<boolean> {
    if (!hasUnsavedChanges()) return true
    // 租户切换编排器已通过 useTenantChangeGuard 完成一次放弃确认，不再弹出二次重复确认
    if (tenantStore.tenantSwitching) {
      inspectorRef.value?.flushDraft?.()
      localDraft.saveCurrentDraft()
      return true
    }
    try {
      await ElMessageBox.confirm(
        t('workflowDesignerMvp.localDraft.leaveMessage'),
        t('workflowDesignerMvp.localDraft.leaveTitle'),
        {
          type: 'warning',
          confirmButtonText: t('workflowDesignerMvp.localDraft.leaveConfirm'),
          cancelButtonText: t('workflowDesignerMvp.localDraft.leaveCancel'),
        },
      )
      inspectorRef.value?.flushDraft?.()
      if (localDraft.saveCurrentDraft()) {
        ElMessage.info(t('workflowDesignerMvp.localDraft.savedToast'))
      }
      return true
    } catch {
      return false
    }
  }

  onBeforeRouteLeave(confirmCanvasDiscard)
  onBeforeRouteUpdate((to, from) => {
    if (to.params.id === from.params.id) return true
    if (createdWorkflowId != null && to.params.id === String(createdWorkflowId)) return true
    return confirmCanvasDiscard()
  })

  const errorCount = computed(() => store.validationErrors.length)

  /** 校验错误项点击 → 关抽屉 + 画布居中并选中该节点 */
  function locateNode(nodeId: string) {
    errorDrawerVisible.value = false
    canvasRef.value?.focusNode?.(nodeId)
  }

  function locateEdge(edgeId: string) {
    errorDrawerVisible.value = false
    canvasRef.value?.focusEdge(edgeId)
  }

  /**
   * 本地化单条校验错误。原本在模板内联 `t(e.messageKey, (e.args ?? {}) as ...)`,模板里的 `{}`
   * 会被 prettier 3.8 的 vue 解析器误判为 mustache 提前闭合 → 整个 `<li>` 报 "Unexpected closing
   * tag" 卡 pre-commit。抽成方法,模板只 `{{ localizeError(e) }}`,绕开该解析坑。
   */
  function localizeError(e: { messageKey: string; args?: Record<string, unknown> }): string {
    return t(e.messageKey, e.args ?? {})
  }

  function errorTargetOf(e: { nodeId?: string; edgeId?: string }) {
    return resolveValidationErrorTarget(e, store.nodes, store.edges, jobNames.value)
  }
  const readonlyBanner = computed(() => {
    const lock = store.lock
    return lock && !lock.isMine && lock.lockedBy ? lock : null
  })

  // Polish 阶段:Ctrl+K 节点 palette / 模板库 / dagre 布局方向开关
  const quickPaletteVisible = ref(false)
  const templateLibraryVisible = ref(false)
  const scheduleVisible = ref(false)
  const monitoringVisible = ref(false)
  const layoutDirection = ref<'TB' | 'LR'>('LR')
  const canvasCenter = ref<{ x: number; y: number }>({ x: 320, y: 200 })

  const activeTenantId = computed(() => tenantStore.tenantId)
  const localDraft = useDesignerLocalDraft({
    tenantId: activeTenantId,
    workflowId,
    layoutDirection,
    store,
    onRestored: () => {
      ElMessage.success(t('workflowDesignerMvp.localDraft.restoredToast'))
      void nextTick(() => canvasRef.value?.fitToViewport?.())
    },
  })
  const pendingDraft = localDraft.pendingDraft

  const selectedElementKey = computed(() => Array.from(store.selectedIds).sort().join('|'))
  const {
    paletteCollapsed,
    jsonPanelCollapsed,
    inspectorExpanded,
    inspectorVisible,
    focusMode,
    rightPanelInset,
    togglePalette,
    toggleInspector,
    openInspectorInFocus,
    toggleJsonPanel,
    setFocusMode,
    toggleFocusMode,
  } = useDesignerLayout({
    selectedElementKey,
    onFitViewport: () => canvasRef.value?.fitToViewport?.(),
  })

  /** 从画布读取当前视口中心(画布逻辑坐标),graph 未就绪时保持上次值。 */
  function refreshCanvasCenter() {
    const c = canvasRef.value?.getViewportCenter?.()
    if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) {
      canvasCenter.value = { x: c.x, y: c.y }
    }
  }

  function openQuickPalette() {
    refreshCanvasCenter()
    quickPaletteVisible.value = true
  }

  async function onQuickPaletteCreated() {
    await nextTick()
    canvasRef.value?.autoLayout?.(layoutDirection.value, false)
    ElMessage.success(t('workflowDesignerMvp.autoConnect.connected'))
  }

  async function onTopologyChanged() {
    await nextTick()
    canvasRef.value?.autoLayout?.(layoutDirection.value, false)
  }

  /**
   * 结构化添加：节点库不再只往画布丢一个孤立节点，而是依据当前选中的节点或依赖边
   * 自动追加 / 插入并重排。分支图没有明确插入点时不猜测，要求用户先选中目标位置。
   */
  async function onPaletteAdd(type: DesignerNodeType) {
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    refreshCanvasCenter()
    const resolution = resolveAutomaticPlacement(store.nodes, store.edges, store.selectedIds, type)
    if (!resolution.ok) {
      // 无明确插入点（例如图上已封口 END 且未选中上游节点）时，直接落在视口中心附近供用户自由连线
      if (resolution.reason === 'selectInsertionPoint') {
        const position = findVacantNodePosition(type, canvasCenter.value, store.nodes)
        const code = createUniqueNodeCode(type, store.nodes)
        store.addNode({
          nodeCode: code,
          nodeName: code,
          nodeType: type,
          x: position.x,
          y: position.y,
        })
        ElMessage.success(t('workflowDesignerMvp.quickAdd.dropped'))
        return
      }
      ElMessage.warning(t(`workflowDesignerMvp.autoConnect.${resolution.reason}`))
      return
    }
    const preferredCenter = automaticNodeCenter(
      resolution.placement,
      store.nodes,
      store.edges,
      canvasCenter.value,
      layoutDirection.value,
    )
    const position = findVacantNodePosition(type, preferredCenter, store.nodes)
    const code = createUniqueNodeCode(type, store.nodes)
    const added = store.addConnectedNode(
      {
        nodeCode: code,
        nodeName: code,
        nodeType: type,
        x: position.x,
        y: position.y,
      },
      resolution.placement,
    )
    if (!added) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.invalidPlacement'))
      return
    }
    await nextTick()
    canvasRef.value?.autoLayout?.(layoutDirection.value, false)
    ElMessage.success(t('workflowDesignerMvp.autoConnect.connected'))
  }
  function openTemplateLibrary() {
    templateLibraryVisible.value = true
  }
  function toggleLayoutDirection() {
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    layoutDirection.value = layoutDirection.value === 'TB' ? 'LR' : 'TB'
    canvasRef.value?.autoLayout?.(layoutDirection.value)
  }

  /**
   * 根据当前路由加载画布。
   *
   * `/workflow/designer` 与 `/workflow/designer/:id` 使用同一个路由记录，Vue Router
   * 会复用组件实例。新建成功后仅靠 `router.replace` 不会再次触发 `onMounted`，因此必须
   * 由路由参数监听来完成新建态→已有定义态的重新加载与真实编辑锁获取。
   */
  let loadGeneration = 0
  let createdWorkflowId: number | null = null
  async function loadWorkflow(id: number | null) {
    const generation = ++loadGeneration
    const tenantId = tenantStore.tenantId
    const retainCreatedGraph =
      id != null && id === createdWorkflowId && tenantId === store.meta.tenantId
    createdWorkflowId = null
    saving.value = false
    loading.value = true
    await lockMgr.release()
    if (generation !== loadGeneration) return
    if (retainCreatedGraph) {
      // 新建请求期间允许继续编辑；已有创建回包提供版本，路由升级只获取锁，不重载覆盖草稿。
      store.setLock(null)
      try {
        await lockMgr.acquire(id as number, tenantId)
      } catch (err) {
        if (generation === loadGeneration) ElMessage.error(t('workflowDesignerMvp.loadFailed'))
      } finally {
        if (generation === loadGeneration) loading.value = false
      }
      return
    }
    jsonPanelRef.value?.discardDraft?.()
    store.reset({ nodes: [], edges: [] })
    store.setLock(null)
    store.setMeta({
      id: null,
      tenantId,
      workflowCode: '',
      workflowName: '',
      description: undefined,
      workflowType: 'DAG',
      enabled: true,
      version: 0,
    })
    if (!tenantId) {
      loading.value = false
      return
    }
    if (id == null) {
      // 新建模式没有远端锁，只有选定租户后才允许编辑。
      // 首次保存取得定义 ID 后，再沿既有路由获取真实编辑锁。
      store.setLock({
        isMine: true,
        lockedBy: tenantStore.tenantId || 'me',
        expiresAt: '',
      })
      const fromJobCode =
        typeof route.query?.fromJobCode === 'string' ? route.query.fromJobCode.trim() : ''
      const fromJobName =
        typeof route.query?.fromJobName === 'string' ? route.query.fromJobName.trim() : ''
      if (fromJobCode) {
        const sanitized = fromJobCode.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 56)
        store.setMeta({
          id: null,
          tenantId,
          workflowCode: `WF_${sanitized}`,
          workflowName: fromJobName || fromJobCode,
          description: undefined,
          workflowType: 'DAG',
          enabled: true,
          version: 0,
        })
        store.reset({
          nodes: [
            { id: 'START', nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 160 },
            {
              id: 'JOB_1',
              nodeCode: 'JOB_1',
              nodeName: fromJobName || fromJobCode,
              nodeType: 'JOB',
              x: 320,
              y: 160,
              attrs: { jobCode: fromJobCode },
            },
            { id: 'END', nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 560, y: 160 },
          ],
          edges: [
            { id: 'e_start_job', source: 'START', target: 'JOB_1' },
            { id: 'e_job_end', source: 'JOB_1', target: 'END' },
          ],
        })
        void nextTick(() => canvasRef.value?.autoLayout?.(layoutDirection.value, false))
      } else {
        // 新建空白画布默认预置唯一大写 START 与 END 边界节点
        store.reset({
          nodes: [
            { id: 'START', nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 160 },
            { id: 'END', nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 560, y: 160 },
          ],
          edges: [],
        })
        localDraft.checkPendingDraft()
      }
      logRoute('[designer] mounted (new)', { tenantId: tenantStore.tenantId, fromJobCode })
      loading.value = false
      return
    }
    try {
      const detail = await workflowDesignerApi.getFull(id, tenantId)
      if (generation !== loadGeneration) return
      if (detail.singleJobDefinitionId != null) {
        ElMessage.info(t('workflowDesignerMvp.systemManagedSingleJobGraph'))
        await router.replace(`/workflow/viewer/${id}`)
        return
      }
      const supportedTypes = new Set(['START', 'END', 'JOB', 'GATEWAY', 'WAIT', 'TASK'])
      const unsupportedTypes = Array.from(
        new Set(
          (detail.nodes ?? [])
            .map((n) => String(n.nodeType ?? '').toUpperCase())
            .filter((nt) => nt && !supportedTypes.has(nt)),
        ),
      )
      if (unsupportedTypes.length > 0) {
        ElMessage.info(
          t('workflowDesignerMvp.unsupportedNodeTypesReadonly', {
            types: unsupportedTypes.join(', '),
          }),
        )
        await router.replace(`/workflow/viewer/${id}`)
        return
      }
      // 反序列化 BE detail → designer snapshot。BE 的 ConsoleWorkflowNodeResponse
      // 字段名(relatedJobCode / nodeParams JSON 等)与设计书的
      // attrs key(jobCode 等)之间走显式映射 + attrs 透传保底。
      const defJson = {
        nodes: (detail.nodes ?? []).map((n) => {
          const raw = n as Record<string, unknown>
          const nodeParamsRaw = typeof raw.nodeParams === 'string' ? raw.nodeParams : ''
          let parsedParams: Record<string, unknown> = {}
          if (nodeParamsRaw) {
            try {
              const obj = parseJsonSafe(nodeParamsRaw)
              if (obj && typeof obj === 'object') parsedParams = obj as Record<string, unknown>
            } catch {
              // 非 JSON 静默忽略
            }
          }
          return {
            nodeCode: n.nodeCode,
            nodeName: n.nodeName,
            nodeType: n.nodeType,
            // attrs 形态:把 BE 列名平翻成 inspector 期待的 key
            ...parsedParams,
            // 持久化列是权威来源；旧 nodeParams 只作为兼容回退，避免保存时把旧 JSON
            // 中的值覆盖当前已更新的显式列。
            jobCode: raw.relatedJobCode ?? parsedParams.jobCode,
            workerGroup: raw.workerGroup ?? parsedParams.workerGroup,
            windowCode: raw.windowCode ?? parsedParams.windowCode,
            nodeOrder: raw.nodeOrder ?? parsedParams.nodeOrder,
            retryPolicy: raw.retryPolicy ?? parsedParams.retryPolicy,
            maxRetries: raw.retryMaxCount ?? parsedParams.maxRetries,
            timeoutSeconds: raw.timeoutSeconds ?? parsedParams.timeoutSeconds,
            crossDayDependencies: raw.crossDayDependencies ?? parsedParams.crossDayDependencies,
            crossDayDependencyTimeoutSeconds:
              raw.crossDayDependencyTimeoutSeconds ?? parsedParams.crossDayDependencyTimeoutSeconds,
            enabled: raw.enabled ?? parsedParams.enabled,
          }
        }),
        edges: (detail.edges ?? []).map((e) => {
          const raw = e as Record<string, unknown>
          return {
            sourceNodeCode: typeof raw.fromNodeCode === 'string' ? raw.fromNodeCode : '',
            targetNodeCode: typeof raw.toNodeCode === 'string' ? raw.toNodeCode : '',
            label: typeof raw.conditionExpr === 'string' ? raw.conditionExpr : undefined,
            edgeType: raw.edgeType,
            enabled: raw.enabled,
          }
        }),
      }
      const graph = definitionToGraph(defJson)
      store.reset(graph)
      store.setMeta({
        id: detail.id,
        tenantId: detail.tenantId,
        workflowCode: detail.workflowCode,
        workflowName: detail.workflowName,
        workflowType: detail.workflowType,
        enabled: detail.enabled,
        description: detail.description,
        version: detail.version,
      })
      await nextTick()
      if (generation !== loadGeneration) return
      // 加载时仅调整初始视图，不形成用户编辑/撤销记录；默认以横向作业链呈现。
      canvasRef.value?.autoLayout?.(layoutDirection.value, false)
      store.markClean()
      canvasRef.value?.fitToViewport?.()
      await lockMgr.acquire(id, tenantId)
      if (generation === loadGeneration && store.editable) {
        localDraft.checkPendingDraft()
      }
    } catch (err) {
      if (generation !== loadGeneration) return
      logRoute('[designer] load failed', { err: String(err) })
      ElMessage.error(t('workflowDesignerMvp.loadFailed'))
    } finally {
      if (generation === loadGeneration) loading.value = false
    }
  }

  watch(
    [workflowId, () => tenantStore.tenantId],
    ([id]) => {
      void loadWorkflow(id)
    },
    { immediate: true, flush: 'sync' },
  )

  // useLockManager 在作用域销毁时释放锁；只有路由确认通过后才会销毁当前画布。

  let compositionGeneration = 0
  function onCompositionStart() {
    compositionGeneration += 1
    composing.value = true
  }
  function onCompositionEnd() {
    const generation = compositionGeneration
    // Element Plus 在组合结束后的 nextTick 才同步输入值。
    void nextTick()
      .then(() => nextTick())
      .then(() => {
        if (generation === compositionGeneration) composing.value = false
      })
  }

  useDesignerKeyboardShortcuts({
    quickPaletteVisible,
    templateLibraryVisible,
    errorDrawerVisible,
    scheduleVisible,
    monitoringVisible,
    focusMode,
    inspectorExpanded,
    onOpenQuickPalette: openQuickPalette,
    onSave,
    onSelectAll: () => store.setSelection(store.nodes.map((node) => node.id)),
    onDuplicateSelection: duplicateSelection,
    onFitViewport: () => canvasRef.value?.fitToViewport?.(),
    onToggleFocusMode: toggleFocusMode,
    onAutoLayout,
    onCloseInspector: () => {
      inspectorExpanded.value = false
      store.setSelection([])
    },
    onExitFocusMode: () => setFocusMode(false),
  })

  onMounted(() => {
    window.addEventListener('compositionstart', onCompositionStart, true)
    window.addEventListener('compositionend', onCompositionEnd, true)
  })
  onBeforeUnmount(() => {
    loadGeneration += 1
    window.removeEventListener('compositionstart', onCompositionStart, true)
    window.removeEventListener('compositionend', onCompositionEnd, true)
  })

  function onAutoLayout() {
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    canvasRef.value?.autoLayout?.(layoutDirection.value)
  }

  async function onUndo() {
    store.undo()
    await nextTick()
    canvasRef.value?.fitToViewport?.()
  }

  async function onRedo() {
    store.redo()
    await nextTick()
    canvasRef.value?.fitToViewport?.()
  }

  /**
   * 复制选中节点 — 粘贴到右下偏移 40px。
   * 复制不带边(避免歧义引用),nodeCode 自动生成新后缀。
   */
  function duplicateSelection() {
    if (!store.editable) return
    const ids = Array.from(store.selectedIds)
    if (ids.length === 0) return
    const newIds: string[] = []
    const suffixBase = String(Date.now()).slice(-4)
    const nodeById = new Map(store.nodes.map((node) => [node.id, node]))
    let skippedBoundary = false
    let skippedPassthrough = false
    for (const id of ids) {
      const n = nodeById.get(id)
      if (!n) continue
      if (n.nodeType === 'START' || n.nodeType === 'END') {
        skippedBoundary = true
        continue
      }
      if (n.nodeType === 'WAIT' || n.nodeType === 'TASK') {
        skippedPassthrough = true
        continue
      }
      const newCode = `${n.nodeCode}_dup_${suffixBase}`
      const sizeCenter = { x: n.x + 110, y: n.y + 90 }
      const position = findVacantNodePosition(n.nodeType, sizeCenter, store.nodes)
      store.addNode({
        nodeCode: newCode,
        nodeName: n.nodeName,
        nodeType: n.nodeType,
        x: position.x,
        y: position.y,
        attrs: { ...(n.attrs ?? {}) },
      })
      newIds.push(newCode)
    }
    if (skippedBoundary) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.cannotDuplicateBoundary'))
    }
    if (skippedPassthrough) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.cannotDuplicatePassthrough'))
    }
    if (newIds.length > 0) store.setSelection(newIds)
  }

  function runValidation(): boolean {
    const errs = validateDag(store.snapshot)
    store.setValidationErrors(errs)
    return errs.length === 0
  }

  function onValidate() {
    if (runValidation()) {
      ElMessage.success(t('workflowDesignerMvp.validateOk'))
    } else {
      errorDrawerVisible.value = true
    }
  }

  const isNewWorkflow = computed(() => workflowId.value == null)

  // 调度与时限告警设置：从列表行内迁入设计器，作为该工作流唯一的编辑入口
  const { canMutateConfig } = usePermission()
  // 他人持锁时设计器只读，设置同样只读，避免与持锁人的保存交错
  const canEditSettings = computed(() => canMutateConfig.value && store.editable)

  /** 调度保存会推进工作流版本；同步到设计器，随后保存结构时不因旧版本号冲突 */
  function onScheduleSaved(version: number) {
    store.setMeta({ version })
  }

  /**
   * P3 新建闭环:无 id 时调创建 API。
   * 设计器暂无元信息编辑面板(P5-P8 范围外),故 workflowCode / workflowName 用
   * prompt 兜底收集(已有则复用 meta)。创建成功后跳转到带 id 的设计器路由(组件重挂载)。
   */
  function captureSaveSnapshot(): DesignerSnapshot {
    // 深拷贝 JSON 图数据，避免请求期间的嵌套属性编辑改变已提交基线。
    const snapshotJson = JSON.stringify(store.snapshot)
    // json-parse-safe: 画布本地快照 JSON.stringify 往返深拷贝，已在加载时归一化
    return JSON.parse(snapshotJson) as DesignerSnapshot
  }

  function validateWorkflowCode(value: string): true | string {
    const code = value.trim()
    if (code.length > 128) return t('form.maxLength', { max: 128 })
    const pattern = formRules.code().pattern
    if (!(pattern instanceof RegExp) || !pattern.test(code)) return t('form.codePattern')
    return true
  }

  function validateWorkflowName(value: string): true | string {
    return value.trim().length <= 256 ? true : t('form.maxLength', { max: 256 })
  }

  async function createNewWorkflow(generation: number): Promise<boolean> {
    let workflowCode = store.meta.workflowCode
    let workflowName = store.meta.workflowName
    if (!workflowCode || !workflowName) {
      try {
        const codeRes = await ElMessageBox.prompt(
          t('workflowDesignerMvp.create.codePrompt'),
          t('workflowDesignerMvp.create.title'),
          {
            confirmButtonText: t('common.ok'),
            cancelButtonText: t('common.cancel'),
            inputValue: workflowCode,
            inputValidator: validateWorkflowCode,
          },
        )
        workflowCode = codeRes.value.trim()
        const nameRes = await ElMessageBox.prompt(
          t('workflowDesignerMvp.create.namePrompt'),
          t('workflowDesignerMvp.create.title'),
          {
            confirmButtonText: t('common.ok'),
            cancelButtonText: t('common.cancel'),
            inputValue: workflowName || workflowCode,
            inputValidator: validateWorkflowName,
          },
        )
        workflowName = nameRes.value.trim() || workflowCode
      } catch {
        return false
      }
    }
    if (generation !== loadGeneration) return false
    workflowCode = workflowCode.trim()
    workflowName = workflowName.trim() || workflowCode
    const codeError = validateWorkflowCode(workflowCode)
    const nameError = validateWorkflowName(workflowName)
    if (codeError !== true || nameError !== true) {
      ElMessage.warning(codeError !== true ? codeError : (nameError as string))
      return false
    }
    const savedSnapshot = captureSaveSnapshot()
    const def = graphToDefinition(savedSnapshot)
    const body = {
      tenantId: store.meta.tenantId || tenantStore.tenantId,
      workflowCode,
      workflowName,
      workflowType: store.meta.workflowType || 'DAG',
      enabled: store.meta.enabled,
      nodes: toWorkflowSaveNodes(def.nodes, def.edges),
      edges: toWorkflowSaveEdges(def.edges),
    }
    const created = await workflowApi.create(body)
    if (generation !== loadGeneration) return false
    store.setMeta({ id: created.id, version: created.version, workflowCode, workflowName })
    createdWorkflowId = created.id
    store.markClean(savedSnapshot)
    localDraft.clearDraftForScope('new')
    localDraft.clearDraftForScope(created.id)
    ElMessage.success(t('workflowDesignerMvp.saveOk'))
    // 同一设计器实例切到已创建定义；加载监听保留草稿并获取真实编辑锁。
    await router.replace({ path: `/workflow/designer/${created.id}` })
    return true
  }

  async function onSave() {
    if (loading.value || saving.value) return
    if (composing.value) {
      ElMessage.warning(t('workflowDesignerMvp.finishComposition'))
      return
    }
    const generation = loadGeneration
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.cannotSaveReadonly'))
      return
    }
    inspectorRef.value?.flushDraft?.()
    if (!store.applyInspectorDrafts()) {
      setFocusMode(false)
      inspectorExpanded.value = true
      ElMessage.warning(t('workflowDesignerMvp.drafts.resolveBeforeSave'))
      return
    }
    if (jsonPanelRef.value?.flushDraft && !jsonPanelRef.value.flushDraft()) {
      jsonPanelCollapsed.value = false
      ElMessage.warning(t('workflowDesignerJson.finishDraft'))
      return
    }
    if (!runValidation()) {
      errorDrawerVisible.value = true
      return
    }
    if (isNewWorkflow.value) {
      saving.value = true
      try {
        await createNewWorkflow(generation)
      } catch (err) {
        if (generation !== loadGeneration) return
        logRoute('[designer] create failed', { err: String(err) })
        ElMessage.error(t('workflowDesignerMvp.create.failed'))
      } finally {
        if (generation === loadGeneration) saving.value = false
      }
      return
    }
    saving.value = true
    try {
      const savedSnapshot = captureSaveSnapshot()
      const def = graphToDefinition(savedSnapshot)
      // BE WorkflowDefinitionFullUpdateRequest 是 nested:{ definition: SaveRequest, expectedVersion, lockToken }
      // SaveRequest 内含 tenantId / workflowCode / workflowName / workflowType / enabled / nodes / edges
      // expectedVersion 与 lockToken 是顶层(乐观锁 + 锁归属预留)
      const body = {
        definition: {
          tenantId: store.meta.tenantId,
          workflowCode: store.meta.workflowCode,
          workflowName: store.meta.workflowName,
          workflowType: store.meta.workflowType,
          enabled: store.meta.enabled,
          nodes: toWorkflowSaveNodes(def.nodes, def.edges),
          edges: toWorkflowSaveEdges(def.edges),
        },
        expectedVersion: store.meta.version,
      }
      // 此处必非新建态(isNewWorkflow 已早返),workflowId 必为有效 number
      const updated = await workflowDesignerApi.putFull(workflowId.value as number, body)
      if (generation !== loadGeneration) return
      store.setMeta({ version: updated.version })
      store.markClean(savedSnapshot)
      localDraft.clearCurrentDraft()
      ElMessage.success(t('workflowDesignerMvp.saveOk'))
    } catch (err) {
      if (generation !== loadGeneration) return
      const ax = err as { response?: { status?: number; data?: Record<string, unknown> } }
      const status = ax?.response?.status
      if (status === 409) {
        const payload =
          (ax.response?.data?.data as Record<string, unknown>) ?? ax.response?.data ?? {}
        const lockedBy = typeof payload?.lockedBy === 'string' ? payload.lockedBy : ''
        if (lockedBy) {
          await ElMessageBox.alert(
            t('workflowDesignerMvp.lock.editingBy', { who: lockedBy }),
            t('workflowDesignerMvp.lock.conflictTitle'),
            { confirmButtonText: t('common.ok') },
          )
        } else {
          await ElMessageBox.alert(
            t('workflowDesignerMvp.versionConflict'),
            t('workflowDesignerMvp.versionConflictTitle'),
            { confirmButtonText: t('common.ok') },
          )
        }
      } else {
        // 非 409 的保存失败(如 BE 配置期校验拒绝:跨 workflow 嵌套环检测等)此前只 log、无任何
        // 用户提示 —— 用户点保存却"没反应"。改为弹出 BE 返回的具体原因(CommonResponse.message),
        // 取不到再回退通用文案。
        const saveFailedFallback = t('workflowDesignerMvp.saveFailed')
        const saveErrorMessage = userErrorMessage(err, saveFailedFallback)
        ElMessage.error(saveErrorMessage)
        logRoute('[designer] save failed', { status, err: String(err) })
      }
    } finally {
      if (generation === loadGeneration) saving.value = false
    }
  }
</script>

<template>
  <div v-loading="loading" class="workflow-designer">
    <DesignerToolbar
      v-show="!focusMode"
      :saving="saving"
      :can-save="store.editable"
      :layout-direction="layoutDirection"
      :json-panel-open="!jsonPanelCollapsed"
      :inspector-open="inspectorVisible"
      :focus-mode="focusMode"
      :settings-available="!isNewWorkflow"
      @open-schedule="scheduleVisible = true"
      @open-monitoring="monitoringVisible = true"
      @auto-layout="onAutoLayout"
      @undo="onUndo"
      @redo="onRedo"
      @validate="onValidate"
      @save="onSave"
      @open-quick-palette="openQuickPalette"
      @open-template-library="openTemplateLibrary"
      @toggle-layout-direction="toggleLayoutDirection"
      @toggle-json="toggleJsonPanel"
      @toggle-inspector="toggleInspector"
      @focus-node="locateNode"
      @toggle-focus-mode="toggleFocusMode"
    >
      <template #center>
        <div class="workflow-designer__toolbar-meta">
          <Layers :size="14" class="workflow-designer__toolbar-icon" aria-hidden="true" />
          <span class="workflow-designer__toolbar-name">
            {{ store.meta.workflowCode || t('workflowDesignerMvp.untitledWorkflow') }}
          </span>
          <CopyableText
            v-if="store.meta.workflowCode"
            :text="store.meta.workflowCode"
            icon-only
            :copyable="false"
          />
          <i class="workflow-designer__toolbar-sep" aria-hidden="true" />
          <span class="workflow-designer__toolbar-stats">
            {{
              t('workflowDesignerMvp.graphStats', {
                nodes: store.nodes.length,
                edges: store.edges.length,
              })
            }}
          </span>
          <i class="workflow-designer__toolbar-sep" aria-hidden="true" />
          <span class="workflow-designer__toolbar-dir">{{ layoutDirection }}</span>
        </div>
      </template>
    </DesignerToolbar>
    <WorkflowScheduleDialog
      v-model="scheduleVisible"
      :workflow-id="workflowId"
      :tenant-id="store.meta.tenantId"
      :can-edit="canEditSettings"
      @saved="onScheduleSaved"
    />
    <WorkflowMonitoringPolicyDialog
      v-model="monitoringVisible"
      :workflow-id="workflowId ?? undefined"
      :workflow-code="store.meta.workflowCode"
      :can-edit="canEditSettings"
    />
    <div
      v-if="readonlyBanner"
      class="workflow-designer__banner workflow-designer__banner--readonly"
    >
      {{ t('workflowDesignerMvp.lock.readonlyBanner', { who: readonlyBanner.lockedBy }) }}
    </div>
    <div
      v-if="pendingDraft && store.editable"
      class="workflow-designer__banner workflow-designer__banner--draft"
      role="status"
    >
      <span class="workflow-designer__banner-main">
        <History :size="14" class="workflow-designer__banner-icon" aria-hidden="true" />
        <span>
          {{
            t('workflowDesignerMvp.localDraft.banner', {
              time: formatDraftTime(pendingDraft.savedAt),
              nodes: pendingDraft.snapshot.nodes.length,
            })
          }}
        </span>
      </span>
      <span class="workflow-designer__banner-actions">
        <el-button size="small" type="primary" @click="localDraft.restorePendingDraft()">
          {{ t('workflowDesignerMvp.localDraft.restore') }}
        </el-button>
        <el-button size="small" text @click="localDraft.discardPendingDraft()">
          {{ t('workflowDesignerMvp.localDraft.discard') }}
        </el-button>
      </span>
    </div>
    <div
      v-if="errorCount > 0"
      class="workflow-designer__banner workflow-designer__banner--error"
      role="button"
      tabindex="0"
      :aria-label="t('workflowDesignerMvp.errorBannerAria')"
      @click="errorDrawerVisible = true"
      @keydown.enter="errorDrawerVisible = true"
    >
      <span class="workflow-designer__banner-main">
        <CircleAlert :size="14" class="workflow-designer__banner-icon" aria-hidden="true" />
        <span>{{ t('workflowDesignerMvp.errorBanner', { count: errorCount }) }}</span>
      </span>
      <span class="workflow-designer__banner-action">
        <span>{{ t('workflowDesignerMvp.errorBannerAction') }}</span>
        <ChevronRight :size="14" aria-hidden="true" />
      </span>
    </div>
    <div
      class="workflow-designer__body"
      :style="{ '--designer-right-inset': rightPanelInset }"
      :class="{
        'workflow-designer__body--palette-expanded': !paletteCollapsed,
        'workflow-designer__body--inspector-visible': inspectorVisible,
        'workflow-designer__body--focus': focusMode,
      }"
    >
      <JsonSyncPanel
        :key="store.inspectorScope"
        v-show="!jsonPanelCollapsed"
        ref="jsonPanelRef"
        v-model:collapsed="jsonPanelCollapsed"
        class="workflow-designer__json-overlay"
        :readonly="!store.editable"
      />
      <NodePalette :collapsed="paletteCollapsed" @toggle="togglePalette" @add="onPaletteAdd" />
      <section class="workflow-designer__canvas-shell">
        <div v-if="focusMode" class="workflow-designer__focus-bar button-row--gap" role="toolbar">
          <span class="workflow-designer__focus-title">
            {{ store.meta.workflowCode || t('workflowDesignerMvp.untitledWorkflow') }}
          </span>
          <i class="workflow-designer__toolbar-sep" aria-hidden="true" />
          <el-tooltip
            :content="t('workflowDesignerSpike.actionUndo')"
            placement="bottom"
            :trigger-keys="[]"
          >
            <span class="workflow-designer__focus-trigger">
              <el-button
                text
                circle
                size="small"
                :icon="Undo2"
                :disabled="!store.editable || !store.canUndo"
                :aria-label="t('workflowDesignerSpike.actionUndo')"
                @click="onUndo"
              />
            </span>
          </el-tooltip>
          <el-tooltip
            :content="t('workflowDesignerSpike.actionRedo')"
            placement="bottom"
            :trigger-keys="[]"
          >
            <span class="workflow-designer__focus-trigger">
              <el-button
                text
                circle
                size="small"
                :icon="Redo2"
                :disabled="!store.editable || !store.canRedo"
                :aria-label="t('workflowDesignerSpike.actionRedo')"
                @click="onRedo"
              />
            </span>
          </el-tooltip>
          <el-tooltip
            :content="t('workflowDesignerSpike.actionAutoLayout')"
            placement="bottom"
            :trigger-keys="[]"
          >
            <span class="workflow-designer__focus-trigger">
              <el-button
                text
                circle
                size="small"
                :icon="WandSparkles"
                :disabled="!store.editable"
                :aria-label="t('workflowDesignerSpike.actionAutoLayout')"
                @click="onAutoLayout"
              />
            </span>
          </el-tooltip>
          <i class="workflow-designer__toolbar-sep" aria-hidden="true" />
          <el-button
            type="primary"
            size="small"
            class="workflow-designer__focus-save"
            :icon="Save"
            :loading="saving"
            :disabled="!store.editable"
            @click="onSave"
          >
            {{ t('workflowDesignerSpike.actionSave') }}
            <span v-if="store.dirty" class="workflow-designer__focus-dirty" aria-hidden="true" />
          </el-button>
          <el-button
            text
            size="small"
            class="workflow-designer__focus-exit"
            :icon="Shrink"
            @click="setFocusMode(false)"
          >
            <span>{{ t('workflowDesignerMvp.layout.exitFocusMode') }}</span>
            <kbd class="workflow-designer__focus-kbd">Esc</kbd>
          </el-button>
        </div>
        <DagCanvas
          ref="canvasRef"
          :layout-direction="layoutDirection"
          :focus-mode="focusMode"
          @double-click-element="focusMode && openInspectorInFocus()"
        />
        <div v-if="store.nodes.length === 0" class="workflow-designer__empty-canvas">
          <div class="workflow-designer__empty-title">
            {{ t('workflowDesignerMvp.canvasEmptyTitle') }}
          </div>
          <div class="workflow-designer__empty-desc">
            {{ t('workflowDesignerMvp.canvasEmptyDesc') }}
          </div>
          <div class="workflow-designer__empty-actions">
            <el-button
              type="primary"
              :icon="Play"
              :disabled="!store.editable"
              @click="onPaletteAdd('START')"
            >
              {{ t('workflowDesignerMvp.canvasEmptyAddStart') }}
            </el-button>
            <el-button :icon="LayoutTemplate" @click="openTemplateLibrary">
              {{ t('workflowDesignerMvp.canvasEmptyUseTemplate') }}
            </el-button>
          </div>
        </div>
      </section>
      <NodeInspector
        v-if="inspectorVisible"
        :key="store.inspectorScope"
        ref="inspectorRef"
        @close="inspectorExpanded = false"
        @topology-changed="onTopologyChanged"
      />
    </div>

    <DetailDrawer
      v-model:visible="errorDrawerVisible"
      :title="t('workflowDesignerMvp.errorDrawerTitle')"
      size="420px"
    >
      <ul class="error-list">
        <li
          v-for="(e, idx) in store.validationErrors"
          :key="idx"
          class="error-list__item"
          :class="{ 'error-list__item--locatable': !!e.nodeId || !!e.edgeId }"
          :role="e.nodeId || e.edgeId ? 'button' : undefined"
          :tabindex="e.nodeId || e.edgeId ? 0 : undefined"
          @click="e.nodeId ? locateNode(e.nodeId) : e.edgeId && locateEdge(e.edgeId)"
          @keydown.enter="e.nodeId ? locateNode(e.nodeId) : e.edgeId && locateEdge(e.edgeId)"
        >
          <div class="error-list__body">
            <div v-if="errorTargetOf(e)" class="error-list__head">
              <span class="error-list__node">{{ errorTargetOf(e)?.label }}</span>
              <span v-if="errorTargetOf(e)?.code" class="error-list__code">
                {{ errorTargetOf(e)?.code }}
              </span>
            </div>
            <div class="error-list__msg">{{ localizeError(e) }}</div>
          </div>
          <ChevronRight
            v-if="e.nodeId || e.edgeId"
            :size="14"
            class="error-list__chevron"
            aria-hidden="true"
          />
        </li>
      </ul>
    </DetailDrawer>

    <QuickPalette
      v-model:visible="quickPaletteVisible"
      :center-x="canvasCenter.x"
      :center-y="canvasCenter.y"
      :layout-direction="layoutDirection"
      @created="onQuickPaletteCreated"
    />
    <TemplateLibrary
      v-model:visible="templateLibraryVisible"
      :has-unsaved-changes="hasUnsavedChanges"
      :get-overwrite-state="getOverwriteState"
      @applied="onTopologyChanged"
    />
  </div>
</template>

<style scoped src="./WorkflowDesigner.css"></style>
