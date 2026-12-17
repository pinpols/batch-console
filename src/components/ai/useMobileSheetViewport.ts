import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { ROUTE_PATHS } from '@/constants/routes'

const MENTIONABLE_NAMES = new Set([
  'job-definition-list',
  'job-definition-detail',
  'approvals',
  'm-approvals',
  'file-template-list',
  'scheduler-snapshot',
  'my-workers',
])
const MENTIONABLE_PREFIXES = ['/files/templates', '/workers', '/governance/queues']

/** 判断当前路由是否允许在 AI 助手中直接引用页面上下文。 */
export function isAiMentionableRoute(
  name: unknown,
  path: string | undefined,
  hasScene: boolean,
): boolean {
  const routeName = typeof name === 'string' ? name : ''
  const routePath = path ?? ''
  if (
    MENTIONABLE_NAMES.has(routeName) ||
    routePath === '/approvals' ||
    routePath === ROUTE_PATHS.schedulerSnapshot
  ) {
    return true
  }
  return MENTIONABLE_PREFIXES.some((prefix) => routePath.startsWith(prefix)) || hasScene
}

/** 移动端弹起软键盘时跟随 visualViewport 收缩抽屉高度，确保底部输入栏始终贴紧键盘上方。 */
export function useMobileSheetViewport(isActive: () => boolean) {
  const visualViewportHeight: Ref<number | null> = ref(null)

  const mobileSheetSize = computed(() => {
    if (visualViewportHeight.value && visualViewportHeight.value > 240) {
      return `${Math.round(visualViewportHeight.value * 0.94)}px`
    }
    return '92dvh'
  })

  function syncVisualViewport() {
    if (typeof window === 'undefined' || !window.visualViewport) return
    visualViewportHeight.value = window.visualViewport.height
  }

  watch(isActive, (active) => {
    if (typeof window === 'undefined' || !window.visualViewport) return
    if (active) {
      syncVisualViewport()
      window.visualViewport.addEventListener('resize', syncVisualViewport)
    } else {
      window.visualViewport.removeEventListener('resize', syncVisualViewport)
      visualViewportHeight.value = null
    }
  })

  onBeforeUnmount(() => {
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.removeEventListener('resize', syncVisualViewport)
    }
  })

  return { visualViewportHeight, mobileSheetSize }
}
