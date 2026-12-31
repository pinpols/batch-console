<template>
  <div class="text-inspect-card" @click.stop>
    <header class="text-inspect-card__head">
      <div class="text-inspect-card__meta">
        <span class="text-inspect-card__title">{{ resolvedTitle }}</span>
        <span class="text-inspect-card__count">{{
          t('common.charCount', { n: text.length })
        }}</span>
      </div>
      <div class="text-inspect-card__actions">
        <button
          v-if="hasStructuredView"
          type="button"
          class="text-inspect-card__btn"
          :class="{ 'is-active': viewMode === 'structured' }"
          @click.stop="toggleViewMode"
        >
          <el-icon class="text-inspect-card__icon"><Braces /></el-icon>
          <span>{{
            viewMode === 'structured' ? t('common.rawText') : t('common.structuredView')
          }}</span>
        </button>
        <button
          v-if="copyable"
          type="button"
          class="text-inspect-card__btn"
          :class="{ 'is-copied': justCopied }"
          :aria-label="t('common.copy')"
          @click.stop="handleCopy"
        >
          <el-icon class="text-inspect-card__icon">
            <Check v-if="justCopied" />
            <Copy v-else />
          </el-icon>
          <span>{{ justCopied ? t('common.copied') : t('common.copy') }}</span>
        </button>
      </div>
    </header>

    <!-- 结构化视图：JSON 对象 / 键值串 → 清晰两列 Key-Value 清单 -->
    <div
      v-if="viewMode === 'structured' && analyzed.entries.length > 0"
      ref="bodyRef"
      class="text-inspect-card__body text-inspect-card__body--structured"
      role="region"
      :aria-label="resolvedTitle"
      tabindex="0"
    >
      <dl class="text-inspect-kv">
        <div v-for="entry in analyzed.entries" :key="entry.key" class="text-inspect-kv__row">
          <dt class="text-inspect-kv__key">{{ entry.key }}</dt>
          <dd class="text-inspect-kv__val" :class="{ 'is-mono': entry.mono }">
            {{ entry.value }}
          </dd>
        </div>
      </dl>
    </div>

    <!-- 结构化视图：标量 JSON 数组 → 清晰标签流 -->
    <div
      v-else-if="viewMode === 'structured' && analyzed.items.length > 0"
      ref="bodyRef"
      class="text-inspect-card__body text-inspect-card__body--structured"
      role="region"
      :aria-label="resolvedTitle"
      tabindex="0"
    >
      <div class="text-inspect-pills">
        <span
          v-for="(item, idx) in analyzed.items"
          :key="`${idx}-${item}`"
          class="text-inspect-pill"
        >
          {{ item }}
        </span>
      </div>
    </div>

    <!-- 结构化视图：错误码 + 摘要 + 堆栈分离展示 -->
    <div
      v-else-if="viewMode === 'structured' && analyzed.errorInfo"
      ref="bodyRef"
      class="text-inspect-card__body text-inspect-card__body--error"
      role="region"
      :aria-label="resolvedTitle"
      tabindex="0"
    >
      <div v-if="analyzed.errorInfo.code" class="text-inspect-error__code">
        {{ analyzed.errorInfo.code }}
      </div>
      <div v-if="analyzed.errorInfo.summary" class="text-inspect-error__summary">
        {{ analyzed.errorInfo.summary }}
      </div>
      <pre v-if="analyzed.errorInfo.detail" class="text-inspect-error__detail">{{
        analyzed.errorInfo.detail
      }}</pre>
    </div>

    <!-- 原文 / 代码 / JSON 格式化视图 -->
    <div
      v-else
      ref="bodyRef"
      class="text-inspect-card__body"
      :class="{ 'text-inspect-card__body--code': useCodeSurface }"
      role="region"
      :aria-label="resolvedTitle"
      tabindex="0"
    >
      {{ rawDisplayContent }}
    </div>
  </div>
</template>

