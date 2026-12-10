import { computed } from 'vue'
import { getActivePinia } from 'pinia'
import { useAppStore } from '@/stores/app'
import { getChartLoadingOptions, getOpsChartColors } from '@/charts/echarts'

/**
 * 响应式图表主题辅助：跟随 Pinia 明暗主题实时切换，无 Pinia 的纯单测环境安全回退到 DOM 类名。
 */
export function useChartTheme() {
  const pinia = getActivePinia()
  const app = pinia ? useAppStore(pinia) : null
  const isDark = computed(() => {
    if (app) return app.theme === 'dark'
    return typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  })
  const chartTheme = computed(() => (isDark.value ? 'console-dark' : 'console-light'))
  const chartPalette = computed(() => getOpsChartColors(isDark.value))
  const chartLoadingOptions = computed(() => getChartLoadingOptions(isDark.value))

  return { isDark, chartTheme, chartPalette, chartLoadingOptions }
}
