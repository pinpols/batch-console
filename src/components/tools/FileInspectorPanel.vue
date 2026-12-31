<template>
  <div class="tool-panel" :class="{ 'tool-panel--fill': !fileInfo }">
    <el-upload
      v-if="!fileInfo"
      class="file-dropzone"
      drag
      :auto-upload="false"
      :show-file-list="false"
      :limit="1"
      :on-change="inspect"
      :on-exceed="replaceFile"
    >
      <div class="file-dropzone__inner">
        <span class="file-dropzone__mark" aria-hidden="true">
          <el-icon><FileText /></el-icon>
        </span>
        <div class="file-dropzone__title">{{ t('operationsToolkit.file.emptyTitle') }}</div>
        <div class="file-dropzone__desc">{{ t('operationsToolkit.file.emptyDescription') }}</div>
        <el-button type="primary" plain :icon="Upload" class="file-dropzone__btn">
          {{ t('operationsToolkit.file.choose') }}
        </el-button>
        <div class="file-dropzone__note">{{ t('operationsToolkit.file.localOnly') }}</div>
      </div>
    </el-upload>

    <template v-else>
      <div class="file-picker">
        <span class="file-picker__mark" aria-hidden="true">
          <el-icon><FileText /></el-icon>
        </span>
        <div class="file-picker__meta">
          <span class="file-picker__name">{{ fileInfo.name }}</span>
          <span class="file-picker__hint">
            {{ formatBytes(fileInfo.size) }} · {{ t('operationsToolkit.file.localOnly') }}
          </span>
        </div>
        <el-upload
          class="file-picker__upload"
          :auto-upload="false"
          :show-file-list="false"
          :limit="1"
          :on-change="inspect"
          :on-exceed="replaceFile"
        >
          <el-button type="primary" plain :icon="Upload">
            {{ t('operationsToolkit.file.replace') }}
          </el-button>
        </el-upload>
      </div>

      <el-descriptions :column="2" border size="small">
        <el-descriptions-item :label="t('operationsToolkit.file.name')">{{
          fileInfo.name
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.size')">{{
          formatBytes(fileInfo.size)
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.encoding')">{{
          fileInfo.inspection.encoding
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.bom')">{{
          yesNo(fileInfo.inspection.hasBom)
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.lineEnding')">{{
          fileInfo.inspection.lineEnding
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.delimiter')">{{
          delimiterLabel(fileInfo.inspection.delimiter)
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.sampleLines')">{{
          fileInfo.inspection.sampledLines
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('operationsToolkit.file.binary')">{{
          yesNo(fileInfo.inspection.likelyBinary)
        }}</el-descriptions-item>
      </el-descriptions>
      <el-alert
        v-if="fileInfo.inspection.likelyBinary"
        type="warning"
        :closable="false"
        :title="t('operationsToolkit.file.binaryWarning')"
        show-icon
      />
      <div class="tool-result-bar file-hash">
        <span class="file-hash__label">{{ t('operationsToolkit.file.sha256') }}</span>
        <CopyableText v-if="checksum" :text="checksum" />
        <el-button v-else link type="primary" :loading="hashing" @click="calculateHash">
          {{ t('operationsToolkit.file.calculateHash') }}
        </el-button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { FileText, Upload } from '@lucide/vue'
  import type { UploadFile, UploadRawFile, UploadUserFile } from 'element-plus'
  import { ElMessage } from 'element-plus'
  import CopyableText from '@/components/common/CopyableText.vue'
  import {
    inspectFileSample,
    isWebCryptoSha256Supported,
    sha256Hex,
    type FileSampleInspection,
  } from '@/utils/operationsToolkit'

  const SAMPLE_BYTES = 128 * 1024
  const MAX_HASH_BYTES = 64 * 1024 * 1024
  const { t } = useI18n({ useScope: 'global' })
  const selectedFile = ref<File | null>(null)
  const fileInfo = ref<{ name: string; size: number; inspection: FileSampleInspection } | null>(
    null,
  )
  const checksum = ref('')
  const hashing = ref(false)
  let fileSeq = 0

  async function inspect(uploadFile: UploadFile) {
    const raw = uploadFile.raw
    if (!raw) return
    const seq = ++fileSeq
    selectedFile.value = raw
    checksum.value = ''
    hashing.value = false
    const sample = raw.slice(0, SAMPLE_BYTES)
    const sampleBuffer = await sample.arrayBuffer()
    if (seq !== fileSeq || selectedFile.value !== raw) return
    const bytes = new Uint8Array(sampleBuffer)
    fileInfo.value = { name: raw.name, size: raw.size, inspection: inspectFileSample(bytes) }
  }

  function replaceFile(files: File[], _uploadFiles: UploadUserFile[]) {
    const raw = files[0] as UploadRawFile | undefined
    if (raw) void inspect({ name: raw.name, size: raw.size, raw } as UploadFile)
  }

  async function calculateHash() {
    const file = selectedFile.value
    if (!file) return
    if (file.size > MAX_HASH_BYTES) {
      ElMessage.warning(t('operationsToolkit.file.hashTooLarge'))
      return
    }
    if (!isWebCryptoSha256Supported()) {
      ElMessage.warning(t('operationsToolkit.file.hashUnavailable'))
      return
    }
    const seq = fileSeq
    hashing.value = true
    try {
      const digest = await sha256Hex(file)
      // 计算期间若用户已更换文件，丢弃过期的哈希结果
      if (seq !== fileSeq || selectedFile.value !== file) return
      checksum.value = digest
    } catch {
      if (seq !== fileSeq || selectedFile.value !== file) return
      ElMessage.error(t('operationsToolkit.file.hashFailed'))
    } finally {
      if (seq === fileSeq) hashing.value = false
    }
  }

  function formatBytes(size: number) {
    if (size < 1024) return `${size} B`
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KiB`
    return `${(size / 1024 / 1024).toFixed(1)} MiB`
  }
  function yesNo(value: boolean) {
    return value ? t('common.yes') : t('common.no')
  }
  function delimiterLabel(value: FileSampleInspection['delimiter']) {
    if (!value) return t('operationsToolkit.file.notDetected')
    if (value === '\t') return t('operationsToolkit.file.tab')
    return value
  }
</script>

<style scoped src="./operations-toolkit.css"></style>
