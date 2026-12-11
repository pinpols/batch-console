<template>
  <div class="ai-attachment">
    <input
      ref="input"
      class="ai-attachment__input"
      type="file"
      accept=".txt,.md,.log"
      :aria-label="t('aiChat.attachText')"
      @change="selectFile"
    />
    <el-tooltip
      v-if="!modelValue"
      :content="t('aiChat.attachText')"
      :trigger-keys="[]"
      :disabled="!compact"
      placement="top"
    >
      <el-button
        class="ai-attachment__trigger"
        :class="{ 'is-labeled': showLabel }"
        :icon="Paperclip"
        text
        :size="compact ? 'small' : 'default'"
        :disabled="disabled"
        :aria-label="t('aiChat.attachText')"
        @click="input?.click()"
      >
        <template v-if="showLabel">{{ t('aiChat.attachShort') }}</template>
        <template v-else-if="!compact">{{ t('aiChat.attachText') }}</template>
      </el-button>
    </el-tooltip>
    <div v-else class="ai-attachment__selected">
      <FileText :size="13" class="ai-attachment__file-icon" aria-hidden="true" />
      <span :title="modelValue.name">{{ modelValue.name }}</span>
      <el-button
        :icon="X"
        text
        size="small"
        :disabled="disabled"
        :aria-label="t('aiChat.removeAttachment')"
        @click="emit('update:modelValue', null)"
      />
    </div>
    <span v-if="error" class="ai-attachment__error" role="alert">{{
      t(`aiChat.attachmentError.${error}`)
    }}</span>
    <small v-if="modelValue && !compact" class="ai-attachment__note">{{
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
    readAiTextAttachment,
    type AiTextAttachment,
  } from '@/utils/aiTextAttachment'

  const props = defineProps<{
    modelValue: AiTextAttachment | null
    disabled?: boolean
    contextRevision?: number
    compact?: boolean
    showLabel?: boolean
  }>()
  const emit = defineEmits<{ 'update:modelValue': [value: AiTextAttachment | null] }>()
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

  async function selectFile(event: Event) {
    const target = event.target as HTMLInputElement
    const file = target.files?.[0]
    target.value = ''
    if (!file) return
    const sequence = ++readSequence.value
    const tenantRevision = tenant.revision
    const contextRevision = props.contextRevision
    const isCurrent = () =>
      sequence === readSequence.value &&
      tenant.revision === tenantRevision &&
      props.contextRevision === contextRevision
    reading.value = true
    try {
      const result = await readAiTextAttachment(file)
      if (!isCurrent()) return
      emit('update:modelValue', result)
      error.value = null
    } catch (cause) {
      if (!isCurrent()) return
      error.value = cause instanceof AiTextAttachmentError ? cause.reason : 'encoding'
    } finally {
      if (isCurrent()) reading.value = false
    }
  }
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
  .ai-attachment__trigger.is-labeled {
    padding: 0 11px;
    height: 28px;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-secondary);
    background: color-mix(in srgb, var(--surface-recessed) 66%, var(--color-bg-card));
  }
  .ai-attachment__trigger.is-labeled:hover {
    color: var(--color-text-primary);
    border-color: var(--color-border);
    background: var(--surface-recessed);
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
    max-width: 160px;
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
