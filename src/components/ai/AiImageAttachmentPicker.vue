<template>
  <div v-if="chat.imageCapabilities.value?.imageInput" class="ai-images">
    <input
      ref="fileInput"
      class="ai-images__file"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      multiple
      @change="onFileChange"
    />
    <el-tooltip :content="t('aiChat.addImage')" :trigger-keys="[]" placement="top">
      <el-button
        class="ai-images__trigger"
        :class="{ 'is-labeled': showLabel }"
        :text="compact"
        :size="compact ? 'small' : 'default'"
        :icon="ImagePlus"
        :disabled="disabled"
        :aria-label="t('aiChat.addImage')"
        @click="fileInput?.click()"
      >
        <template v-if="showLabel">{{ t('aiChat.mobileAttachPhoto') }}</template>
      </el-button>
    </el-tooltip>
    <span v-if="!compact" class="ai-images__notice">{{ t('aiChat.imageProviderNotice') }}</span>
    <div v-if="chat.images.value.length" class="ai-images__list">
      <div
        v-for="image in chat.images.value"
        :key="image.clientAttachmentId"
        class="ai-images__item"
      >
        <button
          type="button"
          class="ai-images__preview"
          :aria-label="t('aiChat.previewImage', { name: image.name })"
          @click="previewUrl = image.previewUrl"
        >
          <img :src="image.previewUrl" :alt="image.name" />
        </button>
        <div class="ai-images__detail">
          <span class="ai-images__name" :title="image.name">{{ image.name }}</span>
          <small>{{ statusLabel(image.status) }}</small>
        </div>
        <el-button
          text
          :icon="X"
          :disabled="disabled"
          :aria-label="t('aiChat.removeImage', { name: image.name })"
          @click="chat.removeImage(image)"
        />
      </div>
    </div>
    <el-dialog
      v-model="previewOpen"
      append-to-body
      :title="t('aiChat.imagePreviewTitle')"
      width="var(--dialog-w-md)"
    >
      <img
        v-if="previewUrl"
        class="ai-images__large"
        :src="previewUrl"
        :alt="t('aiChat.imagePreviewTitle')"
      />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ImagePlus, X } from '@lucide/vue'
  import type { AiImageDraft, useAiChatSession } from '@/composables/useAiChatSession'

  const props = defineProps<{
    chat: ReturnType<typeof useAiChatSession>
    disabled?: boolean
    compact?: boolean
    showLabel?: boolean
  }>()
  const { t } = useI18n({ useScope: 'global' })
  const fileInput = ref<HTMLInputElement | null>(null)
  const previewUrl = ref('')
  const previewOpen = computed({
    get: () => Boolean(previewUrl.value),
    set: (value: boolean) => {
      if (!value) previewUrl.value = ''
    },
  })

  function statusLabel(status: AiImageDraft['status']) {
    return t(`aiChat.imageStatus.${status}`)
  }

  function onFileChange(event: Event) {
    const input = event.target as HTMLInputElement
    void props.chat.addImages(Array.from(input.files ?? []))
    input.value = ''
  }

  function onPaste(event: ClipboardEvent) {
    if (props.disabled) return
    const clipboardItems = Array.from(event.clipboardData?.items ?? [])
    const imageItems = clipboardItems.filter(
      (item) => item.kind === 'file' && item.type.startsWith('image/'),
    )
    const convertedFiles = imageItems.map((item) => item.getAsFile())
    const files = convertedFiles.filter((file): file is File => file != null)
    if (!files.length) return
    event.preventDefault()
    void props.chat.addImages(files)
  }

  function onDrop(event: DragEvent) {
    if (props.disabled) return
    const files = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    )
    if (!files.length) return
    event.preventDefault()
    void props.chat.addImages(files)
  }

  function onDragOver(event: DragEvent) {
    if (!props.disabled && event.dataTransfer?.types.includes('Files')) event.preventDefault()
  }

  defineExpose({ onPaste, onDrop, onDragOver })
</script>

<style scoped>
  .ai-images {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }
  .ai-images__file {
    display: none;
  }
  .ai-images__trigger.is-labeled {
    padding: 0 11px;
    height: 28px;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-secondary);
    background: color-mix(in srgb, var(--surface-recessed) 66%, var(--color-bg-card));
  }
  .ai-images__trigger.is-labeled:hover {
    color: var(--color-text-primary);
    border-color: var(--color-border);
    background: var(--surface-recessed);
  }
  .ai-images__notice {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
  }
  .ai-images__list {
    display: flex;
    flex-basis: 100%;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }
  .ai-images__item {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    max-width: 100%;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    padding: var(--space-xs);
  }
  .ai-images__preview {
    width: 3.5rem;
    height: 3.5rem;
    flex: none;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: pointer;
  }
  .ai-images__preview img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: var(--radius-content);
  }
  .ai-images__detail {
    display: grid;
    min-width: 0;
    max-width: 10rem;
  }
  .ai-images__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ai-images__detail small {
    color: var(--color-text-tertiary);
  }
  .ai-images__preview:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
    border-radius: var(--radius-content);
  }
  .ai-images__large {
    display: block;
    max-width: 100%;
    max-height: 70dvh;
    margin: auto;
    object-fit: contain;
  }
</style>
