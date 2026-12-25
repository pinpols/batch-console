<template>
  <div class="json-preview" :class="{ 'json-preview--inline': inline }">
    <div v-if="$slots.summary" class="json-preview__summary">
      <slot name="summary" :data="parsed" />
    </div>

    <!-- 吸顶轻量工具栏：不随正文滚出视口，不再用绝对定位遮挡右侧 JSON 文本 -->
    <div v-if="showHeader" class="json-preview__header">
      <div class="json-preview__meta">
        <span v-if="rootBadge" class="json-preview__badge">{{ rootBadge }}</span>
        <span v-if="isMalformedJson" class="json-preview__badge json-preview__badge--warn">
          {{ t('jsonPreview.invalidHint') }}
        </span>
        <span v-if="byteSizeLabel" class="json-preview__size">{{ byteSizeLabel }}</span>
      </div>
      <div class="json-preview__actions">
        <div v-if="isStructured && !treeOnly" class="json-preview__mode" role="group">
          <button
            type="button"
            class="json-preview__mode-btn"
            :class="{ 'is-active': viewMode === 'tree' }"
            @click="viewMode = 'tree'"
          >
            {{ t('jsonPreview.modeTree') }}
          </button>
          <button
            type="button"
            class="json-preview__mode-btn"
            :class="{ 'is-active': viewMode === 'raw' }"
            @click="viewMode = 'raw'"
          >
            {{ t('jsonPreview.modeRaw') }}
          </button>
        </div>
        <button
          v-if="isStructured && viewMode === 'tree'"
          class="json-preview__btn"
          type="button"
          :title="allExpanded ? t('common.collapseAll') : t('common.expandAll')"
          :aria-label="allExpanded ? t('common.collapseAll') : t('common.expandAll')"
          @click="toggleExpandAll"
        >
          <el-icon :size="14">
            <component :is="allExpanded ? ChevronsDownUp : ChevronsUpDown" />
          </el-icon>
        </button>
        <button
          v-if="copyable"
          class="json-preview__btn json-preview__copy"
          type="button"
          :title="copied ? t('common.copied') : t('common.copy')"
          :aria-label="copied ? t('common.copied') : t('common.copy')"
          @click="copy"
        >
          <el-icon :size="14"><component :is="copied ? Check : DocumentCopy" /></el-icon>
        </button>
      </div>
    </div>

    <div class="json-preview__body">
      <div v-if="!hasContent" class="json-preview__empty">—</div>
      <pre v-else-if="viewMode === 'raw' || !isStructured" class="json-preview__raw">{{
        serialized
      }}</pre>
      <JsonNode
        v-else
        :key="treeKey"
        :value="parsed"
        :depth="0"
        :is-last="true"
        :initially-open="initiallyOpen"
      />
    </div>
    <span class="sr-only" aria-live="polite">{{ copied ? t('common.copied') : '' }}</span>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, provide, ref, watch } from 'vue'
  import { copyText } from '@/utils/clipboard'
  import { safeParseJson } from '@/utils/safeJson'
  import { ElIcon, ElMessage } from 'element-plus'
  import { Check, ChevronsDownUp, ChevronsUpDown, Copy as DocumentCopy } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import JsonNode from './JsonNode.vue'
  import { JSON_PREVIEW_EXPAND_KEY, type JsonExpandCommand } from './jsonPreviewContext'

  const props = withDefaults(
    defineProps<{
      data: unknown
      copyable?: boolean
      inline?: boolean
      initiallyOpen?: boolean
      defaultExpandAll?: boolean
      treeOnly?: boolean
    }>(),
    {
      copyable: true,
      inline: false,
      initiallyOpen: true,
      defaultExpandAll: false,
      treeOnly: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const copied = ref(false)
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalEnumPreference } from '@/composables/useLocalPreference'

  const storedViewMode = useLocalEnumPreference<'tree' | 'raw'>(
    STORAGE_KEYS.jsonPreviewViewMode,
    ['tree', 'raw'],
    'tree',
  )
  const viewMode = computed<'tree' | 'raw'>({
    get: () => (props.treeOnly ? 'tree' : storedViewMode.value),
    set: (val) => {
      if (!props.treeOnly) storedViewMode.value = val
    },
  })
  const dataVersion = ref(0)
  const allExpanded = ref(props.defaultExpandAll)
  const expandCommand = ref<JsonExpandCommand>({
    version: props.defaultExpandAll ? 1 : 0,
    expanded: props.defaultExpandAll || props.initiallyOpen,
  })
  let copyTimer: ReturnType<typeof setTimeout> | undefined
  provide(JSON_PREVIEW_EXPAND_KEY, expandCommand)

  function decodeHtmlEntities(text: string): string {
    return text
      .replace(/&quot;|&#34;/g, '"')
      .replace(/&#39;|&#x27;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
  }

  /** 判断当前树是否在默认展开策略（根节点 + ≤10 项的第 2 层子容器）下已完全展开，以此同步按钮态。 */
  function isShallowTree(val: unknown, depth = 0): boolean {
    if (val === null || typeof val !== 'object') return true
    const children = Array.isArray(val) ? val : Object.values(val as Record<string, unknown>)
    if (children.length === 0) return true
    if (depth >= 2) return false
    if (depth === 1 && children.length > 10) return false
    return children.every((child) => isShallowTree(child, depth + 1))
  }

  const parsedResult = computed<{ value: unknown; malformed: boolean }>(() => {
    const v = props.data
    if (v == null || v === '') return { value: null, malformed: false }
    if (typeof v === 'string') {
      const trimmed = v.trim()
      if (!trimmed) return { value: null, malformed: false }
      const looksLikeJson =
        trimmed.startsWith('{') ||
        trimmed.startsWith('[') ||
        trimmed.startsWith('&quot;') ||
        trimmed.includes('&quot;')
      if (looksLikeJson) {
        const direct = safeParseJson(trimmed)
        if (direct !== trimmed && typeof direct === 'object' && direct !== null) {
          return { value: direct, malformed: false }
        }
        const decoded = decodeHtmlEntities(trimmed)
        if (decoded !== trimmed) {
          const parsedDecoded = safeParseJson(decoded)
          if (
            parsedDecoded !== decoded &&
            typeof parsedDecoded === 'object' &&
            parsedDecoded !== null
          ) {
            return { value: parsedDecoded, malformed: false }
          }
        }
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          return { value: v, malformed: true }
        }
      }
      return { value: v, malformed: false }
    }
    return { value: v, malformed: false }
  })

  const parsed = computed(() => parsedResult.value.value)
  const isMalformedJson = computed(() => parsedResult.value.malformed)

  const hasContent = computed(() => {
    const v = parsed.value
    if (v == null) return false
    if (typeof v === 'string') return v.length > 0
    return true
  })

  const isStructured = computed(() => parsed.value !== null && typeof parsed.value === 'object')

  const treeKey = computed(() => `${String(props.initiallyOpen)}-${dataVersion.value}`)

  watch(
    () => props.data,
    () => {
      dataVersion.value += 1
      expandCommand.value = { version: 0, expanded: props.initiallyOpen }
      allExpanded.value = props.initiallyOpen && isShallowTree(parsed.value)
    },
    { immediate: true },
  )

  function toggleExpandAll() {
    allExpanded.value = !allExpanded.value
    expandCommand.value = {
      version: expandCommand.value.version + 1,
      expanded: allExpanded.value,
    }
  }

  const rootBadge = computed(() => {
    const v = parsed.value
    if (!isStructured.value || v === null) return ''
    if (Array.isArray(v)) return `[ ${t('jsonPreview.itemsCount', { n: v.length })} ]`
    return `{ ${t('jsonPreview.keysCount', { n: Object.keys(v as Record<string, unknown>).length })} }`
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

  const byteSizeLabel = computed(() => {
    if (!hasContent.value) return ''
    const len = serialized.value.length
    if (len < 128) return ''
    if (len < 1024) return `${len} B`
    return `${(len / 1024).toFixed(1)} KB`
  })

  const showHeader = computed(
    () =>
      !props.inline &&
      hasContent.value &&
      (isStructured.value || props.copyable || isMalformedJson.value),
  )

  async function copy() {
    const ok = await copyText(serialized.value)
    if (!ok) {
      ElMessage.warning(t('jsonPreview.copyFailed'))
      return
    }
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
      copyTimer = undefined
    }, 1500)
  }

  onBeforeUnmount(() => {
    if (copyTimer) clearTimeout(copyTimer)
  })
</script>

<style scoped>
  .json-preview {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 100%;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.65;
    font-variant-numeric: tabular-nums;
    font-variant-ligatures: none;
    color: var(--color-text-primary);
    background: var(--surface-recessed);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    overflow: hidden;
    max-height: min(480px, 55dvh);
  }

  .json-preview--inline {
    max-height: none;
    background: transparent;
    border: none;
    border-radius: 0;
  }

  .json-preview__summary {
    flex: 0 0 auto;
    padding: 8px 12px;
    border-bottom: 1px dashed var(--color-border-light);
    font-family: var(--font-sans);
    font-size: 12.5px;
    color: var(--color-text-secondary);
  }

  .json-preview__header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 8px 5px 12px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 72%, var(--surface-recessed));
    font-family: var(--font-sans);
  }

  .json-preview__meta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
  }

  .json-preview__badge {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: 5px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 500;
    line-height: 1.5;
  }

  .json-preview__badge--warn {
    border-color: color-mix(in srgb, var(--color-warning) 36%, transparent);
    background: var(--color-warning-light);
    color: var(--color-warning-text);
    font-family: var(--font-sans);
  }

  .json-preview__size {
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
  }

  .json-preview__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .json-preview__mode {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: 6px;
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    margin-right: 2px;
  }

  .json-preview__mode-btn {
    padding: 1px 7px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--color-text-secondary);
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
    font-weight: 500;
    line-height: 1.5;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-preview__mode-btn:hover {
    color: var(--color-text-primary);
  }

  .json-preview__mode-btn.is-active {
    background: var(--color-bg-card);
    color: var(--color-primary-text);
    font-weight: 600;
    box-shadow: var(--shadow-card);
  }

  .json-preview__mode-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .json-preview__btn {
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: 6px;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: var(--color-primary-text);
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-preview__btn:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: var(--color-primary-soft);
  }

  .json-preview__btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .json-preview__btn:active {
    transform: scale(0.93);
  }

  .json-preview__body {
    flex: 1 1 auto;
    min-height: 0;
    padding: 10px 12px;
    overflow: auto;
    white-space: normal;
  }

  .json-preview--inline .json-preview__body {
    padding: 4px 6px;
  }

  .json-preview__raw {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.65;
    font-variant-ligatures: none;
    color: var(--color-text-primary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .json-preview__empty {
    color: var(--color-text-tertiary);
  }

  @media (prefers-reduced-motion: reduce) {
    .json-preview__mode-btn,
    .json-preview__btn {
      transition: none;
    }

    .json-preview__btn:active {
      transform: none;
    }
  }
</style>
