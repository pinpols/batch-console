import { createApp, shallowReactive, watch } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import ElementPlus, { ElDatePicker, ElSelect } from 'element-plus'
import 'element-plus/dist/index.css'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource/jetbrains-mono/700.css'
import { i18n } from '@/locales'
import { resolveElementPlusLocale } from '@/locales/elementPlus'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@/styles/festive.css'

import {
  applyThemeToDocument,
  getSystemIsDark,
  readThemePreference,
  resolveEffectiveTheme,
} from '@/constants/theme'
import { applyContentDensityToDocument, readStoredContentDensity } from '@/constants/contentDensity'
import App from './App.vue'

const themePreference = readThemePreference()
const systemIsDark = getSystemIsDark()
const initialTheme = resolveEffectiveTheme(themePreference, systemIsDark)
applyThemeToDocument(initialTheme)
applyContentDensityToDocument(readStoredContentDensity())
import router from './router'
import { useAuthStore } from '@/stores/auth'
import { permissionDirective } from '@/directives/permission'
import { hoverTabActivateDirective } from '@/directives/hoverTabActivate'
import { hoverRadioActivateDirective } from '@/directives/hoverRadioActivate'
import { trackClickDirective } from '@/directives/trackClick'
import { safeHtmlDirective } from '@/directives/safeHtml'
import { initLogger, logClick, logError } from '@/utils/logger'
import { initSentry } from '@/utils/sentry'
import { initWebVitals } from '@/utils/webVitals'
// echarts 初始化下沉到 OpsSummary 图表面板,跟随具体 tab lazy chunk 加载,
// 不进首屏。非运维页用户(配置员/审批员等)少下 ~181 KB gzip。
import '@/styles/app.css'

/** 下拉面板与选择框同宽（默认仅用 minWidth，弹层常宽于触发器） */
const selectProps = ElSelect.props as Record<string, unknown> | undefined
if (selectProps) {
  selectProps.fitInputWidth = { type: Boolean, default: true }
}

/** 日期/时间选择器默认左对齐输入框弹出（避免宽输入框下日历弹窗居中悬空） */
const datePickerProps = ElDatePicker.props as Record<string, Record<string, unknown>> | undefined
if (datePickerProps?.placement) {
  datePickerProps.placement = { ...datePickerProps.placement, default: 'bottom-start' }
}

const app = createApp(App)
const pinia = createPinia()

// Element Plus 的 imperative API 挂载到 body 外部，不能只依赖 App.vue 的 ConfigProvider。
// 保持同一个 reactive locale 对象，确保语言切换后 Message/Notification/MessageBox 立即同步。
const elementPlusLocale = shallowReactive(resolveElementPlusLocale(i18n.global.locale.value))
watch(
  () => i18n.global.locale.value,
  (locale) => Object.assign(elementPlusLocale, resolveElementPlusLocale(locale)),
)

app.use(pinia)
app.use(router)

