<template>
  <div class="m-json-card" :class="{ 'm-card': !flat, 'm-json-card--flat': flat }">
    <div class="m-json-card__head">
      <div class="m-json-card__title-group">
        <div class="m-card__title">{{ title }}</div>
        <span v-if="subtitle" class="m-json-card__subtitle">{{ subtitle }}</span>
      </div>
      <div v-if="hasContent" class="m-json-card__actions">
        <button
          v-if="isFlatObject"
          type="button"
          class="m-json-card__btn"
          :aria-pressed="showRaw"
          @click="showRaw = !showRaw"
        >
          {{ showRaw ? t('jsonPreview.modeTree') : t('jsonPreview.modeRaw') }}
        </button>
        <button
          type="button"
          class="m-json-card__btn"
          :aria-label="copied ? t('common.copied') : t('common.copy')"
          @click="onCopy"
        >
          <Check v-if="copied" :size="13" aria-hidden="true" />
          <Copy v-else :size="13" aria-hidden="true" />
          <span>{{ copied ? t('common.copied') : t('common.copy') }}</span>
        </button>
      </div>
    </div>

    <div v-if="!hasContent" class="m-json-card__empty">
      {{ emptyText || '—' }}
    </div>

    <div v-else-if="isFlatObject && !showRaw" class="m-card__meta m-json-card__kv">
      <template v-for="entry in entries" :key="entry.key">
        <details v-if="entry.collapsible" class="m-card__meta-wide m-json-card__fold">
          <summary class="m-json-card__fold-summary">
            <span class="m-json-card__key-group">
              <span class="m-card__meta-key">{{ entry.label || entry.key }}</span>
              <span v-if="entry.label" class="m-json-card__key-raw">{{ entry.key }}</span>
            </span>
            <span class="m-json-card__fold-hint">{{ entry.summaryHint }}</span>
          </summary>
          <div class="m-json-card__fold-body">
            <pre class="m-json-card__raw m-mono">{{ entry.pretty }}</pre>
            <button type="button" class="m-json-card__fold-copy" @click.stop="copyValue(entry.raw)">
              <Copy :size="12" aria-hidden="true" />
              <span>{{ t('common.copy') }}</span>
            </button>
          </div>
        </details>
        <div v-else class="m-card__meta-wide m-card__meta-inline">
          <span class="m-json-card__key-group">
            <span class="m-card__meta-key">{{ entry.label || entry.key }}</span>
            <span v-if="entry.label" class="m-json-card__key-raw">{{ entry.key }}</span>
          </span>
          <button
            type="button"
            class="m-copy-text m-json-card__val"
            :class="{ 'm-mono': entry.mono }"
            :aria-label="`${t('common.copy')} ${entry.label || entry.key}`"
            @click.stop="copyValue(entry.raw)"
          >
            {{ entry.display }}
          </button>
        </div>
      </template>
    </div>

    <pre v-else class="m-json-card__raw m-mono">{{ serialized }}</pre>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, Copy } from '@lucide/vue'
  import { safeParseJson } from '@/utils/safeJson'
  import { copyText } from '@/utils/clipboard'
  import { ElMessage } from 'element-plus'

  const props = defineProps<{
    title: string
    subtitle?: string
    data: unknown
    emptyText?: string
    flat?: boolean
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const showRaw = ref(false)
  const copied = ref(false)
  let copyTimer: ReturnType<typeof setTimeout> | undefined

  /** 过滤后端 Jackson JsonNode 被按 POJO 序列化泄漏的内部 getter（nodeType/containerNode/missingNode 等）。 */
  const JACKSON_NODE_META_KEYS = new Set([
    'array',
    'bigDecimal',
    'bigInteger',
    'binary',
    'boolean',
    'containerNode',
    'double',
    'empty',
    'float',
    'floatingPointNumber',
    'int',
    'integralNumber',
    'long',
    'missingNode',
    'nodeType',
    'null',
    'number',
    'object',
    'pojo',
    'short',
    'textual',
    'valueNode',
  ])

  function isJacksonNodePojoLeak(obj: Record<string, unknown>): boolean {
    const keys = Object.keys(obj)
    return (
      keys.length >= 6 &&
      'nodeType' in obj &&
      'containerNode' in obj &&
      'missingNode' in obj &&
      keys.every((k) => JACKSON_NODE_META_KEYS.has(k))
    )
  }

  const parsed = computed<unknown>(() => {
    const v = props.data
    if (v == null || v === '') return null
    let resolved: unknown = v
    if (typeof v === 'string') {
      const trimmed = v.trim()
      if (!trimmed) return null
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          resolved = safeParseJson(trimmed)
        } catch {
          resolved = trimmed
        }
      } else {
        resolved = trimmed
      }
    }
    if (
      resolved !== null &&
      typeof resolved === 'object' &&
      !Array.isArray(resolved) &&
      isJacksonNodePojoLeak(resolved as Record<string, unknown>)
    ) {
      return null
    }
    return resolved
  })

  const hasContent = computed(() => {
    const v = parsed.value
    if (v == null || v === '') return false
    if (Array.isArray(v)) return v.length > 0
    if (typeof v === 'object') return Object.keys(v as Record<string, unknown>).length > 0
    return true
  })

  const isFlatObject = computed(() => {
    const v = parsed.value
    return v !== null && typeof v === 'object' && !Array.isArray(v)
  })

  function resolveFieldLabel(key: string): string {
    const i18nKey = `mobile.jobDetail.jsonFieldLabels.${key}`
    if (!te(i18nKey)) return ''
    const label = t(i18nKey)
    return label && label !== key ? label : ''
  }

  interface KvEntry {
    key: string
    label: string
    display: string
    raw: string
    pretty: string
    mono: boolean
    collapsible: boolean
    summaryHint: string
  }

  const entries = computed<KvEntry[]>(() => {
    if (!isFlatObject.value) return []
    const obj = parsed.value as Record<string, unknown>
    return Object.entries(obj).map(([key, val]) => {
      const isObj = val !== null && typeof val === 'object'
      const raw = isObj ? JSON.stringify(val) : val == null ? '' : String(val)
      let display = raw === '' ? '—' : raw
      if (val === true) display = t('common.yes')
      else if (val === false) display = t('common.no')
      const mono = isObj || /^[A-Za-z0-9_.:/@-]+$/.test(raw)
      const collapsible = raw.length > 80 || (isObj && raw.length > 56)
      let pretty = raw
      if (isObj) {
        try {
          pretty = JSON.stringify(val, null, 2)
        } catch {
          pretty = raw
        }
      }
      let summaryHint = `${t('mobile.workflowRuns.expand')} · ${raw.length}B`
      if (Array.isArray(val)) {
        summaryHint = `[${val.length}] · ${t('mobile.workflowRuns.expand')}`
      } else if (isObj) {
        const count = Object.keys(val as Record<string, unknown>).length
        summaryHint = `{${count}} · ${t('mobile.workflowRuns.expand')}`
      }
      return {
        key,
        label: resolveFieldLabel(key),
        display,
        raw,
        pretty,
        mono,
        collapsible,
        summaryHint,
      }
    })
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

  async function onCopy() {
    if (!serialized.value) return
    const ok = await copyText(serialized.value)
    if (ok) {
      copied.value = true
      ElMessage.success(t('common.copied'))
      if (copyTimer) clearTimeout(copyTimer)
      copyTimer = setTimeout(() => {
        copied.value = false
      }, 1500)
    }
  }

  async function copyValue(val: string) {
    if (!val) return
    const ok = await copyText(val)
    if (ok) ElMessage.success(t('common.copied'))
  }

  onBeforeUnmount(() => {
    if (copyTimer) clearTimeout(copyTimer)
  })
</script>

<style scoped>
  .m-json-card--flat {
    padding: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  .m-json-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  .m-json-card__title-group {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
  }

  .m-json-card__subtitle {
    font-size: 11.5px;
    color: var(--ios-label-tertiary);
    font-weight: 400;
  }

  .m-json-card__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .m-json-card__btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid var(--ios-separator);
    background: var(--ios-fill-quaternary);
    color: var(--ios-label-secondary);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .m-json-card__btn:active {
    opacity: 0.7;
  }

  .m-json-card__empty {
    padding: 10px 4px 2px;
    font-size: 12.5px;
    color: var(--ios-label-tertiary);
    text-align: center;
  }

  .m-json-card__kv {
    margin-top: 0;
  }

  .m-json-card__key-group {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    min-width: 0;
    flex-shrink: 0;
  }

  .m-json-card__key-raw {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--ios-label-tertiary);
  }

  .m-json-card__val {
    min-height: 0;
    min-width: 0;
    padding: 0;
    text-align: end;
    font-size: 12.5px;
    color: var(--ios-label-primary);
    text-decoration: none;
    white-space: normal;
    word-break: break-all;
  }

  .m-json-card__fold {
    padding: 2px 0;
  }

  .m-json-card__fold-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    list-style: none;
  }

  .m-json-card__fold-summary::-webkit-details-marker {
    display: none;
  }

  .m-json-card__fold-hint {
    font-size: 12px;
    font-weight: 500;
    color: var(--ios-blue);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .m-json-card__fold-body {
    margin-top: 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-json-card__fold-copy {
    align-self: flex-end;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid var(--ios-separator);
    background: var(--ios-bg-elevated);
    color: var(--ios-label-secondary);
    font-family: inherit;
    font-size: 11.5px;
    cursor: pointer;
  }

  .m-json-card__raw {
    margin: 0;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--ios-fill-quaternary);
    color: var(--ios-label-primary);
    font-size: 11.5px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-break: break-all;
    max-height: 300px;
    overflow-y: auto;
  }
</style>
