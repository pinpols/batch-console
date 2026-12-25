/**
 * 运行摘要看板的图表配置构造器。
 * 保持纯函数，不依赖 Vue 响应式，也不产生副作用。
 */

import { OPS_CHART_COLORS, OPS_CHART_COLORS_DARK, getOpsChartColors } from '@/charts/echarts'

export { OPS_CHART_COLORS, OPS_CHART_COLORS_DARK, getOpsChartColors }

/** 构造折线面积图柔和纵向渐变，替代平涂 opacity 避免暗底浑浊。 */
export function makeAreaGradient(hex: string | undefined, topAlpha = 0.22, bottomAlpha = 0.01) {
  if (!hex || !hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) {
    return { opacity: 0.14, color: hex }
  }
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex
  const r = Number.parseInt(full.slice(1, 3), 16)
  const g = Number.parseInt(full.slice(3, 5), 16)
  const b = Number.parseInt(full.slice(5, 7), 16)
  return {
    color: {
      type: 'linear',
      x: 0,
      y: 0,
      x2: 0,
      y2: 1,
      colorStops: [
        { offset: 0, color: `rgba(${r}, ${g}, ${b}, ${topAlpha})` },
        { offset: 1, color: `rgba(${r}, ${g}, ${b}, ${bottomAlpha})` },
      ],
    },
  }
}

// ---- ECharts 配置构造器 ----

function baseGridOption(overrides?: {
  top?: number
  bottom?: number
  left?: number
  right?: number
}) {
  return {
    backgroundColor: 'transparent',
    grid: {
      left: overrides?.left ?? 14,
      right: overrides?.right ?? 18,
      top: overrides?.top ?? 34,
      bottom: overrides?.bottom ?? 12,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      confine: true,
    },
  }
}

export function emptyOption(title: string, options: { axes?: boolean } = {}) {
  const showAxes = options.axes !== false
  return {
    ...(showAxes ? baseGridOption({ top: 24, bottom: 16 }) : {}),
    backgroundColor: 'transparent',
    title: {
      text: title,
      left: 'center',
      top: 'middle',
      textStyle: { fontSize: 12.5, fontWeight: 500, color: '#8494aa' },
    },
    xAxis: showAxes
      ? { type: 'category', data: [], axisTick: { show: false } }
      : { show: false, type: 'category', data: [] },
    yAxis: showAxes
      ? { type: 'value', min: 0, axisLine: { show: true }, splitLine: { show: true } }
      : { show: false, type: 'value' },
    series: [],
  }
}

export function buildHorizontalStackedStatusOption(
  items: { name: string; value: number; color: string }[],
) {
  const activeIndices = items
    .map((item, idx) => (item.value > 0 ? idx : -1))
    .filter((idx) => idx >= 0)
  const firstActive = activeIndices[0] ?? -1
  const lastActive = activeIndices[activeIndices.length - 1] ?? -1
  return {
    backgroundColor: 'transparent',
    grid: { left: 12, right: 16, top: 38, bottom: 18, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    legend: {
      top: 4,
      type: 'scroll',
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 14,
      textStyle: { fontSize: 11.5 },
    },
    xAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      axisLabel: { fontSize: 11 },
      splitLine: { lineStyle: { type: 'dashed' } },
    },
    yAxis: { type: 'category', data: [''], axisLabel: { show: false }, axisTick: { show: false } },
    series: items.map((item, idx) => {
      const left = idx === firstActive ? 6 : 0
      const right = idx === lastActive ? 6 : 0
      return {
        name: item.name,
        type: 'bar',
        stack: 'total',
        barMaxWidth: 26,
        showBackground: idx === 0,
        backgroundStyle: { color: 'rgba(136, 150, 168, 0.10)', borderRadius: 6 },
        itemStyle: { color: item.color, borderRadius: [left, right, right, left] },
        emphasis: { focus: 'series' },
        data: [item.value],
      }
    }),
  }
}