// 预热 /auth/me，避免“刷新页面后首次点菜单”被路由守卫阻塞导致体感卡顿
{
  const auth = useAuthStore(pinia)
  if (auth.isLoggedIn && !auth.userInfo) {
    // 只有 401(确认 token 无效)才主动 logout;5xx/网络抖动让 axios 拦截器或路由守卫
    // 决定,避免一次偶发 /me 失败把 token 也 revoke 掉 → 整个 session 不可恢复
    auth.fetchMe().catch((err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status
      if (status === 401) auth.logout()
    })
  }
}
app.use(i18n)
// Element Plus imperative API(ElMessageBox / ElNotification / ElMessage)依赖全局 locale。
// 声明式组件由 App.vue 的 ElConfigProvider 响应式覆盖,这里只设置初始值。
app.use(ElementPlus, { locale: elementPlusLocale })
// Toast 去重:相同 message+type 不重复堆叠,显示 ×N 计数
import { installMessagePatch } from '@/utils/messagePatch'
import { installGlobalTableAutoFit } from '@/components/table/installGlobalTableAutoFit'
import { installGlobalTableOverflow } from '@/components/table/installGlobalTableOverflow'
installMessagePatch()
installGlobalTableAutoFit(app)
installGlobalTableOverflow(app)
app.use(VueQueryPlugin, {
  queryClientConfig: {
    defaultOptions: {
      queries: {
        staleTime: 30_000, // 30s 内不重复请求
        gcTime: 5 * 60_000, // 5min 后清理未使用的缓存
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  },
})
app.directive('permission', permissionDirective)
app.directive('hover-tab-activate', hoverTabActivateDirective)
app.directive('hover-radio-activate', hoverRadioActivateDirective)
app.directive('track-click', trackClickDirective)
app.directive('safe-html', safeHtmlDirective)

// ---- 前端操作日志系统（本地 buffer + localStorage 兜底 + 批量上报 /api/console/telemetry/events） ----
initLogger()

// ---- Web Vitals(LCP / CLS / INP / FCP / TTFB)→ logger,生产环境用,给后续优化建测量基线 ----
initWebVitals()

// ---- Sentry 错误监控 ----
initSentry({
  app,
  router,
  dsn: import.meta.env.VITE_SENTRY_DSN,
})

// 未捕获的 Promise 拒绝:API/网络错误(axios 拦截器已对 401/403/4xx/5xx 弹 toast)只记录并吞掉,
// 避免控制台噪音 + 潜在错误边界升级(典型:页面副加载漏 catch 的 403)。非 API 错误保留默认行为。
window.addEventListener('unhandledrejection', (event) => {
  const err = event.reason as {
    isAxiosError?: boolean
    response?: unknown
    config?: unknown
    message?: string
  } | null
  const isApiError =
    !!err &&
    typeof err === 'object' &&
    (err.isAxiosError === true ||
      ('response' in err && 'config' in err) ||
      (typeof err.message === 'string' &&
        /Request failed with status code|Network Error|timeout of \d+ms exceeded/i.test(
          err.message,
        )))
  if (isApiError) {
    event.preventDefault()
    logError(`unhandledRejection(api):${err?.message ?? String(event.reason)}`, {
      kind: 'unhandledRejection',
    })
  }
})

function firstFiveStackLines(stack: string | null | undefined): string | undefined {
  if (stack == null) return undefined
  const stackLines = stack.split('\n')
  const firstFiveLines = stackLines.slice(0, 5)
  return firstFiveLines.join('\n')
}

// Vue 组件内未捕获异常 → 记录组件名、info、message、stack(前 5 行)供前后端联调
app.config.errorHandler = (err, instance, info) => {
  const component = instance?.$options?.name || instance?.$options?.__name || 'Unknown'
  const message = err instanceof Error ? err.message : String(err)
  const stack = err instanceof Error ? firstFiveStackLines(err.stack) : undefined
  logError(`Vue 异常:${component} [${info}]`, {
    kind: 'vue',
    component,
    info,
    message,
    stack,
  })
}

// 全局 JS 运行时异常
window.addEventListener('error', (event) => {
  logError(`运行时异常:${event.message}`, {
    kind: 'runtime',
    message: event.message,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  })
})

// 未处理的 Promise rejection
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason
  const message = reason instanceof Error ? reason.message : String(reason)
  const stack = reason instanceof Error ? firstFiveStackLines(reason.stack) : undefined
  logError(`未处理 Promise 异常:${message}`, {
    kind: 'unhandled-rejection',
    message,
    stack,
  })
})

// 全局按钮点击自动采集（事件委托，无需每个按钮加指令）
document.addEventListener(
  'click',
  (e) => {
    const el = (e.target as HTMLElement)?.closest?.(
      'button, .el-button, [role="button"], a.el-menu-item',
    ) as HTMLElement | null
    if (!el) return
    // 已被 v-track-click 处理的跳过
    if ((el as HTMLElement & { __trackClick?: unknown }).__trackClick) return
    let text: string | undefined = el.getAttribute('aria-label') || undefined
    if (!text) {
      const trimmedButtonText = el.textContent?.trim()
      const truncatedButtonText = trimmedButtonText?.slice(0, 40)
      text = truncatedButtonText || el.className.split(' ')[0] || 'button'
    }
    logClick(text)
  },
  true,
)

app.mount('#app')
