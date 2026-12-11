<template>
  <section class="ai-drawer-history" :aria-label="t('aiChat.historyTitle')">
    <div class="ai-drawer-history__head">
      <span class="ai-drawer-history__title">{{ t('aiChat.historyTitle') }}</span>
      <div class="ai-drawer-history__tools">
        <el-button
          text
          size="small"
          :icon="RefreshCw"
          :loading="loading"
          :aria-label="t('common.refresh')"
          @click="emit('refresh')"
        />
        <el-button text size="small" @click="emit('close')">
          {{ t('aiPanel.historyBackToChat') }}
        </el-button>
      </div>
    </div>

    <div class="ai-drawer-history__body">
      <div v-if="loading" class="ai-drawer-history__skeleton" aria-busy="true">
        <span v-for="idx in 4" :key="idx" class="ai-drawer-history__skeleton-row" />
      </div>
      <div v-else-if="loadError" class="ai-drawer-history__empty">
        <p>{{ t('aiChat.historyUnavailable') }}</p>
        <el-button size="small" text type="primary" @click="emit('refresh')">
          {{ t('common.retry') }}
        </el-button>
      </div>
      <p v-else-if="!groups.length" class="ai-drawer-history__empty">
        {{ t('aiChat.historyEmpty') }}
      </p>
      <div v-else class="ai-drawer-history__groups">
        <div v-for="group in groups" :key="group.key" class="ai-drawer-history__group">
          <div class="ai-drawer-history__group-label">{{ t(group.labelKey) }}</div>
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="ai-drawer-history__item"
            :class="{ 'is-active': item.id === activeSessionId }"
            @click="emit('select', item.id)"
          >
            <MessageSquare :size="13" class="ai-drawer-history__item-icon" aria-hidden="true" />
            <span class="ai-drawer-history__item-title">{{ item.title }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { MessageSquare, RefreshCw } from '@lucide/vue'
  import type { AiConversation } from '@/api/ai'
  import { groupAiConversations } from '@/utils/aiConversationGroups'

  const props = defineProps<{
    conversations: AiConversation[]
    activeSessionId: string
    loading: boolean
    loadError: boolean
  }>()

  const emit = defineEmits<{
    select: [sessionId: string]
    refresh: []
    close: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const groups = computed(() => groupAiConversations(props.conversations))
</script>

<style scoped>
  .ai-drawer-history {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ai-drawer-history__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .ai-drawer-history__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .ai-drawer-history__tools {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .ai-drawer-history__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding-right: 2px;
  }

  .ai-drawer-history__skeleton {
    display: grid;
    gap: 8px;
  }

  .ai-drawer-history__skeleton-row {
    display: block;
    height: 36px;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
  }

  .ai-drawer-history__empty {
    margin: 24px 8px;
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    display: grid;
    justify-items: center;
    gap: 6px;
  }

  .ai-drawer-history__groups {
    display: grid;
    gap: 12px;
  }

  .ai-drawer-history__group {
    display: grid;
    gap: 4px;
  }

  .ai-drawer-history__group-label {
    padding: 0 8px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
  }

  .ai-drawer-history__item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 36px;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-primary);
    font-size: var(--font-size-sm);
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-drawer-history__item:hover {
    background: var(--surface-recessed);
  }

  .ai-drawer-history__item.is-active {
    background: var(--color-primary-soft);
    border-color: color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .ai-drawer-history__item:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-drawer-history__item-icon {
    flex: none;
    color: var(--color-text-tertiary);
  }

  .ai-drawer-history__item.is-active .ai-drawer-history__item-icon {
    color: var(--color-primary-text);
  }

  .ai-drawer-history__item-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