export function buildStatusBarOption(items: { name: string; value: number; color: string }[]) {
  const rows = [...items].reverse()
  return {
    backgroundColor: 'transparent',
    grid: { left: 10, right: 34, top: 12, bottom: 12, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      axisLabel: { fontSize: 11 },
      splitLine: { lineStyle: { type: 'dashed' } },
    },
    yAxis: {
      type: 'category',
      data: rows.map((item) => item.name),
      axisLabel: { fontSize: 11.5, overflow: 'truncate', width: 96 },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 18,
        showBackground: true,
        backgroundStyle: { color: 'rgba(136, 150, 168, 0.10)', borderRadius: [0, 6, 6, 0] },
        data: rows.map((item) => ({
          value: item.value,
          itemStyle: { color: item.color, borderRadius: [0, 6, 6, 0] },
        })),
        label: { show: true, position: 'right', fontSize: 11, distance: 6, textBorderWidth: 0 },
      },
    ],
  }
}

export function buildStatusColumnOption(items: { name: string; value: number; color: string }[]) {
  return {
    backgroundColor: 'transparent',
    grid: { left: 12, right: 14, top: 24, bottom: 12, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category',
      data: items.map((item) => item.name),
      axisLabel: { fontSize: 11.5, interval: 0, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      axisLabel: { fontSize: 11 },
      splitLine: { lineStyle: { type: 'dashed' } },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 34,
        data: items.map((item) => ({
          name: item.name,
          value: item.value,
          itemStyle: { color: item.color, borderRadius: [6, 6, 0, 0] },
        })),
        label: { show: true, position: 'top', fontSize: 11, distance: 5, textBorderWidth: 0 },
      },
    ],
  }
}

export function buildLineOption(params: {
  x: string[]
  series: {
    name: string
    data: (number | null)[]
    color?: string
    area?: boolean
    dashed?: boolean
  }[]
  yAxisName?: string
  minInterval?: number
  xAxisLabelFormatter?: (value: string, index: number) => string
}) {
  const showDotAlways = params.x.length <= 2
  return {
    ...baseGridOption({ top: params.yAxisName ? 38 : 32, bottom: 10 }),
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: {
        type: 'line',
        lineStyle: { type: 'dashed', width: 1, color: 'rgba(136, 150, 168, 0.45)' },
      },
    },
    legend: {
      top: 2,
      right: 4,
      type: 'scroll',
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 6,
      itemGap: 14,
      textStyle: { fontSize: 11.5 },
    },
    xAxis: {
      type: 'category',
      data: params.x,
      boundaryGap: params.x.length <= 1,
      axisLabel: {
        fontSize: 11,
        margin: 10,
        hideOverlap: true,
        formatter: params.xAxisLabelFormatter,
      },
    },
    yAxis: {
      type: 'value',
      name: params.yAxisName ?? '',
      minInterval: params.minInterval,
      nameGap: 10,
      nameTextStyle: { fontSize: 11, align: 'left' },
    },
    series: params.series.map((s) => ({
      name: s.name,
      type: 'line',
      smooth: s.dashed ? false : 0.32,
      symbol: 'circle',
      symbolSize: 6,
      showSymbol: showDotAlways,
      emphasis: { focus: 'series' },
      lineStyle: {
        width: s.dashed ? 1.8 : 2.2,
        color: s.color,
        type: s.dashed ? 'dashed' : 'solid',
      },
      itemStyle: { color: s.color },
      areaStyle: s.area ? makeAreaGradient(s.color) : undefined,
      data: s.data,
    })),
  }
}

