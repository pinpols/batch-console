import type { EChartsOption } from 'echarts'
import type { ConsolePlatformOverviewResponse, ConsolePlatformOverviewTenantItem } from '@/api/ops'

export interface PlatformChartColors {
  primary: string
  success: string
  warning: string
  danger: string
  muted: string
  textPrimary: string
  textSecondary: string
  border: string
}

export type PlatformBarSeriesKey = 'failed' | 'running' | 'waiting' | 'completed'

/** 构建「全平台租户健康分布」环图配置，支持点击切片联动筛选下方租户表。 */
export function buildPlatformHealthDonutOption(
  overview: ConsolePlatformOverviewResponse,
  colors: PlatformChartColors,
  t: (key: string, params?: Record<string, unknown>) => string,
): EChartsOption {
  const data = [
    {
      name: t('platformOverview.healthCritical'),
      value: overview.criticalTenants,
      healthLevel: 'CRITICAL',
      itemStyle: { color: colors.danger },
    },
    {
      name: t('platformOverview.healthWarning'),
      value: overview.warningTenants,
      healthLevel: 'WARNING',
      itemStyle: { color: colors.warning },
    },
    {
      name: t('platformOverview.healthHealthy'),
      value: overview.healthyTenants,
      healthLevel: 'HEALTHY',
      itemStyle: { color: colors.success },
    },
  ].filter((item) => item.value > 0)

  const emptyFallback =
    data.length === 0
      ? [
          {
            name: t('platformOverview.noActiveTenants'),
            value: 1,
            healthLevel: '',
            itemStyle: { color: colors.border },
          },
        ]
      : data

  return {
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { name?: string; value?: number; percent?: number }
        if (data.length === 0) return t('platformOverview.noActiveTenants')
        return `${p.name}: <b>${p.value ?? 0}</b> (${p.percent ?? 0}%)`
      },
    },
    legend: {
      bottom: 4,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: colors.textSecondary, fontSize: 12 },
    },
    title: {
      text: String(overview.activeTenants),
      subtext: t('platformOverview.activeTenantsLabel'),
      left: 'center',
      top: '31%',
      textStyle: {
        fontSize: 20,
        fontWeight: 700,
        color: colors.textPrimary,
      },
      subtextStyle: {
        fontSize: 11,
        color: colors.textSecondary,
      },
    },
    series: [
      {
        name: t('platformOverview.chartHealthTitle'),
        type: 'pie',
        radius: ['52%', '76%'],
        center: ['50%', '42%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 5,
          borderWidth: 2,
          borderColor: 'transparent',
        },
        label: { show: false },
        emphasis: {
          scale: true,
          scaleSize: 4,
        },
        data: emptyFallback,
      },
    ],
  }
}

/** 构建「Top 8 租户今日作业进度与风险对比」堆叠横条图，点击不同色段下钻到对应租户明细页。 */
export function buildPlatformTenantJobsBarOption(
  tenants: readonly ConsolePlatformOverviewTenantItem[],
  colors: PlatformChartColors,
  t: (key: string, params?: Record<string, unknown>) => string,
): { option: EChartsOption; plottedTenants: ConsolePlatformOverviewTenantItem[] } {
  const plottedTenants = tenants
    .filter((item) => item.status === 'ACTIVE')
    .slice(0, 8)
    .reverse()

  // 统计同名租户：若多个租户显示名相同，轴标签改用 tenantId 避免截断后撞名，hover tooltip 始终展示完整名称与编码
  const nameCounts = new Map<string, number>()
  for (const item of plottedTenants) {
    const name = item.tenantName?.trim()
    if (name) {
      nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
    }
  }

  const labels = plottedTenants.map((item) => {
    const name = item.tenantName?.trim()
    if (!name || (nameCounts.get(name) ?? 0) > 1) {
      return item.tenantId
    }
    return name
  })

  const escapeHtml = (raw: string) =>
    raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')

  const option: EChartsOption = {
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params)
          ? (params as Array<{
              dataIndex?: number
              marker?: string
              seriesName?: string
              value?: number
            }>)
          : []
        const idx = list[0]?.dataIndex
        const item = typeof idx === 'number' ? plottedTenants[idx] : undefined
        if (!item) return ''
        const title =
          item.tenantName && item.tenantName !== item.tenantId
            ? `${escapeHtml(item.tenantName)} <span style="opacity:.65">(${escapeHtml(item.tenantId)})</span>`
            : escapeHtml(item.tenantId)
        const lines = list.map(
          (entry) =>
            `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:2px">` +
            `<span>${entry.marker ?? ''}${escapeHtml(entry.seriesName ?? '')}</span>` +
            `<b>${entry.value ?? 0}</b></div>`,
        )
        return `<div style="font-weight:600;margin-bottom:4px">${title}</div>${lines.join('')}`
      },
    },
    legend: {
      top: 0,
      right: 4,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 8,
      textStyle: { color: colors.textSecondary, fontSize: 11 },
    },
    grid: {
      left: 8,
      right: 16,
      top: 30,
      bottom: 8,
      containLabel: true,
    },
    xAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: colors.border, type: 'dashed' } },
      axisLabel: { color: colors.textSecondary, fontSize: 11 },
    },
    yAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: colors.border } },
      axisTick: { show: false },
      axisLabel: {
        color: colors.textPrimary,
        fontSize: 11,
        width: 124,
        overflow: 'truncate',
        ellipsis: '…',
      },
    },
    series: [
      {
        name: t('platformOverview.seriesCompleted'),
        id: 'completed',
        type: 'bar',
        stack: 'jobs',
        barMaxWidth: 18,
        itemStyle: { color: colors.success, borderRadius: [3, 0, 0, 3] },
        data: plottedTenants.map((item) => item.completedJobs),
      },
      {
        name: t('platformOverview.seriesRunning'),
        id: 'running',
        type: 'bar',
        stack: 'jobs',
        barMaxWidth: 18,
        itemStyle: { color: colors.primary },
        data: plottedTenants.map((item) => item.runningJobs),
      },
      {
        name: t('platformOverview.seriesWaiting'),
        id: 'waiting',
        type: 'bar',
        stack: 'jobs',
        barMaxWidth: 18,
        itemStyle: { color: colors.muted },
        data: plottedTenants.map((item) =>
          Math.max(
            item.waitingJobs + item.notStartedJobs,
            item.bizDateTotalJobs - item.completedJobs - item.runningJobs,
          ),
        ),
      },
      {
        name: t('platformOverview.seriesFailed'),
        id: 'failed',
        type: 'bar',
        stack: 'jobs',
        barMaxWidth: 18,
        itemStyle: { color: colors.danger, borderRadius: [0, 3, 3, 0] },
        data: plottedTenants.map((item) => item.failedJobs),
      },
    ],
  }

  return { option, plottedTenants }
}
