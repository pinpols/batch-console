import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { useAppStore } from '@/stores/app'

const WIDE_SCREEN_MIN_WIDTH = 1366

function readStoredBoolean(key: string): boolean | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(key)
    if (raw === 'true') return true
    if (raw === 'false') return false
    return null
  } catch {
    return null
  }
}

function writeStoredBoolean(key: string, value: boolean) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // 隐私模式或存储受限时忽略持久化，不影响当前会话交互
  }
}

function isWideViewport(): boolean {
  if (typeof window === 'undefined') return true
  return window.innerWidth >= WIDE_SCREEN_MIN_WIDTH
}

/**
 * 工作流编排设计器布局与专注模式状态机：
 * - 默认展开左侧节点库（记忆用户手动偏好），右侧属性与代码面板默认收起、互不重叠；
 * - 宽屏（≥1366px）支持节点库与属性面板并存，窄屏自动互斥以保画布视野；
 * - 专注模式联动全局 `app.focusMode` 隐藏控制台顶栏/侧栏/AI 悬浮球，退出或离开页面时完整还原；
 * - 右下角停靠坞避让右侧面板或常规态 AI 助手悬浮球（72px），彻底消除重叠遮挡。
 */
export function useDesignerLayout(options: {
  selectedElementKey: Ref<string>
  onFitViewport: () => void
}) {
  const { selectedElementKey, onFitViewport } = options
  const appStore = useAppStore()

  const storedPalette = readStoredBoolean(STORAGE_KEYS.designerPaletteCollapsed)
  const paletteCollapsed = ref(storedPalette ?? false)
  const jsonPanelCollapsed = ref(true)
  const inspectorExpanded = ref(false)
  const focusMode = ref(false)

  // 记录进入专注模式前的面板状态，退出时精准还原
  let preFocusPaletteCollapsed = paletteCollapsed.value

  const inspectorVisible = computed(() => inspectorExpanded.value)

  /** 右侧面板展开时避让对应宽度；无右侧面板且非专注态时预留 72px 避让右下角 AI 悬浮球 */
  const rightPanelInset = computed(() => {
    if (!jsonPanelCollapsed.value) return '474px'
    if (inspectorVisible.value) return '354px'
    if (focusMode.value) return '0px'
    return '72px'
  })

  watch(selectedElementKey, (key) => {
    if (key.length > 0) {
      if (!focusMode.value) {
        jsonPanelCollapsed.value = true
        inspectorExpanded.value = true
      }
      if (!isWideViewport()) {
        paletteCollapsed.value = true
      }
    } else {
      inspectorExpanded.value = false
    }
  })

  function togglePalette() {
    paletteCollapsed.value = !paletteCollapsed.value
    writeStoredBoolean(STORAGE_KEYS.designerPaletteCollapsed, paletteCollapsed.value)
    if (!paletteCollapsed.value && !isWideViewport()) {
      inspectorExpanded.value = false
    }
  }

  function toggleInspector() {
    inspectorExpanded.value = !inspectorExpanded.value
    if (inspectorExpanded.value) {
      jsonPanelCollapsed.value = true
      if (!isWideViewport()) {
        paletteCollapsed.value = true
      }
    }
  }

  function openInspector() {
    jsonPanelCollapsed.value = true
    if (!isWideViewport()) {
      paletteCollapsed.value = true
    }
    inspectorExpanded.value = true
  }

  /** 专注模式下双击节点/连线临时唤出属性面板，不退出专注画布 */
  function openInspectorInFocus() {
    jsonPanelCollapsed.value = true
    inspectorExpanded.value = true
  }

  function toggleJsonPanel() {
    jsonPanelCollapsed.value = !jsonPanelCollapsed.value
    if (!jsonPanelCollapsed.value) {
      inspectorExpanded.value = false
    }
  }

  function setFocusMode(next: boolean) {
    if (focusMode.value === next) return
    focusMode.value = next
    if (next) {
      preFocusPaletteCollapsed = paletteCollapsed.value
      jsonPanelCollapsed.value = true
      paletteCollapsed.value = true
      inspectorExpanded.value = false
      if (!appStore.focusMode) {
        appStore.setFocusMode(true)
      }
    } else {
      paletteCollapsed.value = preFocusPaletteCollapsed
      inspectorExpanded.value = selectedElementKey.value.length > 0
      if (appStore.focusMode) {
        appStore.setFocusMode(false)
      }
    }
    void nextTick(onFitViewport)
  }

  function toggleFocusMode() {
    setFocusMode(!focusMode.value)
  }

  // 与全局顶栏全屏按钮双向同步，避免设计器工具栏再放一个重复入口
  watch(
    () => appStore.focusMode,
    (next) => {
      if (next !== focusMode.value) {
        setFocusMode(next)
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (focusMode.value) {
      appStore.setFocusMode(false)
    }
  })

  return {
    paletteCollapsed,
    jsonPanelCollapsed,
    inspectorExpanded,
    inspectorVisible,
    focusMode,
    rightPanelInset,
    togglePalette,
    toggleInspector,
    openInspector,
    openInspectorInFocus,
    toggleJsonPanel,
    setFocusMode,
    toggleFocusMode,
  }
}