export function buildStackBarOption(params: {
  x: string[]
  series: { name: string; data: number[]; color?: string }[]
}) {
  const seriesCount = params.series.length
  return {
    ...baseGridOption({ top: 34, bottom: 10 }),
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    legend: {
      top: 2,
      right: 4,
      type: 'scroll',
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 14,
      textStyle: { fontSize: 11.5 },
    },
    xAxis: {
      type: 'category',
      data: params.x,
      axisLabel: { fontSize: 11, margin: 10, hideOverlap: true },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: params.series.map((s, seriesIdx) => ({
      name: s.name,
      type: 'bar',
      stack: 'total',
      barMaxWidth: 26,
      barMinWidth: 10,
      emphasis: { focus: 'series' },
      itemStyle: { color: s.color },
      // 仅对每一列最顶端的非零堆叠段施加上圆角，消除柱体中间的锯齿凹口
      data: s.data.map((value, colIdx) => {
        if (value <= 0) return value
        let hasAbove = false
        for (let above = seriesIdx + 1; above < seriesCount; above++) {
          if ((params.series[above]?.data[colIdx] ?? 0) > 0) {
            hasAbove = true
            break
          }
        }
        return hasAbove ? value : { value, itemStyle: { borderRadius: [5, 5, 0, 0] } }
      }),
    })),
  }
}

export function buildGroupedBarOption(params: {
  x: string[]
  series: {
    name: string
    data: (number | { value: number; itemStyle?: Record<string, unknown> })[]
    color?: string
  }[]
  yAxisName?: string
  showLabel?: boolean
  labelSuffix?: string
  xAxisRotate?: number
}) {
  const singleSeries = params.series.length <= 1
  const rotate = params.xAxisRotate ?? 0
  return {
    ...baseGridOption({
      top: params.yAxisName || !singleSeries ? 36 : 22,
      right: 16,
      bottom: rotate > 0 ? 14 : 10,
    }),
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    legend: singleSeries
      ? { show: false }
      : {
          top: 2,
          right: 10,
          type: 'scroll',
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 8,
          itemGap: 14,
          textStyle: { fontSize: 11.5 },
        },
    xAxis: {
      type: 'category',
      data: params.x,
      axisLabel: {
        fontSize: 11,
        margin: 10,
        interval: rotate > 0 ? 0 : 'auto',
        rotate,
        overflow: 'truncate',
        ellipsis: '…',
        width: rotate > 0 ? 84 : 88,
        hideOverlap: rotate === 0,
      },
    },
    yAxis: {
      type: 'value',
      name: params.yAxisName ?? '',
      nameGap: 10,
      nameTextStyle: { fontSize: 11, align: 'left' },
    },
    series: params.series.map((series) => ({
      name: series.name,
      type: 'bar',
      data: series.data,
      barMaxWidth: 24,
      barGap: '20%',
      emphasis: { focus: 'series' },
      itemStyle: { color: series.color, borderRadius: [5, 5, 0, 0] },
      label: params.showLabel
        ? {
            show: true,
            position: 'top',
            fontSize: 11,
            distance: 4,
            formatter: params.labelSuffix ? `{c}${params.labelSuffix}` : '{c}',
          }
        : undefined,
    })),
  }
}

export function buildPieOption(params: {
  items: { name: string; value: number; color?: string }[]
  /** ring 留空 → 实心饼；给值 → 现代细环（带中心合计与扇区间距） */
  innerRadius?: string
  centerLabel?: string
}) {
  const isDonut = Boolean(params.innerRadius)
  const total = params.items.reduce((sum, item) => sum + item.value, 0)
  const isZeroRing = isDonut && total === 0
  return {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: isZeroRing
        ? () => `${params.centerLabel || '0'}: <b>0</b>`
        : '{b}: <b>{c}</b> ({d}%)',
    },
    legend: {
      bottom: 2,
      type: 'scroll',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 12,
      textStyle: { fontSize: 11.5 },
    },
    ...(isDonut
      ? {
          title: {
            text: total.toLocaleString(),
            subtext: params.centerLabel ?? '',
            left: 'center',
            top: params.centerLabel ? '37%' : '41%',
            itemGap: 2,
            textStyle: { fontSize: 18, fontWeight: 700 },
            subtextStyle: { fontSize: 11, color: '#8494aa' },
          },
        }
      : {}),
    series: [
      {
        type: 'pie',
        radius: isDonut ? ['56%', '78%'] : '66%',
        center: ['50%', '45%'],
        padAngle: isZeroRing ? 0 : isDonut ? 3 : 1,
        avoidLabelOverlap: true,
        itemStyle: { borderRadius: isZeroRing ? 0 : isDonut ? 6 : 4 },
        label: { show: false },
        emphasis: {
          scale: !isZeroRing,
          scaleSize: 4,
          label: { show: !isDonut, fontSize: 12, fontWeight: 600 },
        },
        data: isZeroRing
          ? [
              {
                name: params.centerLabel || '0',
                value: 1,
                itemStyle: { color: 'rgba(136, 150, 168, 0.22)' },
              },
            ]
          : params.items.map((it) => ({
              name: it.name,
              value: it.value,
              itemStyle: it.color ? { color: it.color } : undefined,
            })),
      },
    ],
  }
}

