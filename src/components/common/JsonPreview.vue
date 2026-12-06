<template>
  <div class="json-preview" :class="{ 'json-preview--inline': inline }">
    <div v-if="$slots.summary" class="json-preview__summary">
      <slot name="summary" :data="parsed" />
    </div>
    <button
      v-if="!inline && copyable && hasContent"
      class="json-preview__copy"
      type="button"
      :title="copied ? t('common.copied') : t('common.copy')"
      @click="copy"
    >
      <el-icon :size="14"><component :is="copied ? Check : DocumentCopy" /></el-icon>
    </button>
    <div v-if="!hasContent" class="json-preview__empty">—</div>
    <JsonNode
      v-else
      :key="String(initiallyOpen)"
      :value="parsed"
      :depth="0"
      :is-last="true"
      :initially-open="initiallyOpen"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { copyText } from '@/utils/clipboard'
  import { ElIcon } from 'element-plus'
  import { Copy as DocumentCopy, Check } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import JsonNode from './JsonNode.vue'

  const props = withDefaults(
    defineProps<{
      data: unknown
      copyable?: boolean
      inline?: boolean
      initiallyOpen?: boolean
    }>(),
    { copyable: true, inline: false, initiallyOpen: true },
  )

  const { t } = useI18n({ useScope: 'global' })
  const copied = ref(false)

  // 把 data 归一为可遍历值:object/array 原样、JSON 字符串先 parse、其他原值
  const parsed = computed(() => {
    const v = props.data
    if (v == null || v === '') return null
    if (typeof v === 'string') {
      const trimmed = v.trim()
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          return JSON.parse(trimmed)
        } catch {
          return v
        }
      }
      return v
    }
    return v
  })

  const hasContent = computed(() => {
    const v = parsed.value
    if (v == null) return false
    if (typeof v === 'string') return v.length > 0
    return true
  })

  const serialized = computed(() => {
    const v = parsed.value
    if (v == null) return ''
    if (typeof v === 'string') return v
    try {
      return JSON.stringify(v, null, 2)
    } catch {
      return String(v)
    }
  })

  async function copy() {
    if (await copyText(serialized.value)) {
      copied.value = true
      setTimeout(() => (copied.value = false), 1500)
    }
  }
</script>

<style scoped>
  .json-preview {
    position: relative;
    font-family:
      ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Monaco, Consolas, 'Liberation Mono',
      'Courier New', monospace;
    font-size: 12px;
    line-height: 1.6;
    color: var(--color-text-primary);
    background: var(--color-bg-subtle, #fafbfc);
    border: 1px solid var(--color-border-light);
    border-radius: 10px;
    padding: 10px 42px 10px 12px;
    overflow: auto;
    max-height: 480px;
  }

  html.dark .json-preview {
    background: rgb(255 255 255 / 3%);
    border-color: rgb(255 255 255 / 8%);
  }

  .json-preview--inline {
    padding: 4px 8px;
    max-height: none;
    background: transparent;
    border: none;
  }

  .json-preview__empty {
    color: var(--color-text-tertiary);
  }

  .json-preview__summary {
    margin-bottom: 8px;
    padding-bottom: 8px;
    border-bottom: 1px dashed var(--color-border-light);
    font-family: var(--font-family-base, system-ui, sans-serif);
    font-size: 12.5px;
    color: var(--color-text-secondary);
  }

  .json-preview__copy {
    position: absolute;
    top: 8px;
    right: 8px;
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    border: 0;
    border-radius: 8px;
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: var(--color-primary);
    z-index: 1;
    transition:
      background-color 0.15s ease,
      transform 0.12s ease;
  }

  .json-preview__copy:hover {
    background: color-mix(in srgb, var(--color-primary) 18%, transparent);
  }

  .json-preview__copy:active {
    transform: scale(0.92);
  }

  html.dark .json-preview__copy {
    background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  }
</style>
