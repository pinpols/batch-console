import { STORAGE_KEYS } from './storageKeys'

/**
 * 个性化偏好作用域登记。
 *
 * 浏览器展示偏好（主题、语言、密度、时区、键盘、侧栏、页面布局）按浏览器共享，
 * 跨账号/租户保留；已保存筛选含业务过滤条件，按租户 + 用户 + 页面隔离，不随展示重置清空。
 */
export const DISPLAY_PREFERENCE_STORAGE_KEYS: readonly string[] = [
  STORAGE_KEYS.theme,
  STORAGE_KEYS.themeAccent,
  STORAGE_KEYS.contentDensity,
  STORAGE_KEYS.displayTimezone,
  STORAGE_KEYS.locale,
  STORAGE_KEYS.sidebarCollapsed,
  STORAGE_KEYS.sidebarOpenGroups,
  STORAGE_KEYS.focusMode,
  STORAGE_KEYS.keyboardSingleCharShortcuts,
  STORAGE_KEYS.keyboardHoldPeek,
  STORAGE_KEYS.festiveAtmosphere,
  STORAGE_KEYS.festiveTint,
  STORAGE_KEYS.festiveGreeted,
  STORAGE_KEYS.fontFamily,
  STORAGE_KEYS.fontScale,
  STORAGE_KEYS.sidebarDefault,
  STORAGE_KEYS.tenantPlacementViewMode,
  STORAGE_KEYS.workflowRunDagCollapsed,
  STORAGE_KEYS.jsonPreviewViewMode,
  STORAGE_KEYS.executionLogAutoPoll,
  STORAGE_KEYS.jobInstanceAutoRefresh,
  STORAGE_KEYS.workflowRunAutoRefresh,
  STORAGE_KEYS.jobWizardRailCollapsed,
  STORAGE_KEYS.designerPaletteCollapsed,
  STORAGE_KEYS.designerMinimapOpen,
]

/** 表格页大小、列显隐与列宽为浏览器展示偏好，使用前缀批量登记。 */
export const DISPLAY_PREFERENCE_STORAGE_PREFIXES: readonly string[] = [
  STORAGE_KEYS.proTablePageSizePrefix,
  STORAGE_KEYS.proTableColumnsPrefix,
  STORAGE_KEYS.proTableColumnWidthsPrefix,
]
