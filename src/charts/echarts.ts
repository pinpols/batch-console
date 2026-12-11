import { use, registerTheme } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart, PieChart, GaugeChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'

use([
  CanvasRenderer,
  LineChart,
  BarChart,
  PieChart,
  GaugeChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
])

/**
 * 品牌主题 'console-light' / 'console-dark',通过 <VChart :theme="..."> 应用。
 * 颜色对齐运行时设计 token 的 primary / success / warning / danger。
 * ECharts canvas 不能稳定继承 CSS 变量,这里保留一份等价值并集中维护。
 */
const FONT = `Barlow, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
// 与 src/styles/tokens-handoff.css 时刻表主色/语义色 1:1 对齐
const PALETTE_LIGHT = ['#4a73b8', '#1e7a4f', '#a8670a', '#c2352e', '#6d55cf', '#0e7c86', '#b5447f']
const PALETTE_DARK = ['#7ba3e8', '#4cc38a', '#f2b246', '#ff6b62', '#a58bff', '#38bdf8', '#eb7bb2']

/** 图表语义色板（浅色/深色），集中定义在基础层供全站图表与主题组合式复用。 */
export const OPS_CHART_COLORS = {
  primary: '#4a73b8',
  primarySoft: '#7ba3e8',
  success: '#1e7a4f',
  warning: '#a8670a',
  danger: '#c2352e',
  orange: '#c06f24',
  teal: '#0e7c86',
  neutral: '#4a5a6b',
} as const

export const OPS_CHART_COLORS_DARK = {
  primary: '#7ba3e8',
  primarySoft: '#98baf2',
  success: '#4cc38a',
  warning: '#f2b246',
  danger: '#ff6b62',
  orange: '#f09b52',
  teal: '#38bdf8',
  neutral: '#93a2b5',
} as const

/** 按明暗主题返回对应图表色板，避免深色卡片渲染低对比浅底色值。 */
export function getOpsChartColors(isDark?: boolean) {
  const dark =
    isDark ??
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
  return dark ? OPS_CHART_COLORS_DARK : OPS_CHART_COLORS
}

/** ECharts loading 遮罩配色：跟随明暗主题，避免深色卡片下闪出刺眼白底。 */
export function getChartLoadingOptions(isDark: boolean) {
  return isDark
    ? {
        text: '',
        color: '#7ba3e8',
        textColor: '#b6c1d0',
        maskColor: 'rgba(29, 37, 49, 0.72)',
        spinnerRadius: 10,
        lineWidth: 2,
      }
    : {
        text: '',
        color: '#4a73b8',
        textColor: '#3f4f60',
        maskColor: 'rgba(255, 255, 255, 0.76)',
        spinnerRadius: 10,
        lineWidth: 2,
      }
}

registerTheme('console-light', {
  color: PALETTE_LIGHT,
  animationDuration: 360,
  animationEasing: 'cubicOut',
  textStyle: { fontFamily: FONT, color: '#132232' },
  title: { textStyle: { color: '#132232', fontWeight: 600 }, left: 'center' },
  legend: {
    icon: 'roundRect',
    itemWidth: 10,
    itemHeight: 8,
    itemGap: 14,
    textStyle: { color: '#3f4f60', fontSize: 11.5 },
    pageIconColor: '#4a73b8',
    pageIconInactiveColor: '#b4c0ce',
    pageTextStyle: { color: '#566577', fontSize: 11 },
  },
  tooltip: {
    confine: true,
    padding: [9, 12],
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: '#ced7e2',
    borderWidth: 1,
    transitionDuration: 0.16,
    textStyle: { color: '#132232', fontSize: 12 },
    extraCssText:
      'box-shadow: 0 10px 28px rgba(19, 34, 50, 0.12); border-radius: 10px; backdrop-filter: blur(8px); font-variant-numeric: tabular-nums;',
  },
  grid: {
    left: 16,
    right: 16,
    top: 32,
    bottom: 14,
    outerBoundsMode: 'same',
    outerBoundsContain: 'axisLabel',
  },
  categoryAxis: {
    axisLine: { lineStyle: { color: 'rgba(19, 34, 50, 0.14)' } },
    axisTick: { show: false },
    axisLabel: { color: '#566577', fontSize: 11 },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: '#566577', fontSize: 11 },
    splitLine: { lineStyle: { color: 'rgba(19, 34, 50, 0.07)', type: 'dashed' } },
  },
  line: { smooth: 0.32, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2.2 } },
  bar: { label: { color: '#3f4f60', textBorderWidth: 0 } },
})

registerTheme('console-dark', {
  color: PALETTE_DARK,
  backgroundColor: 'transparent',
  animationDuration: 360,
  animationEasing: 'cubicOut',
  textStyle: { fontFamily: FONT, color: '#e6ebf2' },
  title: { textStyle: { color: '#e6ebf2', fontWeight: 600 }, left: 'center' },
  legend: {
    icon: 'roundRect',
    itemWidth: 10,
    itemHeight: 8,
    itemGap: 14,
    textStyle: { color: '#b6c1d0', fontSize: 11.5 },
    pageIconColor: '#7ba3e8',
    pageIconInactiveColor: '#4d5f78',
    pageTextStyle: { color: '#93a2b5', fontSize: 11 },
  },
  tooltip: {
    confine: true,
    padding: [9, 12],
    backgroundColor: 'rgba(24, 32, 44, 0.96)',
    borderColor: '#323f52',
    borderWidth: 1,
    transitionDuration: 0.16,
    textStyle: { color: '#e6ebf2', fontSize: 12 },
    extraCssText:
      'box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5); border-radius: 10px; backdrop-filter: blur(8px); font-variant-numeric: tabular-nums;',
  },
  grid: {
    left: 16,
    right: 16,
    top: 32,
    bottom: 14,
    outerBoundsMode: 'same',
    outerBoundsContain: 'axisLabel',
  },
  categoryAxis: {
    axisLine: { lineStyle: { color: 'rgba(230, 235, 242, 0.14)' } },
    axisTick: { show: false },
    axisLabel: { color: '#93a2b5', fontSize: 11 },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: '#93a2b5', fontSize: 11 },
    splitLine: { lineStyle: { color: 'rgba(147, 162, 181, 0.14)', type: 'dashed' } },
  },
  line: { smooth: 0.32, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2.2 } },
  bar: { label: { color: '#b6c1d0', textBorderWidth: 0 } },
})
