<template>
  <DetailDrawer v-model:visible="visible" :title="t('fileList.detailTitle')" size="800px">
    <el-descriptions v-if="detail" :column="isMobile ? 1 : 2" border size="small">
      <el-descriptions-item label="ID">{{ detail.id }}</el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailTenant')">{{
        detail.tenantId ?? '—'
      }}</el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailName')">{{
        detail.fileName ?? '—'
      }}</el-descriptions-item>
      <el-descriptions-item v-if="record?.fileStatus" :label="t('fileList.statusLabel')">
        <StatusTag :value="String(record.fileStatus)" category="file" />
      </el-descriptions-item>
      <el-descriptions-item v-if="record?.bizDate" :label="t('fileList.bizDate')">
        <span class="cell-mono">{{ record.bizDate }}</span>
      </el-descriptions-item>
      <el-descriptions-item v-if="record?.traceId" :label="t('fileList.trace')">
        <span class="file-detail__inline">
          <router-link
            class="cell-link"
            :to="{ path: '/observability/trace', query: { traceId: record.traceId } }"
            @click="visible = false"
          >
            {{ record.traceId }}
          </router-link>
          <CopyableText :text="record.traceId" icon-only />
        </span>
      </el-descriptions-item>
      <el-descriptions-item
        v-if="detail.id || record?.traceId || record?.bizDate"
        :label="t('fileList.detailRelatedRuns')"
        :span="isMobile ? 1 : 2"
      >
        <div class="file-detail__links">
          <router-link
            v-if="detail.id"
            class="cell-link"
            :to="{
              path: '/files/pipeline-obs',
              query: { tab: 'dispatches', fileId: String(detail.id) },
            }"
            @click="visible = false"
          >
            {{ t('fileList.detailViewDispatches') }}
          </router-link>
          <router-link
            v-if="detail.id"
            class="cell-link"
            :to="{
              path: '/files/pipeline-obs',
              query: { tab: 'errors', fileId: String(detail.id) },
            }"
            @click="visible = false"
          >
            {{ t('fileList.detailViewErrors') }}
          </router-link>
          <router-link
            v-if="record?.traceId"
            class="cell-link"
            :to="{ path: '/observability/trace', query: { traceId: record.traceId } }"
            @click="visible = false"
          >
            {{ t('fileList.detailViewTrace') }}
          </router-link>
          <router-link
            v-if="record?.traceId || record?.bizDate"
            class="cell-link"
            :to="relatedJobsLocation"
            @click="visible = false"
          >
            {{
              record?.traceId
                ? t('fileList.detailViewJobs')
                : t('fileList.detailViewSameBizDateJobs')
            }}
          </router-link>
        </div>
      </el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailMime')">{{
        detail.mimeType ?? '—'
      }}</el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailStorageType')">{{
        detail.storageType ?? '—'
      }}</el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailBucket')">{{
        detail.storageBucket ?? '—'
      }}</el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailPath')" :span="isMobile ? 1 : 2">
        <span class="cell-mono">{{ detail.storagePath ?? '—' }}</span>
      </el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailMetadata')" :span="isMobile ? 1 : 2">
        <JsonPreview :data="detail.metadataJson ?? null" />
      </el-descriptions-item>
      <el-descriptions-item :label="t('fileList.detailRawResponse')" :span="isMobile ? 1 : 2">
        <JsonPreview :data="detail" />
      </el-descriptions-item>
    </el-descriptions>
    <JobInstanceDiagnosisPanel
      v-if="visible && detail?.id"
      class="file-detail__diagnosis"
      target-type="FILE_RECORD"
      :instance-id="detail.id"
      :tenant-id="detail.tenantId ?? undefined"
    />
  </DetailDrawer>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type {
    ConsoleFileRecordDetailResponse,
    ConsoleFileRecordResponse,
  } from '@/types/console-api'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import StatusTag from '@/components/common/StatusTag.vue'

  /** 文件详情抽屉：只负责展示，数据与开关由列表页持有。 */
  const props = defineProps<{
    detail: ConsoleFileRecordDetailResponse | null
    record?: ConsoleFileRecordResponse | null
    isMobile: boolean
  }>()

  const visible = defineModel<boolean>('visible', { required: true })
  const { t } = useI18n()

  const relatedJobsLocation = computed(() => {
    const query: Record<string, string> = {}
    if (props.record?.bizDate) query.bizDate = props.record.bizDate
    if (props.record?.traceId) query.traceId = props.record.traceId
    return { path: '/monitor/job-instances', query }
  })
</script>

<style scoped>
  .file-detail__inline {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .file-detail__links {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
  }

  .file-detail__diagnosis {
    margin-top: var(--space-md);
  }
</style>
