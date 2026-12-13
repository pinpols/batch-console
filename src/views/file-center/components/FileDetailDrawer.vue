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
  import { useI18n } from 'vue-i18n'
  import type { ConsoleFileRecordDetailResponse } from '@/types/console-api'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'

  /** 文件详情抽屉：只负责展示，数据与开关由列表页持有。 */
  defineProps<{
    detail: ConsoleFileRecordDetailResponse | null
    isMobile: boolean
  }>()

  const visible = defineModel<boolean>('visible', { required: true })
  const { t } = useI18n()
</script>

<style scoped>
  .file-detail__diagnosis {
    margin-top: var(--space-md);
  }
</style>