<script setup lang="ts">
  import { Braces, Check, Copy } from '@lucide/vue'
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useCopy } from '@/composables/useCopy'
  import { analyzeTextContent } from './textOverflow'

  const props = withDefaults(
    defineProps<{
      text: string
      title?: string
      copyable?: boolean
      code?: boolean
    }>(),
    {
      title: '',
      copyable: true,
      code: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const { copy: copyText } = useCopy()

  const bodyRef = ref<HTMLElement>()
  const justCopied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  const analyzed = computed(() => analyzeTextContent(props.text))
  const hasStructuredView = computed(
    () =>
      analyzed.value.entries.length > 0 ||
      analyzed.value.items.length > 0 ||
      Boolean(analyzed.value.errorInfo),
  )

  const viewMode = ref<'structured' | 'raw'>(hasStructuredView.value ? 'structured' : 'raw')

  watch(
    () => props.text,
    () => {
      viewMode.value = hasStructuredView.value ? 'structured' : 'raw'
    },
  )

  const resolvedTitle = computed(() => props.title.trim() || t('common.viewFullValue'))
  const rawDisplayContent = computed(() => analyzed.value.formattedJson ?? props.text)
  const useCodeSurface = computed(
    () =>
      props.code ||
      Boolean(analyzed.value.formattedJson) ||
      analyzed.value.kind === 'path' ||
      analyzed.value.kind === 'error',
  )

  function toggleViewMode() {
    viewMode.value = viewMode.value === 'structured' ? 'raw' : 'structured'
  }

  function handleCopy() {
    const valueToCopy =
      viewMode.value === 'raw' && analyzed.value.formattedJson
        ? analyzed.value.formattedJson
        : props.text
    void copyText(valueToCopy)
    justCopied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      justCopied.value = false
    }, 1600)
  }

  function focusBody() {
    bodyRef.value?.focus()
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })

  defineExpose({ focusBody })
</script>

<style scoped>
  .text-inspect-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .text-inspect-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .text-inspect-card__meta {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }

  .text-inspect-card__title {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .text-inspect-card__count {
    flex: none;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .text-inspect-card__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }

  .text-inspect-card__btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 24px;
    padding: 2px 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1.3;
    cursor: pointer;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .text-inspect-card__btn:hover,
  .text-inspect-card__btn:focus-visible {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 38%, transparent);
    background: color-mix(in srgb, var(--color-primary) 7%, transparent);
  }

  .text-inspect-card__btn.is-active {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 36%, transparent);
    background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  }

  .text-inspect-card__btn.is-copied {
    color: var(--color-success-text);
    border-color: color-mix(in srgb, var(--color-success) 38%, transparent);
    background: color-mix(in srgb, var(--color-success) 9%, transparent);
  }

  .text-inspect-card__btn:focus-visible,
  .text-inspect-card__body:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }

  .text-inspect-card__icon {
    font-size: 13px;
  }

  .text-inspect-card__body {
    max-height: 40dvh;
    overflow-y: auto;
    overflow-wrap: anywhere;
    word-break: break-word;
    white-space: pre-wrap;
    font-size: var(--font-size-sm);
    line-height: 1.6;
    color: var(--color-text-primary);
    user-select: text;
    border-radius: var(--radius-sm);
  }

  .text-inspect-card__body--code {
    padding: 8px 10px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.55;
  }

  .text-inspect-card__body--structured,
  .text-inspect-card__body--error {
    white-space: normal;
  }

  .text-inspect-kv {
    display: flex;
    flex-direction: column;
    gap: 0;
    margin: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm);
    overflow: hidden;
  }

  .text-inspect-kv__row {
    display: grid;
    grid-template-columns: minmax(84px, 34%) minmax(0, 1fr);
    gap: 10px;
    padding: 6px 10px;
    border-bottom: 1px solid var(--color-border-light);
    align-items: baseline;
  }

  .text-inspect-kv__row:last-child {
    border-bottom: 0;
  }

  .text-inspect-kv__row:nth-child(even) {
    background: var(--color-bg-subtle);
  }

  .text-inspect-kv__key {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-weight: 500;
    overflow-wrap: anywhere;
  }

  .text-inspect-kv__val {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .text-inspect-kv__val.is-mono {
    font-family: var(--font-mono);
  }

  .text-inspect-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .text-inspect-pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }

  .text-inspect-error__code {
    display: inline-flex;
    align-items: center;
    margin-bottom: 6px;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    border: 1px solid color-mix(in srgb, var(--color-danger) 28%, transparent);
    background: color-mix(in srgb, var(--color-danger) 8%, transparent);
    color: var(--color-danger-text);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .text-inspect-error__summary {
    font-size: var(--font-size-sm);
    line-height: 1.55;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }

  .text-inspect-error__detail {
    margin: 8px 0 0;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-secondary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  @media (prefers-reduced-motion: reduce) {
    .text-inspect-card__btn {
      transition: none;
    }
  }
</style>
