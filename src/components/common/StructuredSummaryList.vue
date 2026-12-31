<template>
  <div
    v-if="entries.length > 0 || objectRows.length > 0"
    class="structured-summary"
    :class="`structured-summary--${layout}`"
  >
    <dl v-if="entries.length > 0" class="structured-summary__grid">
      <div v-for="item in entries" :key="item.key" class="structured-summary__item">
        <dt class="structured-summary__label">{{ item.label }}</dt>
        <dd class="structured-summary__val" :class="{ 'is-mono': item.mono }">
          {{ item.value }}
        </dd>
      </div>
    </dl>

    <div v-if="objectRows.length > 0" class="structured-summary__rows">
      <dl v-for="(rowEntries, idx) in objectRows" :key="idx" class="structured-summary__row-card">
        <div v-for="item in rowEntries" :key="item.key" class="structured-summary__item">
          <dt class="structured-summary__label">{{ item.label }}</dt>
          <dd class="structured-summary__val" :class="{ 'is-mono': item.mono }">
            {{ item.value }}
          </dd>
        </div>
      </dl>
    </div>

    <p v-if="truncationInfo" class="structured-summary__truncated">
      {{ t('common.summaryTruncatedHint', truncationInfo) }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { displayTimezone } from '@/constants/timezone'
  import { fmtDatetime } from '@/utils/datetime'
  import { parseJsonSafe } from '@/utils/safeJson'

  const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/

  interface SummaryEntry {
    key: string
    label: string
    value: string
    mono: boolean
  }

  const COLLECTION_KEYS = new Set(['items', 'dependencies', 'content', 'rows', 'list', 'targets'])
  const PAGINATION_META_KEYS = new Set([
    'total',
    'totalElements',
    'pageNo',
    'page',
    'pageSize',
    'size',
    'hasMore',
    'nextCursor',
  ])

  const props = withDefaults(
    defineProps<{
      data: unknown
      labelMap?: Record<string, string>
      layout?: 'cards' | 'list'
      maxItems?: number
    }>(),
    {
      labelMap: () => ({}),
      layout: 'list',
      maxItems: 16,
    },
  )

  const { t } = useI18n({ useScope: 'global' })

  function parsePayload(input: unknown): unknown {
    if (input == null) return null
    if (typeof input === 'string') {
      const trimmed = input.trim()
      if (!trimmed) return null
      try {
        return parseJsonSafe(trimmed)
      } catch {
        return null
      }
    }
    return input
  }

  function formatScalar(val: unknown): { text: string; mono: boolean } | null {
    if (val === null || val === undefined || val === '') return null
    if (typeof val === 'boolean') {
      return { text: val ? t('common.yes') : t('common.no'), mono: false }
    }
    if (typeof val === 'number') {
      return { text: String(val), mono: true }
    }
    if (typeof val === 'string') {
      const trimmed = val.trim()
      if (!trimmed) return null
      if (ISO_INSTANT_RE.test(trimmed)) {
        return { text: fmtDatetime(trimmed, displayTimezone.value), mono: true }
      }
      const isCodeLike = /^[a-zA-Z0-9_.:/-]{4,}$/.test(trimmed)
      return { text: trimmed, mono: isCodeLike }
    }
    if (Array.isArray(val)) {
      if (val.length === 0) return { text: '0', mono: true }
      const allPrimitive = val.every(
        (x) => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean',
      )
      if (allPrimitive && val.length <= 4) {
        return { text: val.map(String).join(', '), mono: false }
      }
      return { text: t('common.summaryItemCount', { n: val.length }), mono: true }
    }
    if (typeof val === 'object') {
      const keys = Object.keys(val as Record<string, unknown>)
      return { text: t('common.summaryItemCount', { n: keys.length }), mono: true }
    }
    return null
  }

  function extractEntriesWithCount(
    obj: Record<string, unknown>,
    skipKeys?: Set<string>,
  ): { items: SummaryEntry[]; total: number } {
    const items: SummaryEntry[] = []
    let total = 0
    for (const [key, rawVal] of Object.entries(obj)) {
      if (skipKeys?.has(key)) continue
      const formatted = formatScalar(rawVal)
      if (!formatted) continue
      total += 1
      if (items.length < props.maxItems) {
        items.push({
          key,
          label: props.labelMap[key] ?? key,
          value: formatted.text,
          mono: formatted.mono,
        })
      }
    }
    return { items, total }
  }

  function isRecordArray(val: unknown): val is Array<Record<string, unknown>> {
    return (
      Array.isArray(val) &&
      val.length > 0 &&
      val.every((item) => item !== null && typeof item === 'object' && !Array.isArray(item))
    )
  }

  const normalized = computed(() => {
    const payload = parsePayload(props.data)
    if (isRecordArray(payload)) {
      const allRows = payload
        .map((item) => extractEntriesWithCount(item).items)
        .filter((row) => row.length > 0)
      const shownRows = allRows.slice(0, props.maxItems)
      return {
        entries: [] as SummaryEntry[],
        objectRows: shownRows,
        truncationInfo:
          allRows.length > shownRows.length
            ? { shown: shownRows.length, total: allRows.length }
            : null,
      }
    }
    if (payload !== null && typeof payload === 'object' && !Array.isArray(payload)) {
      const obj = payload as Record<string, unknown>
      const unpackedKeys = new Set<string>()
      const objectRows: SummaryEntry[][] = []
      let totalObjectRows = 0
      for (const [key, val] of Object.entries(obj)) {
        if (COLLECTION_KEYS.has(key) && isRecordArray(val)) {
          unpackedKeys.add(key)
          for (let i = 0; i < val.length; i += 1) {
            const row = extractEntriesWithCount(val[i]).items
            if (row.length === 0) continue
            totalObjectRows += 1
            if (i < props.maxItems) objectRows.push(row)
          }
        }
      }
      if (unpackedKeys.size > 0) {
        for (const metaKey of PAGINATION_META_KEYS) unpackedKeys.add(metaKey)
      }
      const extracted = extractEntriesWithCount(obj, unpackedKeys)
      const totalItems = extracted.total + totalObjectRows
      const shownItems = extracted.items.length + objectRows.length
      return {
        entries: extracted.items,
        objectRows,
        truncationInfo: totalItems > shownItems ? { shown: shownItems, total: totalItems } : null,
      }
    }
    return {
      entries: [] as SummaryEntry[],
      objectRows: [] as SummaryEntry[][],
      truncationInfo: null as { shown: number; total: number } | null,
    }
  })

  const entries = computed(() => normalized.value.entries)
  const objectRows = computed(() => normalized.value.objectRows)
  const truncationInfo = computed(() => normalized.value.truncationInfo)
</script>

<style scoped>
  .structured-summary {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .structured-summary__grid,
  .structured-summary__row-card {
    margin: 0;
    padding: 0;
  }

  .structured-summary__rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .structured-summary--cards .structured-summary__grid,
  .structured-summary--cards .structured-summary__row-card {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
    gap: 8px;
    border: none;
    background: transparent;
    overflow: visible;
  }

  .structured-summary--cards .structured-summary__item,
  .structured-summary--cards .structured-summary__row-card .structured-summary__item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    gap: 4px;
    padding: 9px 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-md);
    background: var(--color-bg-card);
    min-width: 0;
  }

  .structured-summary--cards .structured-summary__label,
  .structured-summary--cards .structured-summary__row-card .structured-summary__label {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }

  .structured-summary--cards .structured-summary__val,
  .structured-summary--cards .structured-summary__row-card .structured-summary__val {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
    text-align: left;
    flex: 0 0 auto;
    line-height: 1.35;
    word-break: break-word;
  }

  .structured-summary--list .structured-summary__grid,
  .structured-summary--list .structured-summary__row-card {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .structured-summary--list .structured-summary__item,
  .structured-summary--list .structured-summary__row-card .structured-summary__item {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 12px;
    padding: 7px 12px;
    border-bottom: 1px solid var(--color-border-lighter);
  }

  .structured-summary--list .structured-summary__item:last-child,
  .structured-summary--list .structured-summary__row-card .structured-summary__item:last-child {
    border-bottom: none;
  }

  .structured-summary--list .structured-summary__label,
  .structured-summary--list .structured-summary__row-card .structured-summary__label {
    font-size: 12px;
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .structured-summary--list .structured-summary__val,
  .structured-summary--list .structured-summary__row-card .structured-summary__val {
    margin: 0;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
    text-align: right;
    word-break: break-word;
    flex: 1 1 140px;
  }

  .structured-summary__val.is-mono {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }

  .structured-summary__truncated {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    text-align: right;
  }
</style>
