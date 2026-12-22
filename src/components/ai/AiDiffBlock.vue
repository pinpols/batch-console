<template>
  <div class="ai-diff" :class="{ 'ai-diff--mobile': mobile }">
    <div class="ai-diff__head">
      <div class="ai-diff__title-group">
        <FileDiff :size="14" aria-hidden="true" />
        <span class="ai-diff__title">{{ title || t('aiDiag.diffTitle') }}</span>
        <span v-if="stats.added" class="ai-diff__stat is-add">+{{ stats.added }}</span>
        <span v-if="stats.removed" class="ai-diff__stat is-del">-{{ stats.removed }}</span>
      </div>
      <button
        type="button"
        class="ai-diff__copy"
        :class="{ 'is-copied': copied }"
        @click="copyDiff"
      >
        <Check v-if="copied" :size="12" aria-hidden="true" />
        <Copy v-else :size="12" aria-hidden="true" />
        <span>{{ copied ? t('aiChat.copiedShort') : t('aiChat.copyCode') }}</span>
      </button>
    </div>

    <div class="ai-diff__body" role="region" :aria-label="title || t('aiDiag.diffTitle')">
      <div
        v-for="(line, index) in parsedLines"
        :key="index"
        class="ai-diff__line"
        :class="`is-${line.kind}`"
      >
        <span class="ai-diff__gutter" aria-hidden="true">{{ line.marker }}</span>
        <code class="ai-diff__text">{{ line.text }}</code>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 聊天回复中的结构化变更差异视图（P1 对比表与变更差异）：
   * - 将 `diff` 代码块按新增 / 删除 / 区块头 / 上下文行着色，方便核对配置变更与策略差异；
   * - 纯文本转义渲染，不经过 innerHTML，移动端支持横向平滑滚动。
   */
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Check, Copy, FileDiff } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'

  interface ParsedDiffLine {
    kind: 'add' | 'del' | 'hunk' | 'ctx'
    marker: string
    text: string
  }

  const props = withDefaults(
    defineProps<{
      code: string
      title?: string
      mobile?: boolean
    }>(),
    { title: '', mobile: false },
  )

  const { t } = useI18n({ useScope: 'global' })
  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  const parsedLines = computed<ParsedDiffLine[]>(() =>
    props.code.split(/\r?\n/).map((raw) => {
      if (raw.startsWith('@@')) {
        return { kind: 'hunk', marker: '@@', text: raw }
      }
      if (raw.startsWith('+') && !raw.startsWith('+++')) {
        return { kind: 'add', marker: '+', text: raw.slice(1) }
      }
      if (raw.startsWith('-') && !raw.startsWith('---')) {
        return { kind: 'del', marker: '-', text: raw.slice(1) }
      }
      return { kind: 'ctx', marker: ' ', text: raw }
    }),
  )

  const stats = computed(() => {
    let added = 0
    let removed = 0
    for (const line of parsedLines.value) {
      if (line.kind === 'add') added += 1
      if (line.kind === 'del') removed += 1
    }
    return { added, removed }
  })

  async function copyDiff() {
    const ok = await copyText(props.code)
    if (ok) {
      copied.value = true
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copied.value = false
      }, 1800)
      ElMessage.success(t('aiChat.codeCopied'))
    } else {
      ElMessage.error(t('aiChat.codeCopyFailed'))
    }
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })
</script>

<style scoped>
  .ai-diff {
    margin: 8px 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .ai-diff__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
  }

  .ai-diff__title-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .ai-diff__title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-diff__stat {
    padding: 0 5px;
    border-radius: var(--radius-pill);
    font-family: var(--font-family-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--font-size-xs);
  }

  .ai-diff__stat.is-add {
    background: var(--color-success-light);
    color: var(--color-success-text);
  }

  .ai-diff__stat.is-del {
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .ai-diff__copy {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    cursor: pointer;
  }

  .ai-diff__copy.is-copied {
    color: var(--color-success-text);
  }

  .ai-diff__copy:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-diff__body {
    max-height: 320px;
    overflow: auto;
    -webkit-overflow-scrolling: touch;
    padding: 4px 0;
    font-family: var(--font-family-mono);
    font-size: var(--font-size-xs);
    line-height: 1.55;
  }

  .ai-diff__line {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr);
    padding: 0 10px 0 6px;
    white-space: pre;
  }

  .ai-diff__line.is-add {
    background: color-mix(in srgb, var(--color-success-light) 70%, transparent);
    color: var(--color-success-text);
  }

  .ai-diff__line.is-del {
    background: color-mix(in srgb, var(--color-danger-light) 70%, transparent);
    color: var(--color-danger-text);
  }

  .ai-diff__line.is-hunk {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-diff__gutter {
    text-align: center;
    user-select: none;
    opacity: 0.75;
  }

  .ai-diff__text {
    font-family: inherit;
  }
</style>
