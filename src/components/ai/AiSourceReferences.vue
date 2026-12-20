<template>
  <div v-if="sources.length" class="ai-sources" :aria-label="t('aiChat.sources')">
    <span class="ai-sources__label">{{ t('aiChat.sources') }}</span>
    <div class="ai-sources__list">
      <button
        v-for="source in sources"
        :key="source.source"
        type="button"
        class="ai-sources__chip"
        :title="t('aiChat.sourceOpenTip')"
        @click="openSource(source.source)"
      >
        <FileText :size="12" class="ai-sources__icon" aria-hidden="true" />
        <span class="ai-sources__name">{{ source.source }}</span>
        <ArrowUpRight :size="11" class="ai-sources__arrow" aria-hidden="true" />
      </button>
    </div>

    <el-dialog
      v-model="dialogOpen"
      append-to-body
      destroy-on-close
      width="min(780px, 92vw)"
      class="ai-source-dialog"
    >
      <template #header>
        <div class="ai-source-dialog__head">
          <div class="ai-source-dialog__identity">
            <span class="ai-source-dialog__icon-tile" aria-hidden="true">
              <FileText :size="15" />
            </span>
            <div class="ai-source-dialog__title-wrap">
              <h3 class="ai-source-dialog__title" :title="activeDoc?.title || activeSourceName">
                {{ activeDoc?.title || activeSourceName }}
              </h3>
              <span class="ai-source-dialog__badge">{{ activeSourceName }}</span>
            </div>
          </div>
          <div v-if="activeDoc" class="ai-source-dialog__actions">
            <button type="button" class="ai-source-dialog__btn" @click="downloadDocContent">
              <Download :size="13" aria-hidden="true" />
              <span>{{ t('aiChat.exportAnswerMd') }}</span>
            </button>
            <button
              type="button"
              class="ai-source-dialog__btn"
              :class="{ 'is-copied': copied }"
              @click="copyDocContent"
            >
              <Check v-if="copied" :size="13" aria-hidden="true" />
              <Copy v-else :size="13" aria-hidden="true" />
              <span>{{ copied ? t('aiChat.copiedShort') : t('aiChat.copyDocument') }}</span>
            </button>
          </div>
        </div>
      </template>

      <div v-loading="loading" class="ai-source-dialog__body">
        <p v-if="loadError" class="ai-source-dialog__error" role="alert">
          {{ t('aiChat.sourceLoadFailed') }}
        </p>
        <AiMessageContent
          v-else-if="activeDoc"
          :content="renderedDocContent"
          role="assistant"
          :show-copy-button="false"
          @navigate="onNavigateFromDoc"
        />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { ArrowUpRight, Check, Copy, Download, FileText } from '@lucide/vue'
  import { getAiKnowledgeDocument, type AiKnowledgeDocument } from '@/api/ai'
  import AiMessageContent from '@/components/ai/AiMessageContent.vue'
  import { downloadTextFile } from '@/utils/aiExport'
  import { copyText } from '@/utils/clipboard'
  import type { AiChatResponse } from '@/types/console-api'

  defineProps<{ sources: AiChatResponse['sources'] }>()
  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()

  const dialogOpen = ref(false)
  const activeSourceName = ref('')
  const activeDoc = ref<AiKnowledgeDocument | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null
  let fetchSeq = 0

  // 弹窗顶部已展示文档标题，正文若以同级 H1 开头则去掉首行避免标题重复
  const renderedDocContent = computed(() => {
    const raw = activeDoc.value?.content ?? ''
    if (!raw) return ''
    return raw.replace(/^\s*#\s+[^\r\n]+(?:\r?\n){1,2}/, '')
  })

  function downloadDocContent() {
    const content = activeDoc.value?.content
    if (!content) return
    const rawName = activeSourceName.value || 'reference.md'
    const filename = rawName.endsWith('.md') ? rawName : `${rawName}.md`
    if (downloadTextFile(filename, content, 'text/markdown;charset=utf-8')) {
      ElMessage.success(t('aiChat.answerExported'))
    }
  }

  async function openSource(sourceName: string) {
    activeSourceName.value = sourceName
    activeDoc.value = null
    loadError.value = false
    dialogOpen.value = true
    loading.value = true
    const seq = ++fetchSeq
    try {
      const doc = await getAiKnowledgeDocument(sourceName)
      if (seq !== fetchSeq) return
      activeDoc.value = doc
    } catch {
      if (seq !== fetchSeq) return
      loadError.value = true
    } finally {
      if (seq === fetchSeq) loading.value = false
    }
  }

  async function copyDocContent() {
    if (!activeDoc.value) return
    const ok = await copyText(activeDoc.value.content)
    if (ok) {
      copied.value = true
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copied.value = false
      }, 1800)
      ElMessage.success(t('aiChat.sourceCopied'))
    } else {
      ElMessage.error(t('aiChat.codeCopyFailed'))
    }
  }

  function onNavigateFromDoc(to: string) {
    dialogOpen.value = false
    void router.push(to)
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })
</script>

