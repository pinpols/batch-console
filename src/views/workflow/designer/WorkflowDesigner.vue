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
  import { designerJobNames } from './nodeDisplay'
  import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { ChevronLeft, Files, Layers, PanelRightOpen, Play } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useDesignerStore } from './store/useDesignerStore'
  import type { DesignerNodeType, DesignerSnapshot } from './types'
  import { graphToDefinition } from './codec/graphToDefinition'
  import { definitionToGraph } from './codec/definitionToGraph'
  import { toWorkflowSaveEdges, toWorkflowSaveNodes } from './codec/workflowSaveMapper'
  import { validateDag } from './validators/dagValidators'
  import { workflowDesignerApi } from '@/api/workflowDesigner'
  import { workflowApi } from '@/api/workflow'
  import { useLockManager } from '@/composables/useLockManager'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { logRoute } from '@/utils/logger'
  import { userErrorMessage } from '@/utils/userErrorMessage'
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

  /** 路由离开会销毁当前画布；用户取消时保留草稿、编辑锁和续租。 */
  async function confirmCanvasDiscard(): Promise<boolean> {
    if (!hasUnsavedChanges()) return true
    try {
      await ElMessageBox.confirm(t('dirtyForm.confirmMessage'), t('dirtyForm.confirmTitle'), {
        type: 'warning',
        confirmButtonText: t('dirtyForm.confirmDiscard'),
        cancelButtonText: t('dirtyForm.cancelDiscard'),
      })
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
    canvasRef.value?.focusNode(nodeId)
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
  const readonlyBanner = computed(() => {
    const lock = store.lock
    return lock && !lock.isMine && lock.lockedBy ? lock : null
  })

  // Polish 阶段:Ctrl+K 节点 palette / 模板库 / dagre 布局方向开关
  const quickPaletteVisible = ref(false)
  const templateLibraryVisible = ref(false)
  const layoutDirection = ref<'TB' | 'LR'>('LR')
  const canvasCenter = ref<{ x: number; y: number }>({ x: 320, y: 200 })
  const jsonPanelCollapsed = ref(true)
  const paletteCollapsed = ref(true)
  const statusCollapsed = ref(false)
  const inspectorExpanded = ref(false)
  const focusMode = ref(false)

  const statusSummaryTooltip = computed(() => {
    const title = store.meta.workflowCode || t('workflowDesignerMvp.untitledWorkflow')
    const stats = t('workflowDesignerMvp.graphStats', {
      nodes: store.nodes.length,
      edges: store.edges.length,
    })
    return `${title} · ${stats} · ${layoutDirection.value}`
  })

  const selectedElementKey = computed(() => Array.from(store.selectedIds).sort().join('|'))
  const inspectorVisible = computed(() => inspectorExpanded.value)
  /** 右侧属性面板或代码面板展开时，通知画布右下角缩略图停靠坞平滑左移避让 */
  const rightPanelInset = computed(() => {
    if (!jsonPanelCollapsed.value) return '474px'
    if (inspectorVisible.value) return '354px'
    return '0px'
  })

  watch(selectedElementKey, (key) => {
    inspectorExpanded.value = key.length > 0 && !focusMode.value
    if (key.length > 0) paletteCollapsed.value = true
  })

  function toggleJsonPanel() {
    jsonPanelCollapsed.value = !jsonPanelCollapsed.value
  }

  function toggleFocusMode() {
    focusMode.value = !focusMode.value
    if (focusMode.value) {
      jsonPanelCollapsed.value = true
      paletteCollapsed.value = true
      inspectorExpanded.value = false
    } else inspectorExpanded.value = selectedElementKey.value.length > 0
    nextTick(() => canvasRef.value?.fitToViewport())
  }

  function togglePalette() {
    paletteCollapsed.value = !paletteCollapsed.value
    if (!paletteCollapsed.value) inspectorExpanded.value = false
  }

  function openInspector() {
    paletteCollapsed.value = true
    inspectorExpanded.value = true
  }

  /** 从画布读取当前视口中心(画布逻辑坐标),graph 未就绪时保持上次值。 */
  function refreshCanvasCenter() {
    const c = canvasRef.value?.getViewportCenter()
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
    canvasRef.value?.autoLayout(layoutDirection.value, false)
    ElMessage.success(t('workflowDesignerMvp.autoConnect.connected'))
  }

  async function onTopologyChanged() {
    await nextTick()
    canvasRef.value?.autoLayout(layoutDirection.value, false)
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
    canvasRef.value?.autoLayout(layoutDirection.value, false)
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
    canvasRef.value?.autoLayout(layoutDirection.value)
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
      logRoute('[designer] mounted (new)', { tenantId: tenantStore.tenantId })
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
      // 反序列化 BE detail → designer snapshot。BE 的 ConsoleWorkflowNodeResponse
      // 字段名(relatedJobCode / nodeParams JSON 等)与设计书的
      // attrs key(jobCode 等)之间走显式映射 + attrs 透传保底。
      const defJson = {
        nodes: (detail.nodes ?? []).map((n) => {
          const raw = n as unknown as Record<string, unknown>
          const nodeParamsRaw = typeof raw.nodeParams === 'string' ? raw.nodeParams : ''
          let parsedParams: Record<string, unknown> = {}
          if (nodeParamsRaw) {
            try {
              const obj = JSON.parse(nodeParamsRaw)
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
          const raw = e as unknown as Record<string, unknown>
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
      canvasRef.value?.autoLayout(layoutDirection.value, false)
      store.markClean()
      canvasRef.value?.fitToViewport()
      await lockMgr.acquire(id, tenantId)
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

  onMounted(() => {
    window.addEventListener('keydown', onGlobalKeyDown)
    window.addEventListener('compositionstart', onCompositionStart, true)
    window.addEventListener('compositionend', onCompositionEnd, true)
  })
  onBeforeUnmount(() => {
    loadGeneration += 1
    window.removeEventListener('keydown', onGlobalKeyDown)
    window.removeEventListener('compositionstart', onCompositionStart, true)
    window.removeEventListener('compositionend', onCompositionEnd, true)
  })

  function onAutoLayout() {
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    canvasRef.value?.autoLayout(layoutDirection.value)
  }

  async function onUndo() {
    store.undo()
    await nextTick()
    canvasRef.value?.fitToViewport()
  }

  async function onRedo() {
    store.redo()
    await nextTick()
    canvasRef.value?.fitToViewport()
  }

  /**
   * 全局键盘快捷键(Polish 阶段)。
   * - Ctrl+K / Cmd+K → 打开 QuickPalette(拦截浏览器默认 chrome search)
   * - Ctrl+S / Cmd+S → 触发保存(prevent 浏览器原生保存对话框)
   * - Ctrl+A / Cmd+A → 全选所有节点(画布上下文)
   * - Ctrl+D / Cmd+D → 复制选中节点(右下偏移 40px)
   *
   * 注:Ctrl+Z/Y 由 DagCanvas 内部处理(画布编辑上下文),保持兼容。
   */
  function onGlobalKeyDown(ev: KeyboardEvent) {
    const meta = ev.ctrlKey || ev.metaKey
    if (!meta) return
    const key = ev.key.toLowerCase()
    const tag = (ev.target as HTMLElement | null)?.tagName ?? ''
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA'
    if (key === 'k') {
      ev.preventDefault()
      openQuickPalette()
      return
    }
    if (key === 's') {
      ev.preventDefault()
      if (ev.isComposing) {
        ElMessage.warning(t('workflowDesignerMvp.finishComposition'))
        return
      }
      void onSave()
      return
    }
    if (key === 'a' && !inInput) {
      ev.preventDefault()
      store.setSelection(store.nodes.map((n) => n.id))
      return
    }
    if (key === 'd' && !inInput) {
      ev.preventDefault()
      duplicateSelection()
    }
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
    for (const id of ids) {
      const n = store.nodes.find((nn) => nn.id === id)
      if (!n) continue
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
  const scheduleVisible = ref(false)
  const monitoringVisible = ref(false)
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
      nodes: toWorkflowSaveNodes(def.nodes),
      edges: toWorkflowSaveEdges(def.edges),
    }
    const created = await workflowApi.create(body)
    if (generation !== loadGeneration) return false
    store.setMeta({ id: created.id, version: created.version, workflowCode, workflowName })
    createdWorkflowId = created.id
    store.markClean(savedSnapshot)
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
      inspectorExpanded.value = true
      paletteCollapsed.value = true
      focusMode.value = false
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
          nodes: toWorkflowSaveNodes(def.nodes),
          edges: toWorkflowSaveEdges(def.edges),
        },
        expectedVersion: store.meta.version,
      }
      // 此处必非新建态(isNewWorkflow 已早返),workflowId 必为有效 number
      const updated = await workflowDesignerApi.putFull(workflowId.value as number, body)
      if (generation !== loadGeneration) return
      store.setMeta({ version: updated.version })
      store.markClean(savedSnapshot)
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
      :saving="saving"
      :can-save="store.editable"
      :layout-direction="layoutDirection"
      :json-panel-open="!jsonPanelCollapsed"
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
      @focus-node="locateNode"
      @toggle-focus-mode="toggleFocusMode"
    />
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
      v-if="errorCount > 0"
      class="workflow-designer__banner workflow-designer__banner--error"
      role="button"
      tabindex="0"
      :aria-label="t('workflowDesignerMvp.errorBannerAria')"
      @click="errorDrawerVisible = true"
      @keydown.enter="errorDrawerVisible = true"
    >
      {{ t('workflowDesignerMvp.errorBanner', { count: errorCount }) }}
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
        <div
          class="workflow-designer__canvas-status"
          :class="{ 'workflow-designer__canvas-status--collapsed': statusCollapsed }"
        >
          <el-tooltip
            :disabled="!statusCollapsed"
            :content="statusSummaryTooltip"
            placement="right"
          >
            <button
              type="button"
              class="workflow-designer__status-toggle"
              :aria-expanded="!statusCollapsed"
              :aria-label="statusSummaryTooltip"
              @click="statusCollapsed = !statusCollapsed"
            >
              <Layers :size="14" aria-hidden="true" />
            </button>
          </el-tooltip>
          <template v-if="!statusCollapsed">
            <span class="workflow-designer__status-name">
              {{ store.meta.workflowCode || t('workflowDesignerMvp.untitledWorkflow') }}
            </span>
            <CopyableText
              v-if="store.meta.workflowCode"
              :text="store.meta.workflowCode"
              icon-only
              :copyable="false"
            />
            <i class="workflow-designer__status-sep" aria-hidden="true" />
            <span class="workflow-designer__status-stats">
              {{
                t('workflowDesignerMvp.graphStats', {
                  nodes: store.nodes.length,
                  edges: store.edges.length,
                })
              }}
            </span>
            <i class="workflow-designer__status-sep" aria-hidden="true" />
            <span class="workflow-designer__status-dir">{{ layoutDirection }}</span>
            <button
              type="button"
              class="workflow-designer__status-collapse"
              :aria-label="statusSummaryTooltip"
              @click="statusCollapsed = true"
            >
              <ChevronLeft :size="13" aria-hidden="true" />
            </button>
          </template>
        </div>
        <DagCanvas ref="canvasRef" :layout-direction="layoutDirection" :focus-mode="focusMode" />
        <el-tooltip
          v-if="!inspectorVisible"
          :content="t('workflowDesignerMvp.layout.openInspector')"
          placement="left"
        >
          <el-button
            class="workflow-designer__open-inspector"
            circle
            :icon="PanelRightOpen"
            :aria-label="t('workflowDesignerMvp.layout.openInspector')"
            @click="openInspector"
          />
        </el-tooltip>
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
            <el-button :icon="Files" @click="openTemplateLibrary">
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
          <span v-if="e.nodeId" class="error-list__node">[{{ e.nodeId }}]</span>
          <span v-else-if="e.edgeId" class="error-list__node">[{{ e.edgeId }}]</span>
          {{ localizeError(e) }}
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

<style scoped>
  .workflow-designer {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
    background: var(--color-bg-canvas);
  }
  .workflow-designer__body {
    --designer-palette-width: 48px;
    --designer-inspector-width: 340px;

    position: relative;
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    padding: 0;
    overflow: hidden;
  }
  .workflow-designer__json-overlay {
    position: absolute;
    top: 14px;
    right: 14px;
    bottom: 14px;
    z-index: 7;
    width: min(460px, calc(100% - 28px));
    border: 1px solid var(--color-border);
    border-radius: 14px;
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
    overflow-y: auto;
  }
  .workflow-designer__body--palette-expanded {
    --designer-palette-width: 184px;
  }
  .workflow-designer__body > :deep(.node-palette) {
    position: absolute;
    left: 14px;
    top: 62px;
    z-index: 5;
    width: var(--designer-palette-width);
    max-height: calc(100% - 132px);
    overflow-y: auto;
    border-radius: 14px;
    background: color-mix(in srgb, var(--color-bg-card) 90%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
    transition: width 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .workflow-designer__canvas-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border: none;
    border-radius: 0;
    /* 现代无限画布点阵网格背景（明暗双主题自适应） */
    background-color: var(--color-bg-canvas);
    background-image: radial-gradient(
      circle,
      color-mix(in srgb, var(--color-border-strong) 48%, transparent) 1.1px,
      transparent 1.1px
    );
    background-size: 20px 20px;
  }
  .workflow-designer__body > :deep(.node-inspector) {
    position: absolute;
    top: 14px;
    right: 14px;
    bottom: 14px;
    z-index: 6;
    width: var(--designer-inspector-width);
    max-width: calc(100% - 28px);
    border-radius: 14px;
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
  }
  .workflow-designer__canvas-status {
    position: absolute;
    top: 14px;
    left: 14px;
    z-index: 4;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: calc(100% - 76px);
    height: 36px;
    padding: 4px 6px 4px 4px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-bg-card) 92%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
    color: var(--color-text-secondary);
    font-size: 12px;
    transition:
      padding 0.18s ease,
      gap 0.18s ease,
      box-shadow 0.18s ease;
  }
  .workflow-designer__canvas-status--collapsed {
    gap: 0;
    padding: 3px;
  }
  .workflow-designer__status-toggle {
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      transform 0.14s ease;
  }
  .workflow-designer__status-toggle:hover {
    background: color-mix(in srgb, var(--color-primary) 20%, transparent);
    transform: scale(1.04);
  }
  .workflow-designer__status-name {
    min-width: 0;
    max-width: 200px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 650;
    color: var(--color-text-primary);
  }
  .workflow-designer__status-sep {
    width: 1px;
    height: 12px;
    background: var(--color-border-light);
    flex-shrink: 0;
  }
  .workflow-designer__status-stats {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }
  .workflow-designer__status-dir {
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .workflow-designer__status-collapse {
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-tertiary);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition:
      background-color 0.12s ease,
      color 0.12s ease;
  }
  .workflow-designer__status-collapse:hover {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }
  .workflow-designer__open-inspector {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 4;
    box-shadow: var(--shadow-sm);
  }
  .workflow-designer__empty-canvas {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: 2;
    width: min(360px, calc(100% - 48px));
    padding: 24px;
    border: 1px dashed var(--color-border);
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-bg-card) 97%, transparent);
    box-shadow: var(--shadow-pop);
    text-align: center;
    transform: translate(-50%, -50%);
  }
  .workflow-designer__empty-title {
    font-size: 15px;
    font-weight: 650;
    color: var(--color-text-primary);
  }
  .workflow-designer__empty-desc {
    margin-top: 6px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }
  .workflow-designer__empty-actions {
    display: flex;
    justify-content: center;
    gap: 8px;
    margin-top: 14px;
  }
  .workflow-designer__banner {
    padding: 8px 16px;
    font-size: 12px;
    border-bottom: 1px solid var(--color-border-light);
    cursor: pointer;
  }
  .workflow-designer__banner--readonly {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
    cursor: default;
  }
  .workflow-designer__banner--error {
    background: var(--el-color-danger-light-9);
    color: var(--color-danger);
  }
  .error-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .error-list__item {
    padding: 8px 16px;
    border-bottom: 1px solid var(--color-border-light);
    font-size: 12px;
    color: var(--color-text-primary);
  }
  .error-list__item--locatable {
    cursor: pointer;
  }
  .error-list__item--locatable:hover {
    background: var(--color-bg-subtle);
  }
  .error-list__node {
    color: var(--color-danger);
    margin-right: 4px;
    font-family: monospace;
  }

  @media (max-width: 1100px) {
    .workflow-designer__body--palette-expanded {
      --designer-palette-width: 152px;
    }
    .workflow-designer__body--inspector-visible {
      --designer-inspector-width: 260px;
    }
  }

  @media (max-width: 760px) {
    .workflow-designer {
      min-height: calc(100vh - 48px);
    }

    .workflow-designer__body {
      overflow: auto;
    }
    .workflow-designer__body--palette-expanded {
      --designer-palette-width: 128px;
    }
    .workflow-designer__body--inspector-visible {
      --designer-inspector-width: 240px;
    }
  }
</style>
