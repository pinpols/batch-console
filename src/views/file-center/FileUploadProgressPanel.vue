<template>
  <div class="chunk-upload-panel">
    <el-alert
      v-if="checkpoint && !uploading && !paused"
      class="file-upload-alert"
      type="info"
      :closable="false"
      show-icon
    >
      <template #title>
        <div class="chunk-upload-panel__resume">
          <span>{{ t('fileList.uploadResumeHint', { id: checkpoint.fileId }) }}</span>
          <el-button link type="primary" size="small" @click="$emit('discard-checkpoint')">
            {{ t('fileList.uploadDiscardCheckpoint') }}
          </el-button>
        </div>
      </template>
    </el-alert>

    <div v-if="progress" class="chunk-upload-panel__progress">
      <div class="chunk-upload-panel__meta">
        <span>
          {{
            t('fileList.uploadChunkSummary', {
              done: progress.completedChunks,
              total: progress.totalChunks,
            })
          }}
        </span>
        <span class="chunk-upload-panel__bytes">
          {{ formatBytes(progress.uploadedBytes) }} / {{ formatBytes(progress.totalBytes) }}
        </span>
      </div>
      <el-progress
        :percentage="progress.percent"
        :status="paused ? 'warning' : progress.percent >= 100 ? 'success' : undefined"
        :stroke-width="8"
      />
      <div
        v-if="(uploading && canPause && !paused) || (paused && !uploading && checkpoint)"
        class="chunk-upload-panel__actions"
      >
        <el-button v-if="uploading && canPause && !paused" size="small" @click="$emit('pause')">
          {{ t('fileList.uploadPause') }}
        </el-button>
        <el-button
          v-else-if="paused && !uploading && checkpoint"
          size="small"
          type="primary"
          @click="$emit('resume')"
        >
          {{ t('fileList.uploadResume') }}
        </el-button>
      </div>
    </div>

    <el-alert class="file-upload-alert" type="info" :closable="false" show-icon>
      <template #title>
        <div class="chunk-upload-panel__resume">
          <span>{{ t('ottok.uploadHint') }}</span>
          <el-button
            link
            type="primary"
            size="small"
            @click="launchOttokDeepLink('upload', { channelCode })"
          >
            {{ t('ottok.openInOttokUpload') }}
          </el-button>
        </div>
      </template>
    </el-alert>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { launchOttokDeepLink } from '@/utils/ottokLink'
  import type { ChunkUploadProgress, UploadCheckpoint } from './chunkedFileUpload'

  defineProps<{
    checkpoint: UploadCheckpoint | null
    progress: ChunkUploadProgress | null
    uploading: boolean
    canPause?: boolean
    paused: boolean
    channelCode?: string
    formatBytes: (bytes: number) => string
  }>()

  defineEmits<{
    pause: []
    resume: []
    'discard-checkpoint': []
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .chunk-upload-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 12px;
  }

  .chunk-upload-panel__resume {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .chunk-upload-panel__progress {
    padding: 10px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .chunk-upload-panel__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .chunk-upload-panel__bytes {
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
  }

  .chunk-upload-panel__actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 2px;
  }
</style>
