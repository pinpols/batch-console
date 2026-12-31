<template>
  <section
    v-if="hasPayload"
    class="raw-json-disclosure"
    :class="{ 'is-open': expanded, 'raw-json-disclosure--compact': compact }"
  >
    <div class="raw-json-disclosure__bar">
      <button
        type="button"
        class="raw-json-disclosure__trigger"
        :aria-expanded="expanded"
        @click="toggleExpanded"
      >
        <Braces :size="13" class="raw-json-disclosure__icon" aria-hidden="true" />
        <span class="raw-json-disclosure__title">{{ resolvedTitle }}</span>
        <span v-if="entryCountLabel" class="raw-json-disclosure__count">
          {{ entryCountLabel }}
        </span>
      </button>

      <div class="raw-json-disclosure__actions">
        <el-tooltip
          :content="copied ? t('common.rawJsonCopied') : t('common.rawJsonCopy')"
          placement="top"
          :show-after="120"
          :trigger-keys="[]"
        >
          <button
            type="button"
            class="raw-json-disclosure__btn"
            :aria-label="t('common.rawJsonCopy')"
            @click="onCopy"
          >
            <Check v-if="copied" :size="13" class="is-copied" aria-hidden="true" />
            <Copy v-else :size="13" aria-hidden="true" />
          </button>
        </el-tooltip>

        <button
          type="button"
          class="raw-json-disclosure__toggle"
          :aria-expanded="expanded"
          @click="toggleExpanded"
        >
          <span>{{ expanded ? t('common.rawJsonCollapse') : t('common.rawJsonExpand') }}</span>
          <ChevronDown
            :size="13"
            class="raw-json-disclosure__chevron"
            :class="{ 'is-open': expanded }"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>

    <div class="raw-json-disclosure__collapse" :class="{ 'is-open': expanded }" :inert="!expanded">
      <div class="raw-json-disclosure__collapse-inner">
        <div v-if="hasOpened" class="raw-json-disclosure__body">
          <JsonPreview :data="data" :default-expand-all="defaultExpandAll" :tree-only="treeOnly" />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Braces, Check, ChevronDown, Copy } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { copyText } from '@/utils/clipboard'
  import { parseJsonSafe } from '@/utils/safeJson'
  import JsonPreview from './JsonPreview.vue'

  const props = withDefaults(
    defineProps<{
      data: unknown
      title?: string
      defaultOpen?: boolean
      defaultExpandAll?: boolean
      treeOnly?: boolean
      compact?: boolean
    }>(),
    {
      title: '',
      defaultOpen: false,
      defaultExpandAll: false,
      treeOnly: false,
      compact: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const expanded = ref(props.defaultOpen)
  const hasOpened = ref(props.defaultOpen)
  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  function toggleExpanded() {
    expanded.value = !expanded.value
    if (expanded.value) hasOpened.value = true
  }

  const resolvedTitle = computed(() => props.title || t('common.rawJson'))

  const parsedPayload = computed<unknown>(() => {
    if (typeof props.data === 'string') {
      const trimmed = props.data.trim()
      if (!trimmed) return null
      try {
        return parseJsonSafe(trimmed)
      } catch {
        return trimmed
      }
    }
    return props.data
  })

  const hasPayload = computed(() => {
    // 显式传入字符串（包括 "null"）只要非空串即展示，避免解析为 null 后静默隐藏组件
    if (typeof props.data === 'string') return props.data.trim().length > 0
    const v = parsedPayload.value
    if (v === null || v === undefined) return false
    return true
  })

  const entryCountLabel = computed(() => {
    const v = parsedPayload.value
    if (Array.isArray(v)) return String(v.length)
    if (v !== null && typeof v === 'object') return String(Object.keys(v).length)
    return ''
  })

  const serializedText = computed(() => {
    // 字符串输入直接保留原文，避免经 parseJsonSafe 解析再序列化时改写大整数类型
    if (typeof props.data === 'string') return props.data.trim()
    const v = parsedPayload.value
    if (typeof v === 'string') return v
    try {
      return JSON.stringify(v, null, 2)
    } catch {
      return String(v ?? '')
    }
  })

  async function onCopy() {
    try {
      const ok = await copyText(serializedText.value)
      if (!ok) {
        copied.value = false
        ElMessage.error(t('common.copyFailed'))
        return
      }
      copied.value = true
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copied.value = false
      }, 1600)
    } catch {
      copied.value = false
      ElMessage.error(t('common.copyFailed'))
    }
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })
</script>

<style scoped>
  .raw-json-disclosure {
    margin-top: 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .raw-json-disclosure--compact {
    margin-top: 6px;
  }

  .raw-json-disclosure__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 34px;
    padding: 4px 10px;
    background: color-mix(in srgb, var(--surface-recessed) 58%, var(--color-bg-card));
  }

  .raw-json-disclosure.is-open .raw-json-disclosure__bar {
    border-bottom: 1px solid var(--color-border-light);
  }

  .raw-json-disclosure__trigger {
    flex: 1 1 auto;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 0;
    border: none;
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }

  .raw-json-disclosure__trigger:hover {
    color: var(--color-text-primary);
  }

  .raw-json-disclosure__trigger:focus-visible,
  .raw-json-disclosure__btn:focus-visible,
  .raw-json-disclosure__toggle:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--button-focus-ring);
    border-radius: var(--radius-sm);
  }

  .raw-json-disclosure__icon {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .raw-json-disclosure__title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .raw-json-disclosure__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 17px;
    padding: 0 5px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    color: var(--color-text-tertiary);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .raw-json-disclosure__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .raw-json-disclosure__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color 0.14s ease,
      background-color 0.14s ease;
  }

  .raw-json-disclosure__btn:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }

  .raw-json-disclosure__btn .is-copied {
    color: var(--color-success);
  }

  .raw-json-disclosure__toggle {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 24px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-tertiary);
    font: inherit;
    font-size: 11.5px;
    cursor: pointer;
    transition:
      color 0.14s ease,
      background-color 0.14s ease;
  }

  .raw-json-disclosure__toggle:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }

  .raw-json-disclosure__chevron {
    transition: transform var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .raw-json-disclosure__chevron.is-open {
    transform: rotate(180deg);
  }

  .raw-json-disclosure__collapse {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    visibility: hidden;
    transition:
      grid-template-rows var(--motion-collapse-duration) var(--motion-collapse-ease),
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      visibility 0s linear var(--motion-collapse-duration);
  }

  .raw-json-disclosure__collapse.is-open {
    grid-template-rows: 1fr;
    opacity: 1;
    visibility: visible;
    transition:
      grid-template-rows var(--motion-collapse-duration) var(--motion-collapse-ease),
      opacity var(--motion-duration-sm) var(--motion-ease-standard) 30ms,
      visibility 0s linear 0s;
  }

  .raw-json-disclosure__collapse-inner {
    overflow: hidden;
    min-height: 0;
  }

  .raw-json-disclosure__body {
    padding: 8px 10px;
  }

  @media (prefers-reduced-motion: reduce) {
    .raw-json-disclosure__chevron,
    .raw-json-disclosure__collapse {
      transition: none;
    }
  }
</style>
