import { createApp, shallowReactive, watch } from 'vue'
import { createPinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createMemoryHistory, createRouter } from 'vue-router'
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
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@/styles/app.css'
import '@/layout-mobile/styles/mobile-common.css'
import './showcase.css'
import { i18n, setI18nLocale } from '@/locales'
import { resolveElementPlusLocale } from '@/locales/elementPlus'
import { applyThemeToDocument } from '@/constants/theme'
import { applyContentDensityToDocument } from '@/constants/contentDensity'
import { trackClickDirective } from '@/directives/trackClick'
import ComponentShowcase from './ComponentShowcase.vue'

/** 与生产入口保持相同的 Element Plus 默认行为，避免展示样例与业务页控件尺寸不一致。 */
const selectProps = ElSelect.props as Record<string, unknown> | undefined
if (selectProps) {
  selectProps.fitInputWidth = { type: Boolean, default: true }
}
const datePickerProps = ElDatePicker.props as Record<string, Record<string, unknown>> | undefined
if (datePickerProps?.placement) {
  datePickerProps.placement = { ...datePickerProps.placement, default: 'bottom-start' }
}

// 展示页固定初始主题/语言/密度，避免受本地历史偏好影响；切换只作用于当前页面。
applyThemeToDocument('light')
applyContentDensityToDocument('comfortable')
setI18nLocale('zh-CN')

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
})
// MetaSelect 与 StatusTag 使用 useConsoleMetaEnumsQuery；预置固定元数据避免展示页触发真实请求。
queryClient.setQueryData(['console-meta', 'enums'], {
  approvalType: [
    { value: 'SELF_SERVICE', label: 'SELF_SERVICE' },
    { value: 'JOB_RERUN', label: 'JOB_RERUN' },
    { value: 'CONFIG_RELEASE', label: 'CONFIG_RELEASE' },
    { value: 'UNKNOWN_APPROVAL_TYPE', label: 'UNKNOWN_APPROVAL_TYPE' },
  ],
})

// TraceIdInput 依赖 useRouter；独立入口使用内存历史，不改变浏览器地址也不进入生产路由表。
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/:pathMatch(.*)*',
      component: { render: () => null },
    },
  ],
})

const app = createApp(ComponentShowcase)
const pinia = createPinia()
app.use(pinia)
app.use(router)
app.use(i18n)
const elementPlusLocale = shallowReactive(resolveElementPlusLocale(i18n.global.locale.value))
watch(
  () => i18n.global.locale.value,
  (locale) => Object.assign(elementPlusLocale, resolveElementPlusLocale(locale)),
)
app.use(ElementPlus, { locale: elementPlusLocale })
app.use(VueQueryPlugin, { queryClient })
app.directive('track-click', trackClickDirective)
app.mount('#app')