<style scoped>
  .ai-sources {
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr);
    align-items: start;
    gap: 8px;
    margin-top: 2px;
  }

  .ai-sources__label {
    padding-top: 4px;
    color: var(--color-text-tertiary);
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.4;
    white-space: nowrap;
  }

  .ai-sources__list {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .ai-sources__chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    height: 24px;
    padding: 0 8px;
    border: 1px solid var(--color-border-light);
    border-radius: 7px;
    background: color-mix(in srgb, var(--surface-recessed) 72%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font-family: var(--font-family-mono);
    font-size: 11.5px;
    line-height: 1;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-sources__icon {
    flex: none;
    color: var(--color-text-tertiary);
  }

  .ai-sources__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-sources__arrow {
    flex: none;
    opacity: 0.5;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-sources__chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-card));
    color: var(--color-primary-text);
  }

  .ai-sources__chip:hover .ai-sources__icon {
    color: var(--color-primary-text);
  }

  .ai-sources__chip:hover .ai-sources__arrow {
    opacity: 1;
    transform: translate(1px, -1px);
  }

  .ai-sources__chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-source-dialog__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding-right: 28px;
    min-width: 0;
  }

  .ai-source-dialog__identity {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .ai-source-dialog__icon-tile {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 9px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 20%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--surface-recessed));
    color: var(--color-primary-text);
  }

  .ai-source-dialog__title-wrap {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .ai-source-dialog__title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-source-dialog__badge {
    display: inline-block;
    width: fit-content;
    color: var(--color-text-tertiary);
    font-family: var(--font-family-mono);
    font-size: var(--font-size-xs);
    line-height: 1.3;
  }

  .ai-source-dialog__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }

  .ai-source-dialog__btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 92%, transparent);
    border-radius: 8px;
    background: color-mix(in srgb, var(--surface-recessed) 55%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-source-dialog__btn:hover {
    background: var(--surface-recessed);
    border-color: var(--color-border);
    color: var(--color-text-primary);
  }

  .ai-source-dialog__btn.is-copied {
    border-color: color-mix(in srgb, var(--color-success) 38%, var(--color-border-light));
    color: var(--color-success-text);
  }

  .ai-source-dialog__btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-source-dialog__body {
    min-height: 160px;
    max-height: 68dvh;
    overflow-y: auto;
    padding: 4px 8px 10px 4px;
    scrollbar-width: thin;
  }

  .ai-source-dialog__body :deep(.ai-message-content),
  .ai-source-dialog__body :deep(.ai-message-content__markdown) {
    font-size: 13px;
    line-height: 1.65;
    color: var(--color-text-secondary);
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown h2) {
    font-size: 13.5px;
    font-weight: 600;
    margin: 14px 0 6px;
    color: var(--color-text-primary);
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown h3),
  .ai-source-dialog__body :deep(.ai-message-content__markdown h4) {
    font-size: 13px;
    font-weight: 600;
    margin: 12px 0 5px;
    color: var(--color-text-primary);
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown p) {
    margin: 0 0 8px;
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown ul),
  .ai-source-dialog__body :deep(.ai-message-content__markdown ol) {
    margin: 4px 0 10px;
    padding-left: 18px;
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown li) {
    margin: 3px 0;
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown code) {
    font-size: 11.5px;
    padding: 1px 5px;
  }

  .ai-source-dialog__body :deep(.ai-message-content__markdown pre code) {
    font-size: 12px;
    padding: 0;
  }

  .ai-source-dialog__error {
    margin: 24px 0;
    text-align: center;
    font-size: var(--font-size-sm);
    color: var(--color-danger-text);
  }
</style>
