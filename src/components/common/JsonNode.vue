<template>
  <!-- 标量或空容器：单行渲染，不制造无意义的空折叠区 -->
  <div v-if="kind === 'primitive' || isEmptyContainer" class="json-node__row">
    <span v-if="propKey !== undefined" class="json-node__key">"{{ propKey }}"</span>
    <span v-if="propKey !== undefined" class="json-node__colon">:&nbsp;</span>
    <span v-else-if="arrayIndex !== undefined" class="json-node__idx">{{ arrayIndex }}</span>

    <template v-if="isEmptyContainer">
      <span class="json-node__bracket">{{ kind === 'array' ? '[]' : '{}' }}</span
      ><span v-if="!isLast" class="json-node__comma">,</span>
    </template>
    <span v-else class="json-node__primitive">
      <span :class="['json-node__val', `json-node__val--${primitiveType}`]">{{
        primitiveDisplay
      }}</span>
      <button
        v-if="isLongString"
        type="button"
        class="json-node__more-btn"
        @click="stringExpanded = !stringExpanded"
      >
        {{
          stringExpanded
            ? t('jsonPreview.showLess')
            : t('jsonPreview.showMore', { n: remainingStringChars })
        }}
      </button>
      <span v-if="!isLast" class="json-node__comma">,</span>
    </span>
  </div>

  <!-- 非空对象 / 数组：键名与折叠触发器保持在同一行 -->
  <div v-else class="json-node__group">
    <div class="json-node__row json-node__row--head">
      <button type="button" class="json-node__toggle" :aria-expanded="open" @click="open = !open">
        <span
          class="json-node__arrow"
          :class="{ 'json-node__arrow--open': open }"
          aria-hidden="true"
          >▸</span
        >
        <template v-if="propKey !== undefined">
          <span class="json-node__key">"{{ propKey }}"</span>
          <span class="json-node__colon">:&nbsp;</span>
        </template>
        <span v-else-if="arrayIndex !== undefined" class="json-node__idx">{{ arrayIndex }}</span>
        <span class="json-node__bracket">{{ kind === 'array' ? '[' : '{' }}</span>
        <span v-if="!open" class="json-node__summary">
          {{ collapsedSummary }}
        </span>
        <span v-else class="json-node__count-pill">{{ countBadge }}</span>
        <span v-if="!open" class="json-node__bracket"
          >{{ kind === 'array' ? ']' : '}'
          }}<span v-if="!isLast" class="json-node__comma">,</span></span
        >
      </button>
    </div>

    <template v-if="open">
      <div class="json-node__children">
        <JsonNode
          v-for="(entry, idx) in entries"
          :key="entry.key"
          :value="entry.value"
          :depth="depth + 1"
          :prop-key="kind === 'object' ? entry.key : undefined"
          :array-index="kind === 'array' ? idx : undefined"
          :is-last="idx === entries.length - 1"
        />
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
  import { useI18n } from 'vue-i18n'
  import { JSON_PREVIEW_EXPAND_KEY } from './jsonPreviewContext'

  const LONG_STRING_THRESHOLD = 240
  const AUTO_EXPAND_DEPTH1_MAX_ITEMS = 10

  const props = withDefaults(
    defineProps<{
      value: unknown
      depth: number
      propKey?: string
      arrayIndex?: number
      isLast?: boolean
      initiallyOpen?: boolean
    }>(),
    { isLast: true, initiallyOpen: undefined },
  )

  const { t } = useI18n({ useScope: 'global' })
  const expandCommand = inject(JSON_PREVIEW_EXPAND_KEY, null)

  function shouldAutoOpenByDefault(): boolean {
    if (props.initiallyOpen !== undefined) return props.initiallyOpen
    if (props.depth !== 1) return false
    const v = props.value
    if (Array.isArray(v)) return v.length > 0 && v.length <= AUTO_EXPAND_DEPTH1_MAX_ITEMS
    if (v !== null && typeof v === 'object') {
      const size = Object.keys(v as Record<string, unknown>).length
      return size > 0 && size <= AUTO_EXPAND_DEPTH1_MAX_ITEMS
    }
    return false
  }

  // 默认展开根节点（depth === 0）以及条目数 <= 10 的第 2 层子容器（depth === 1），更深层或超大列表保持折叠
  const defaultOpen = shouldAutoOpenByDefault()
  // 若父级已下发“全部展开/收起”指令，新挂载的深层子节点直接继承该指令；收起时保留第一层展开
  const open = ref(
    expandCommand && expandCommand.value.version > 0
      ? props.depth === 0
        ? true
        : expandCommand.value.expanded
      : defaultOpen,
  )
  const stringExpanded = ref(false)

  if (expandCommand) {
    watch(
      () => expandCommand.value.version,
      () => {
        open.value = props.depth === 0 ? true : expandCommand.value.expanded
      },
    )
  }

  const kind = computed<'primitive' | 'object' | 'array'>(() => {
    const v = props.value
    if (Array.isArray(v)) return 'array'
    if (v !== null && typeof v === 'object') return 'object'
    return 'primitive'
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

  const isEmptyContainer = computed(() => kind.value !== 'primitive' && entries.value.length === 0)

  const primitiveType = computed(() => {
    const v = props.value
    if (v === null || typeof v === 'undefined') return 'null'
    if (typeof v === 'string') return 'string'
    if (typeof v === 'number') return 'number'
    if (typeof v === 'boolean') return 'boolean'
    return 'other'
  })

  const isLongString = computed(
    () => typeof props.value === 'string' && props.value.length > LONG_STRING_THRESHOLD,
  )
  const remainingStringChars = computed(() =>
    typeof props.value === 'string' ? Math.max(0, props.value.length - LONG_STRING_THRESHOLD) : 0,
  )

  const primitiveDisplay = computed(() => {
    const v = props.value
    if (v === null || typeof v === 'undefined') return 'null'
    if (typeof v === 'string') {
      const slice =
        isLongString.value && !stringExpanded.value ? `${v.slice(0, LONG_STRING_THRESHOLD)}…` : v
      return JSON.stringify(slice)
    }
    return String(v)
  })

  const countBadge = computed(() =>
    kind.value === 'array'
      ? t('jsonPreview.itemsCount', { n: entries.value.length })
      : t('jsonPreview.keysCount', { n: entries.value.length }),
  )

  function previewScalar(val: unknown): string {
    if (val === null || typeof val === 'undefined') return 'null'
    if (typeof val === 'string') return val.length > 22 ? `${val.slice(0, 22)}…` : val
    if (typeof val === 'number' || typeof val === 'boolean') return String(val)
    if (Array.isArray(val)) return `[${val.length}]`
    return '{…}'
  }

  const collapsedSummary = computed(() => {
    if (entries.value.length === 0) return countBadge.value
    const preview = entries.value
      .slice(0, 2)
      .map((entry) =>
        kind.value === 'object'
          ? `${entry.key}: ${previewScalar(entry.value)}`
          : previewScalar(entry.value),
      )
      .join(', ')
    const suffix = entries.value.length > 2 ? ', …' : ''
    return `${countBadge.value} · ${preview}${suffix}`
  })
</script>

<style scoped>
  .json-node__group {
    display: block;
    min-width: 0;
    max-width: 100%;
  }

  .json-node__row {
    display: block;
    min-height: 22px;
    padding: 0 4px;
    border-radius: 4px;
    line-height: 1.62;
    overflow-wrap: anywhere;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-node__row:hover {
    background: color-mix(in srgb, var(--color-primary) 5%, transparent);
  }

  .json-node__row--head {
    padding: 0;
  }

  .json-node__row--head:hover {
    background: transparent;
  }

  .json-node__row--close {
    padding-left: 16px;
  }

  .json-node__toggle {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    min-height: 22px;
    padding: 1px 6px 1px 2px;
    border: none;
    border-radius: 5px;
    background: transparent;
    font: inherit;
    text-align: left;
    color: inherit;
    cursor: pointer;
    user-select: none;
    gap: 2px;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-node__toggle:hover,
  .json-node__toggle:active {
    background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  }

  .json-node__toggle:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .json-node__toggle:hover .json-node__arrow {
    color: var(--color-primary-text);
  }

  .json-node__arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 12px;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    line-height: 1;
    flex-shrink: 0;
    transition:
      transform var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-node__arrow--open {
    transform: rotate(90deg);
  }

  .json-node__idx {
    display: inline-block;
    min-width: 18px;
    margin-right: 6px;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    user-select: none;
  }

  .json-node__bracket {
    color: var(--color-text-secondary);
    font-weight: 600;
    flex-shrink: 0;
  }

  .json-node__count-pill {
    margin-left: 6px;
    padding: 0 5px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--color-border-light) 65%, transparent);
    color: var(--color-text-tertiary);
    font-size: 11px;
    line-height: 1.5;
    flex-shrink: 0;
  }

  .json-node__summary {
    margin: 0 4px;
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
    border-left: 1px solid color-mix(in srgb, var(--color-border) 68%, transparent);
    transition: border-left-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-node__children:hover {
    border-left-color: color-mix(in srgb, var(--color-primary) 48%, var(--color-border));
  }

  .json-node__comma {
    color: var(--color-text-tertiary);
  }

  .json-node__key {
    color: var(--syntax-key);
    overflow-wrap: anywhere;
  }

  .json-node__colon {
    color: var(--color-text-secondary);
  }

  .json-node__val--string {
    color: var(--syntax-string);
    overflow-wrap: anywhere;
  }

  .json-node__val--number {
    color: var(--syntax-number);
    font-variant-numeric: tabular-nums;
  }

  .json-node__val--boolean {
    color: var(--syntax-boolean);
    font-weight: 600;
  }

  .json-node__val--null {
    color: var(--syntax-null);
    font-style: italic;
  }

  .json-node__more-btn {
    margin-left: 6px;
    padding: 0 6px;
    border: 1px solid var(--color-border-light);
    border-radius: 4px;
    background: var(--color-bg-card);
    color: var(--color-primary-text);
    font-family: var(--font-sans);
    font-size: var(--font-size-xs);
    line-height: 1.55;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-node__more-btn:hover {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  @media (prefers-reduced-motion: reduce) {
    .json-node__row,
    .json-node__toggle,
    .json-node__arrow,
    .json-node__children,
    .json-node__more-btn {
      transition: none;
    }
  }
</style>
