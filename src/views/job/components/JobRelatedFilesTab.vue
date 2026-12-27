<template>
  <div class="job-related-files">
    <div v-if="!hideToolbar" class="related-toolbar">
      <span class="related-toolbar__hint">{{ t('jobRelatedFiles.hint') }}</span>
      <el-button :icon="Refresh" size="small" :loading="loading" @click="reload">
        {{ t('common.refresh') }}
      </el-button>
    </div>

    <el-alert
      v-if="loadError"
      :title="t('jobRelatedFiles.loadError')"
      type="error"
      :closable="false"
    />

    <el-table
      v-loading="loading"
      :data="rows"
      size="small"
      border
      stripe
      class="related-table console-table detail-table"
    >
      <template #empty>
        <EmptyState
          v-if="tenantId && jobCode && !loading && !loadError"
          :description="t('jobRelatedFiles.empty')"
          :image-size="64"
        />
      </template>
      <el-table-column prop="fileName" :label="t('jobRelatedFiles.colFileName')" min-width="240">
        <template #default="{ row }">
          <span class="long-link-cell">
            <router-link :to="`/files/list?fileId=${row.id}`" class="cell-link">
              {{ row.fileName }}
            </router-link>
            <CopyableText v-if="row.fileName" :text="row.fileName" icon-only />
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="fileStatus" :label="t('jobRelatedFiles.colStatus')" width="120">
        <template #default="{ row }">
          <StatusTag :value="row.fileStatus || ''" category="file" />
        </template>
      </el-table-column>
      <el-table-column prop="bizType" :label="t('jobRelatedFiles.colBizType')" width="120">
        <template #default="{ row }"
          ><CopyableText v-if="row.bizType" :text="row.bizType" /><span v-else class="cell-empty"
            >—</span
          ></template
        >
      </el-table-column>
      <el-table-column prop="bizDate" :label="t('jobRelatedFiles.colBizDate')" width="120" />
      <DatetimeColumn prop="createdAt" :label="t('jobRelatedFiles.colCreatedAt')" width="180" />
    </el-table>

    <TablePagerBar
      :page="page"
      :page-size="pageSize"
      :total="total"
      @update:page="onPageChange"
      @update:page-size="onPageSizeChange"
    />
  </div>
</template>

<script setup lang="ts">
  /**
   * 关联文件 Tab — Day 6 落地。
   *
   * 适用场景:job_type ∈ {IMPORT, EXPORT}(文件类作业)。
   * 数据源:GET /api/console/queries/files?tenantId&jobCode&pageNo&pageSize
   * 展示:fileName / fileStatus / bizType / bizDate / createdAt;点 fileName 跳 /files/list?fileId=...
   *
   * 设计:
   *   - 懒加载(父 el-tab-pane lazy=true,只在 tab 打开时挂载本组件)
   *   - 分页 5 / page,内部 drawer 不强求满屏,只看最近
   *   - 父切换 jobCode 时通过 watch(props) 自动 reload
   */
  import { ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh } from '@lucide/vue'
  import { fileApi } from '@/api/file'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import type { ConsoleFileRecordResponse } from '@/types/console-api'

  const props = defineProps<{
    tenantId: string
    jobCode: string
    hideToolbar?: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const loading = ref(false)
  const loadError = ref(false)
  const rows = ref<ConsoleFileRecordResponse[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(15)
  let requestSequence = 0

  async function load() {
    const sequence = ++requestSequence
    if (!props.tenantId || !props.jobCode) {
      rows.value = []
      total.value = 0
      loading.value = false
      loadError.value = false
      return
    }
    loading.value = true
    loadError.value = false
    try {
      const res = await fileApi.listRelatedToJob(
        props.tenantId,
        props.jobCode,
        page.value,
        pageSize.value,
      )
      if (sequence !== requestSequence) return
      rows.value = res.items ?? []
      total.value = res.total ?? 0
    } catch {
      if (sequence !== requestSequence) return
      loadError.value = true
      rows.value = []
      total.value = 0
    } finally {
      if (sequence === requestSequence) loading.value = false
    }
  }

  function onPageChange(nextPage: number) {
    page.value = nextPage
    void load()
  }

  function onPageSizeChange(nextSize: number) {
    pageSize.value = nextSize
    page.value = 1
    void load()
  }

  function reload() {
    page.value = 1
    void load()
  }

  // 父切换 jobCode 时重新拉
  watch(
    () => [props.tenantId, props.jobCode],
    () => {
      rows.value = []
      total.value = 0
      reload()
    },
    { immediate: true },
  )
</script>

<style scoped>
  .long-link-cell {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .long-link-cell > :first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .job-related-files {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .related-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .related-toolbar__hint {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .related-table :deep(.cell-link) {
    color: var(--color-primary);
    text-decoration: none;
  }
  .related-table :deep(.cell-link:hover) {
    text-decoration: underline;
  }

  .related-pagination {
    display: flex;
    justify-content: flex-end;
  }

  .related-empty {
    text-align: center;
    color: var(--color-text-tertiary);
    font-size: 13px;
    margin: 16px 0;
  }
</style>