export function buildGaugeOption(params: {
  value: number
  max?: number
  unit?: string
  color?: string
  subtitle?: string
}) {
  const v = Math.max(0, Math.min(params.value, params.max ?? 100))
  const color = params.color ?? OPS_CHART_COLORS.success
  return {
    backgroundColor: 'transparent',
    series: [
      {
        type: 'gauge',
        radius: '88%',
        center: ['50%', '58%'],
        startAngle: 200,
        endAngle: -20,
        min: 0,
        max: params.max ?? 100,
        progress: { show: true, width: 14, roundCap: true, itemStyle: { color } },
        axisLine: {
          roundCap: true,
          lineStyle: { width: 14, color: [[1, 'rgba(136, 150, 168, 0.18)']] },
        },
        axisTick: { show: false },
        splitLine: { show: false },
        // 隐藏 0-100 刻度数字：小仪表盘上画在弧内会与中心大字重叠成一团噪声
        axisLabel: { show: false },
        pointer: { show: false },
        anchor: { show: false },
        title: {
          show: Boolean(params.subtitle),
          offsetCenter: [0, '32%'],
          fontSize: 11.5,
          color: '#8494aa',
        },
        detail: {
          valueAnimation: true,
          formatter: `{value}${params.unit ?? ''}`,
          fontSize: 26,
          fontWeight: 700,
          color,
          offsetCenter: [0, '4%'],
        },
        data: [{ value: Math.round(v * 10) / 10, name: params.subtitle ?? '' }],
      },
    ],
  }
}

export function buildHorizontalTopNOption(
  items: { name: string; value: number; color?: string }[],
  color: string,
  valueAxisName = '',
  valueSuffix = '',
  maxItems = 8,
) {
  const sortedItems = [...items].sort((a, b) => b.value - a.value)
  const rows = sortedItems.slice(0, maxItems)
  const names = rows.map((x) => x.name).reverse()
  const vals = rows
    .map((x) => ({
      value: x.value,
      itemStyle: { color: x.color ?? color, borderRadius: [0, 6, 6, 0] },
    }))
    .reverse()
  return {
    backgroundColor: 'transparent',
    grid: {
      left: 8,
      right: valueSuffix ? 44 : 38,
      top: 10,
      bottom: valueAxisName ? 32 : 12,
      containLabel: true,
    },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'value',
      name: valueAxisName,
      nameLocation: 'middle',
      nameGap: 20,
      nameTextStyle: { fontSize: 11 },
      axisLabel: { fontSize: 11, hideOverlap: true },
    },
    yAxis: {
      type: 'category',
      data: names,
      axisLabel: { fontSize: 11, overflow: 'truncate', ellipsis: '…', width: 146 },
    },
    series: [
      {
        type: 'bar',
        data: vals,
        barMaxWidth: 16,
        showBackground: true,
        backgroundStyle: { color: 'rgba(136, 150, 168, 0.10)', borderRadius: [0, 6, 6, 0] },
        label: {
          show: true,
          position: 'right',
          fontSize: 11,
          distance: 6,
          textBorderWidth: 0,
          formatter: valueSuffix ? `{c}${valueSuffix}` : '{c}',
        },
      },
    ],
  }
}
