<template>
  <el-tooltip
    v-if="visible"
    :content="t('reportExportHub.exportCenterTooltip')"
    placement="bottom-end"
    :show-after="150"
    :trigger-keys="[]"
  >
    <el-button
      :size="size"
      :plain="plain"
      :icon="BarChart3"
      class="export-center-link"
      @click="goExportCenter"
    >
      <span>{{ t('reportExportHub.exportCenterLink') }}</span>
      <ArrowUpRight class="export-center-link__arrow" :size="12" aria-hidden="true" />
    </el-button>
  </el-tooltip>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ArrowUpRight, BarChart3 } from '@lucide/vue'
  import type { ReportHubItemKey } from '@/api/reports'
  import { useRouteAccess } from '@/composables/useRouteAccess'

  /**
   * 轻量跳转至「报表中心 -> 导出中心」并高亮对应报表卡片。
   * 统一收敛导出入口，不在各业务列表页重复实现 Excel 下载状态与按钮。
   */
  const props = withDefaults(
    defineProps<{
      report: ReportHubItemKey
      startDate?: string
      endDate?: string
      size?: 'small' | 'default'
      plain?: boolean
    }>(),
    {
      size: 'small',
      plain: true,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()

  const visible = computed(() => canOpenPath('/reports'))

  function goExportCenter() {
    const query: Record<string, string> = {
      tab: 'exports',
      report: props.report,
    }
    if (props.startDate && props.endDate) {
      query.startDate = props.startDate
      query.endDate = props.endDate
    }
    void router.push({ path: '/reports', query })
  }
</script>

<style scoped>
  .export-center-link {
    flex-shrink: 0;
  }

  .export-center-link__arrow {
    margin-left: 3px;
    opacity: 0.7;
  }
</style>
