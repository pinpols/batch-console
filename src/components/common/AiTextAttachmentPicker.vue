<template>
  <div class="ai-attachment">
    <input
      ref="input"
      class="ai-attachment__input"
      type="file"
      accept=".txt,.md,.log"
      multiple
      :aria-label="t('aiChat.attachText')"
      @change="selectFiles"
    />
    <el-tooltip
      :content="t('aiChat.attachText')"
      :trigger-keys="[]"
      :disabled="!compact"
      placement="top"
    >
      <el-button
        class="ai-attachment__trigger"
        :icon="Paperclip"
        text
        :size="compact ? 'small' : 'default'"
        :disabled="disabled || modelValue.length >= MAX_AI_TEXT_ATTACHMENTS"
        :aria-label="t('aiChat.attachText')"
        @click="input?.click()"
      >
        <template v-if="!compact">{{ t('aiChat.attachText') }}</template>
      </el-button>
    </el-tooltip>

    <div v-if="modelValue.length" class="ai-attachment__list">
      <div
        v-for="(item, idx) in modelValue"
        :key="`${item.name}-${idx}`"
        class="ai-attachment__selected"
      >
        <FileText :size="13" class="ai-attachment__file-icon" aria-hidden="true" />
        <span :title="item.name">{{ item.name }}</span>
        <el-button
          :icon="X"
          text
          size="small"
          :disabled="disabled"
          :aria-label="t('aiChat.removeAttachment')"
          @click="removeAt(idx)"
        />
      </div>
    </div>

    <span v-if="error" class="ai-attachment__error" role="alert">{{
      t(`aiChat.attachmentError.${error}`)
    }}</span>
    <small v-if="modelValue.length && !compact" class="ai-attachment__note">{{
      t('aiChat.attachmentRetention')
    }}</small>
  </div>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { FileText, Paperclip, X } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import {
    AiTextAttachmentError,
    MAX_AI_TEXT_ATTACHMENTS,
    readAiTextAttachment,
    type AiTextAttachment,
  } from '@/utils/aiTextAttachment'

  const props = defineProps<{
    modelValue: AiTextAttachment[]
    disabled?: boolean
    contextRevision?: number
    compact?: boolean
  }>()
  const emit = defineEmits<{ 'update:modelValue': [value: AiTextAttachment[]] }>()
  const { t } = useI18n({ useScope: 'global' })
  const input = ref<HTMLInputElement | null>(null)
  const error = ref<AiTextAttachmentError['reason'] | null>(null)
  const tenant = useTenantStore()
  const reading = ref(false)
  const readSequence = ref(0)
  useTenantChangeGuard(
    () => reading.value,
    () => ({ reading: reading.value, sequence: readSequence.value }),
  )
  watch(
    [() => tenant.revision, () => props.contextRevision],
    () => {
      readSequence.value += 1
      reading.value = false
      error.value = null
    },
    { flush: 'sync' },
  )
  onBeforeUnmount(() => {
    readSequence.value += 1
  })

  function removeAt(index: number) {
    error.value = null
    emit(
      'update:modelValue',
      props.modelValue.filter((_, idx) => idx !== index),
    )
  }

  async function addFiles(files: File[]) {
    if (props.disabled || !files.length) return
    const remainingSlots = MAX_AI_TEXT_ATTACHMENTS - props.modelValue.length
    if (remainingSlots <= 0) {
      error.value = 'count'
      return
    }
    const sequence = ++readSequence.value
    const tenantRevision = tenant.revision
    const contextRevision = props.contextRevision
    const isCurrent = () =>
      sequence === readSequence.value &&
      tenant.revision === tenantRevision &&
      props.contextRevision === contextRevision

    const toProcess = files.slice(0, remainingSlots)
    let nextError: AiTextAttachmentError['reason'] | null =
      files.length > remainingSlots ? 'count' : null
    const added: AiTextAttachment[] = []
    reading.value = true
    try {
      for (const file of toProcess) {
        try {
          const result = await readAiTextAttachment(file)
          if (!isCurrent()) return
          added.push(result)
        } catch (cause) {
          if (!isCurrent()) return
          nextError = cause instanceof AiTextAttachmentError ? cause.reason : 'encoding'
          break
        }
      }
      if (!isCurrent()) return
      if (added.length) {
        emit('update:modelValue', [...props.modelValue, ...added])
      }
      error.value = nextError
    } finally {
      if (isCurrent()) reading.value = false
    }
  }

  async function selectFiles(event: Event) {
    const target = event.target as HTMLInputElement
    const files = Array.from(target.files ?? [])
    target.value = ''
    await addFiles(files)
  }

  defineExpose({ addFiles })
</script>

<style scoped>
  .ai-attachment {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }
  .ai-attachment__input {
    display: none;
  }
  .ai-attachment__list {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    max-width: 100%;
  }
  .ai-attachment__selected {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px 2px 8px;
    border: 1px solid var(--color-border-light);
    border-radius: 999px;
    background: var(--surface-recessed);
    font-size: var(--font-size-xs);
    min-width: 0;
    max-width: 100%;
  }
  .ai-attachment__file-icon {
    flex: none;
    color: var(--color-primary-text);
  }
  .ai-attachment__selected span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 140px;
  }
  .ai-attachment__error {
    color: var(--color-danger);
    font-size: var(--font-size-sm);
  }
  .ai-attachment__note {
    flex-basis: 100%;
    color: var(--color-text-secondary);
  }
</style>
