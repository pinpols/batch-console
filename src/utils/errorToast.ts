import { ElMessage } from 'element-plus'
import { defineComponent, h, reactive } from 'vue'
import { i18n } from '@/locales'

type ErrorToastOptions = {
  /** 加粗显示的简短标题 */
  title: string
  /** 主要消息内容 */
  message: string
  /** 用于后端关联查询的可选 traceId/requestId */
  traceId?: string
  /** 显示在消息下方的可选后续操作建议 */
  suggestion?: string
  /** 提示显示时长（毫秒），默认值根据是否存在 traceId 决定 */
  duration?: number
}

interface ActiveErrorState {
  title: string
  message: string
  suggestion: string
  traceId: string
  count: number
  copied: boolean
  expanded: boolean
}

interface ActiveErrorEntry {
  key: string
  state: ActiveErrorState
  close: () => void
}

/** 同屏最多同时展示 3 张不同报错卡片，避免并发接口异常铺满视口 */
const MAX_ACTIVE_ERROR_TOASTS = 3

const activeErrorToasts = new Map<string, ActiveErrorEntry>()

async function copyText(text: string) {
  if (!text) return false
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success(i18n.global.t('errorToast.copySuccess'))
      return true
    } catch {
      // Clipboard API 不可用时继续尝试兼容方案。
    }
  }

  let el: HTMLTextAreaElement | undefined
  try {
    el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', 'true')
    el.style.position = 'fixed'
    el.style.left = '-9999px'
    document.body.appendChild(el)
    el.select()
    if (document.execCommand('copy')) {
      ElMessage.success(i18n.global.t('errorToast.copySuccess'))
      return true
    }
  } catch {
    // 统一在下方给出复制失败反馈。
  } finally {
    el?.remove()
  }
  ElMessage.error(i18n.global.t('errorToast.copyFailed'))
  return false
}

/** 超过该长度的报错正文默认折叠，提供展开/收起按钮避免弹窗遮挡顶部区域 */
const LONG_MESSAGE_THRESHOLD = 180

function buildErrorToastBody(state: ActiveErrorState) {
  const titleEl = h('span', { class: 'error-toast__title' }, state.title)
  const countBadge =
    state.count > 1
      ? h(
          'span',
          {
            key: `count-${state.count}`,
            class: 'error-toast__count',
            'aria-label': `×${state.count}`,
          },
          `×${state.count}`,
        )
      : null
  const head = h('div', { class: 'error-toast__head' }, [titleEl, countBadge].filter(Boolean))
  const isLongMessage = state.message.length > LONG_MESSAGE_THRESHOLD
  const message = h(
    'div',
    {
      class:
        isLongMessage && !state.expanded
          ? 'error-toast__message is-clamped'
          : 'error-toast__message',
    },
    state.message,
  )
  const expandToggle = isLongMessage
    ? h(
        'button',
        {
          type: 'button',
          class: 'error-toast__expand',
          'aria-expanded': state.expanded,
          onClick: () => {
            state.expanded = !state.expanded
          },
        },
        state.expanded ? i18n.global.t('errorToast.collapse') : i18n.global.t('errorToast.expand'),
      )
    : null
  const suggestion = state.suggestion
    ? h('div', { class: 'error-toast__suggestion' }, state.suggestion)
    : null

  let traceContent = null
  if (state.traceId) {
    const trace = state.traceId
    const handleCopy = async () => {
      const ok = await copyText(trace)
      if (ok) {
        state.copied = true
        setTimeout(() => {
          state.copied = false
        }, 1600)
      }
      return ok
    }
    const traceLabel = h(
      'span',
      { class: 'error-toast__trace-label' },
      i18n.global.t('common.trace'),
    )
    const traceCodeTitle = i18n.global.t('errorToast.copyTraceTitle')
    const traceCode = h(
      'code',
      {
        class: state.copied ? 'error-toast__trace-code is-copied' : 'error-toast__trace-code',
        title: traceCodeTitle,
        onClick: handleCopy,
      },
      trace,
    )
    const copyButtonLabel = state.copied
      ? i18n.global.t('common.copied')
      : i18n.global.t('common.copy')
    const traceCopyButton = h(
      'button',
      {
        type: 'button',
        class: state.copied ? 'error-toast__trace-copy is-copied' : 'error-toast__trace-copy',
        onClick: handleCopy,
      },
      copyButtonLabel,
    )
    traceContent = h('div', { class: 'error-toast__trace' }, [
      traceLabel,
      traceCode,
      traceCopyButton,
    ])
  }

  return h(
    'div',
    { class: 'error-toast' },
    [head, message, expandToggle, suggestion, traceContent].filter(Boolean),
  )
}

const ErrorToastView = defineComponent({
  name: 'ErrorToastView',
  props: {
    state: {
      type: Object as () => ActiveErrorState,
      required: true,
    },
  },
  setup(props) {
    return () => buildErrorToastBody(props.state)
  },
})

/** 仅供单测清理活跃报错池 */
export function resetErrorToastQueue(): void {
  activeErrorToasts.clear()
}

export function showErrorToast(opts: ErrorToastOptions) {
  const trace = opts.traceId?.trim() ?? ''
  const suggestion = opts.suggestion?.trim() ?? ''
  const duration = opts.duration ?? (trace ? 6500 : 4000)
  const dedupKey = `${opts.title}\0${opts.message}`

  // 相同标题与正文的报错仍在屏幕上时，原地递增 ×N 计数并刷新最新 traceId，不重复堆叠
  const existing = activeErrorToasts.get(dedupKey)
  if (existing) {
    existing.state.count += 1
    if (trace) existing.state.traceId = trace
    if (suggestion) existing.state.suggestion = suggestion
    return
  }

  // 超出同屏上限时，优先关闭最早一条报错卡片
  while (activeErrorToasts.size >= MAX_ACTIVE_ERROR_TOASTS) {
    const oldest = activeErrorToasts.values().next().value
    if (!oldest) break
    activeErrorToasts.delete(oldest.key)
    oldest.close()
  }

  const state = reactive<ActiveErrorState>({
    title: opts.title,
    message: opts.message,
    suggestion,
    traceId: trace,
    count: 1,
    copied: false,
    expanded: false,
  })

  // 直接渲染静态树以兼容无挂载场景下的 VNode 断言，同时用响应式组件承接运行期 ×N 合并更新
  const toastContent =
    typeof window !== 'undefined' && typeof ElMessage.error === 'function'
      ? h(ErrorToastView, { state })
      : buildErrorToastBody(state)

  const handle = ElMessage.error({
    duration,
    showClose: true,
    grouping: false,
    message: toastContent,
    onClose: () => {
      if (activeErrorToasts.get(dedupKey)?.state === state) {
        activeErrorToasts.delete(dedupKey)
      }
    },
  }) as { close?: () => void } | undefined

  if (handle && typeof handle.close === 'function') {
    activeErrorToasts.set(dedupKey, {
      key: dedupKey,
      state,
      close: handle.close,
    })
  }
}
