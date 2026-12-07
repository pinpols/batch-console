<template>
  <span v-if="kind === 'primitive'" class="json-node__primitive">
    <span :class="['json-node__val', `json-node__val--${primitiveType}`]">{{
      primitiveDisplay
    }}</span
    ><span v-if="!isLast" class="json-node__comma">,</span>
  </span>
  <div v-else class="json-node__group">
    <span
      class="json-node__toggle"
      role="button"
      tabindex="0"
      :aria-expanded="open"
      @click="open = !open"
      @keydown.enter.prevent="open = !open"
      @keydown.space.prevent="open = !open"
    >
      <span class="json-node__arrow" :class="{ 'json-node__arrow--open': open }">▸</span>
      <span class="json-node__bracket">{{ kind === 'array' ? '[' : '{' }}</span>
      <span v-if="!open" class="json-node__summary">
        {{ collapsedSummary }}
      </span>
      <span v-if="!open" class="json-node__bracket"
        >{{ kind === 'array' ? ']' : '}'
        }}<span v-if="!isLast" class="json-node__comma">,</span></span
      >
    </span>
    <template v-if="open">
      <div class="json-node__children">
        <div v-for="(entry, idx) in entries" :key="entry.key" class="json-node__row">
          <template v-if="kind === 'object'">
            <span class="json-node__key">"{{ entry.key }}"</span>
            <span class="json-node__colon">:&nbsp;</span>
          </template>
          <JsonNode :value="entry.value" :depth="depth + 1" :is-last="idx === entries.length - 1" />
        </div>
      </div>
      <div class="json-node__row json-node__row--close">
        <span class="json-node__bracket">{{ kind === 'array' ? ']' : '}' }}</span
        ><span v-if="!isLast" class="json-node__comma">,</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, inject, ref, watch } from 'vue'
  import { JSON_PREVIEW_EXPAND_KEY } from './jsonPreviewContext'

  const props = withDefaults(
    defineProps<{
      value: unknown
      depth: number
      isLast?: boolean
      initiallyOpen?: boolean
    }>(),
    { isLast: true },
  )

  const open = ref(props.initiallyOpen ?? (props.depth > 0 && props.depth < 3))
  const expandCommand = inject(JSON_PREVIEW_EXPAND_KEY, null)
  if (expandCommand) {
    watch(
      () => expandCommand.value.version,
      () => {
        open.value = expandCommand.value.expanded
      },
    )
  }

  const kind = computed<'primitive' | 'object' | 'array'>(() => {
    const v = props.value
    if (Array.isArray(v)) return 'array'
    if (v !== null && typeof v === 'object') return 'object'
    return 'primitive'
  })

  const primitiveType = computed(() => {
    const v = props.value
    if (v === null) return 'null'
    if (typeof v === 'undefined') return 'null'
    if (typeof v === 'string') return 'string'
    if (typeof v === 'number') return 'number'
    if (typeof v === 'boolean') return 'boolean'
    return 'other'
  })

  const primitiveDisplay = computed(() => {
    const v = props.value
    if (v === null || typeof v === 'undefined') return 'null'
    if (typeof v === 'string') return `"${v}"`
    return String(v)
  })

  const entries = computed(() => {
    const v = props.value
    if (Array.isArray(v)) {
      return v.map((item, i) => ({ key: String(i), value: item as unknown }))
    }
    if (v !== null && typeof v === 'object') {
      return Object.entries(v as Record<string, unknown>).map(([k, val]) => ({
        key: k,
        value: val,
      }))
    }
    return []
  })

  function previewScalar(val: unknown): string {
    if (val === null || typeof val === 'undefined') return 'null'
    if (typeof val === 'string') return val.length > 22 ? `${val.slice(0, 22)}…` : val
    if (typeof val === 'number' || typeof val === 'boolean') return String(val)
    if (Array.isArray(val)) return `[${val.length}]`
    return '{…}'
  }

  const collapsedSummary = computed(() => {
    const countLabel = `${entries.value.length} ${kind.value === 'array' ? 'items' : 'keys'}`
    if (entries.value.length === 0) return countLabel
    const preview = entries.value
      .slice(0, 2)
      .map((entry) =>
        kind.value === 'object'
          ? `${entry.key}: ${previewScalar(entry.value)}`
          : previewScalar(entry.value),
      )
      .join(', ')
    const suffix = entries.value.length > 2 ? ', …' : ''
    return `${countLabel} · ${preview}${suffix}`
  })
</script>

<style scoped>
  .json-node__group {
    display: block;
    min-width: 0;
    max-width: 100%;
  }

  .json-node__toggle {
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    user-select: none;
    gap: 3px;
    min-height: 22px;
    max-width: 100%;
    padding: 1px 6px 1px 2px;
    border-radius: 6px;
    transition: background-color 0.14s ease;
  }

  .json-node__toggle:hover,
  .json-node__toggle:active {
    background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  }

  .json-node__toggle:hover .json-node__arrow {
    color: var(--color-primary);
  }

  .json-node__arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 12px;
    color: var(--color-text-tertiary);
    font-size: 11px;
    line-height: 1;
    flex-shrink: 0;
    transition: transform 0.16s ease;
  }

  .json-node__arrow--open {
    transform: rotate(90deg);
  }

  .json-node__bracket {
    color: var(--color-text-secondary);
    font-weight: 600;
    flex-shrink: 0;
  }

  .json-node__summary {
    margin: 0 3px;
    color: var(--color-text-tertiary);
    font-size: 11.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .json-node__children {
    margin-left: 7px;
    padding-left: 11px;
    border-left: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    transition: border-left-color 0.14s ease;
  }

  .json-node__children:hover {
    border-left-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-light));
  }

  .json-node__comma {
    color: var(--color-text-tertiary);
  }

  .json-node__row {
    display: block;
    min-height: 1.55em;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }

  .json-node__row--close {
    padding-left: 2px;
  }

  .json-node__key {
    color: #c5343d;
    overflow-wrap: anywhere;
  }

  html.dark .json-node__key {
    color: #ff6b7a;
  }

  .json-node__colon {
    color: var(--color-text-secondary);
  }

  .json-node__val--string {
    color: #1a7f37;
    overflow-wrap: anywhere;
  }

  html.dark .json-node__val--string {
    color: #7ee787;
  }

  .json-node__val--number {
    color: #d97706;
  }

  html.dark .json-node__val--number {
    color: #f0883e;
  }

  .json-node__val--boolean {
    color: #7c3aed;
    font-weight: 600;
  }

  html.dark .json-node__val--boolean {
    color: #c084fc;
  }

  .json-node__val--null {
    color: var(--color-text-tertiary);
    font-style: italic;
  }
</style>
