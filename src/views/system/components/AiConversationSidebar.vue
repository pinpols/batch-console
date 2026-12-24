<template>
  <aside v-show="open" class="conversation-list" :aria-label="t('aiChat.historyTitle')">
    <div class="conversation-list__top">
      <el-button
        class="conversation-list__new-btn"
        type="primary"
        plain
        :icon="Plus"
        :disabled="sending"
        @click="emit('new-session')"
      >
        {{ t('aiChat.btnNewSession') }}
      </el-button>
      <el-input
        v-if="conversations.length >= 3"
        :model-value="historySearch"
        size="small"
        clearable
        :prefix-icon="Search"
        :placeholder="t('aiChat.historySearchPlaceholder')"
        :aria-label="t('aiChat.historySearchPlaceholder')"
        @update:model-value="onHistorySearchInput"
      />
      <div class="conversation-list__head">
        <span>{{ t('aiChat.historyTitle') }}</span>
      </div>
    </div>

    <div class="conversation-list__scroll">
      <div v-if="historyLoading" class="conversation-list__skeleton" aria-busy="true">
        <span v-for="idx in 4" :key="idx" class="conversation-list__skeleton-row" />
      </div>
      <div v-else-if="!historyAvailable" class="conversation-list__fallback">
        <p class="conversation-list__empty">{{ t('aiChat.historyUnavailable') }}</p>
        <el-button size="small" text @click="emit('retry')">
          {{ t('common.retry') }}
        </el-button>
      </div>
      <p v-else-if="!conversations.length" class="conversation-list__empty">
        {{ t('aiChat.historyEmpty') }}
      </p>
      <p v-else-if="!groupedConversations.length" class="conversation-list__empty">
        {{ t('aiChat.historySearchEmpty') }}
      </p>
      <div v-else class="conversation-list__groups">
        <section
          v-for="group in groupedConversations"
          :key="group.key"
          class="conversation-list__group"
        >
          <div class="conversation-list__group-label">{{ t(group.labelKey) }}</div>
          <div class="conversation-list__items">
            <div
              v-for="conversation in group.items"
              :key="conversation.id"
              class="conversation-list__item"
              :class="{ 'is-active': sessionId === conversation.id }"
              :data-conversation-id="conversation.id"
            >
              <el-button
                text
                class="conversation-list__open"
                :type="sessionId === conversation.id ? 'primary' : 'default'"
                @click="emit('open', conversation.id)"
              >
                {{ conversation.title }}
              </el-button>
              <el-button
                text
                size="small"
                :icon="Trash2"
                class="conversation-list__delete"
                :disabled="writesFrozen"
                :aria-label="t('aiChat.deleteConversation')"
                @click="emit('remove', conversation.id)"
              />
            </div>
          </div>
        </section>

        <el-button
          v-if="historyHasMore && !historySearch.trim()"
          size="small"
          text
          :loading="historyMoreLoading"
          @click="emit('load-more')"
        >
          {{ t('aiChat.loadOlderConversations') }}
        </el-button>
        <p v-if="historyPageError" class="conversation-list__empty" role="alert">
          {{ t('aiChat.historyLoadError') }}
        </p>
      </div>
    </div>

    <div v-if="costSummary" class="conversation-list__cost" :title="quotaTooltipText" role="status">
      <div class="quota-ring" aria-hidden="true">
        <svg class="quota-ring__svg" viewBox="0 0 36 36">
          <circle class="quota-ring__track" cx="18" cy="18" r="14" />
          <circle
            class="quota-ring__fill"
            :class="{
              'is-warn': quotaPercent !== null && quotaPercent >= 75 && quotaPercent < 90,
              'is-danger': quotaPercent !== null && quotaPercent >= 90,
            }"
            cx="18"
            cy="18"
            r="14"
            :stroke-dasharray="QUOTA_RING_CIRCUMFERENCE"
            :stroke-dashoffset="quotaRingOffset"
          />
        </svg>
        <span class="quota-ring__pct">
          {{ quotaPercent !== null ? `${quotaPercent}%` : costSummary.requestCount }}
        </span>
      </div>
      <div class="quota-ring__meta">
        <div class="conversation-list__cost-title">{{ t('aiChat.quotaTitle') }}</div>
        <div class="quota-ring__sub">{{ quotaStatusText }}</div>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Plus, Search, Trash2 } from '@lucide/vue'
  import type { AiConversation, AiCostSummary } from '@/api/ai'
  import { groupAiConversations } from '@/utils/aiConversationGroups'

  const props = defineProps<{
    open: boolean
    sending: boolean
    writesFrozen: boolean
    sessionId: string
    conversations: AiConversation[]
    historySearch: string
    historyLoading: boolean
    historyAvailable: boolean
    historyHasMore: boolean
    historyMoreLoading: boolean
    historyPageError: boolean
    costSummary: AiCostSummary | null
  }>()

  const emit = defineEmits<{
    'new-session': []
    'update:historySearch': [value: string]
    open: [id: string]
    remove: [id: string]
    retry: []
    'load-more': []
  }>()

  const { t } = useI18n({ useScope: 'global' })

  function onHistorySearchInput(value: string | number) {
    emit('update:historySearch', String(value))
  }

  const filteredConversations = computed(() => {
    const keyword = props.historySearch.trim().toLowerCase()
    if (!keyword) return props.conversations
    return props.conversations.filter((item) => item.title.toLowerCase().includes(keyword))
  })

  const groupedConversations = computed(() => groupAiConversations(filteredConversations.value))

  const QUOTA_RING_CIRCUMFERENCE = 2 * Math.PI * 14

  const quotaPercent = computed<number | null>(() => {
    const cost = props.costSummary?.estimatedCostUsd
    const budget = props.costSummary?.monthlyBudgetUsd
    if (typeof cost !== 'number' || typeof budget !== 'number' || budget <= 0) return null
    const reserved =
      typeof props.costSummary?.reservedCostUsd === 'number' &&
      props.costSummary.reservedCostUsd > 0
        ? props.costSummary.reservedCostUsd
        : 0
    const rawPct = Math.round(((cost + reserved) / budget) * 100)
    return Math.max(0, Math.min(100, rawPct))
  })

  const quotaRingOffset = computed(() => {
    const pct = quotaPercent.value ?? (props.costSummary?.requestCount ? 18 : 0)
    return QUOTA_RING_CIRCUMFERENCE * (1 - pct / 100)
  })

  const quotaStatusText = computed(() => {
    if (quotaPercent.value !== null) {
      return t('aiChat.quotaRemaining', { percent: Math.max(0, 100 - quotaPercent.value) })
    }
    return t('aiChat.quotaCallsOnly', { count: props.costSummary?.requestCount ?? 0 })
  })

  const quotaTooltipText = computed(() => {
    if (quotaPercent.value !== null) {
      return t('aiChat.quotaTooltipWithBudget', {
        used: quotaPercent.value,
        count: props.costSummary?.requestCount ?? 0,
      })
    }
    return t('aiChat.quotaCallsOnly', { count: props.costSummary?.requestCount ?? 0 })
  })
</script>

<style scoped>
  .conversation-list {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    padding: 12px;
    gap: 10px;
    background: var(--surface-recessed);
    border-right: 1px solid var(--color-border-light);
  }

  .conversation-list__top {
    display: grid;
    gap: 8px;
    flex: none;
  }

  .conversation-list__new-btn {
    width: 100%;
    justify-content: center;
    border-radius: var(--radius-control);
    font-weight: 600;
  }

  .conversation-list__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
    padding: 2px 4px 0;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  .conversation-list__scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding-right: 2px;
  }

  .conversation-list__skeleton {
    display: grid;
    gap: 8px;
    padding: 4px;
  }

  .conversation-list__skeleton-row {
    display: block;
    height: 30px;
    border-radius: var(--radius-control);
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-border-light) 55%, transparent) 25%,
      color-mix(in srgb, var(--color-bg-card) 85%, transparent) 50%,
      color-mix(in srgb, var(--color-border-light) 55%, transparent) 75%
    );
    background-size: 200% 100%;
    animation: ai-sidebar-shimmer 1.4s ease-in-out infinite;
  }

  .conversation-list__groups {
    display: grid;
    gap: 12px;
  }

  .conversation-list__group {
    display: grid;
    gap: 3px;
  }

  .conversation-list__group-label {
    padding: 2px 8px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
  }

  .conversation-list__items {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }

  .conversation-list__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 2px;
    min-width: 0;
    border-radius: var(--radius-control);
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .conversation-list__item:hover {
    background: color-mix(in srgb, var(--color-bg-card) 75%, transparent);
  }

  .conversation-list__item.is-active {
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
  }

  .conversation-list__open {
    min-width: 0;
    flex: 1;
    justify-content: flex-start;
    overflow: hidden;
    padding: 6px 8px;
    font-weight: 400;
  }

  .conversation-list__item.is-active .conversation-list__open {
    font-weight: 600;
  }

  .conversation-list__open :deep(span) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .conversation-list__delete {
    flex: none;
    padding: 6px;
    opacity: 0.48;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .conversation-list__item:hover .conversation-list__delete,
  .conversation-list__item:focus-within .conversation-list__delete {
    opacity: 1;
  }

  .conversation-list__delete:hover {
    color: var(--color-danger-text);
  }

  .conversation-list__fallback {
    display: grid;
    justify-items: start;
    gap: var(--space-xs);
    padding: 4px;
  }

  .conversation-list__empty {
    margin: 6px 4px;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }

  .conversation-list__cost {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 11px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .quota-ring {
    position: relative;
    flex: none;
    width: 34px;
    height: 34px;
    display: inline-grid;
    place-items: center;
  }

  .quota-ring__svg {
    width: 34px;
    height: 34px;
    transform: rotate(-90deg);
  }

  .quota-ring__track,
  .quota-ring__fill {
    fill: none;
    stroke-width: 3.2;
  }

  .quota-ring__track {
    stroke: var(--surface-recessed);
  }

  .quota-ring__fill {
    stroke: var(--color-primary);
    stroke-linecap: round;
    transition: stroke-dashoffset var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .quota-ring__fill.is-warn {
    stroke: var(--color-warning);
  }

  .quota-ring__fill.is-danger {
    stroke: var(--color-danger);
  }

  .quota-ring__pct {
    position: absolute;
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1;
  }

  .quota-ring__meta {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .conversation-list__cost-title {
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .quota-ring__sub {
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @keyframes ai-sidebar-shimmer {
    0% {
      background-position: 200% 0;
    }
    100% {
      background-position: -200% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .conversation-list__skeleton-row {
      animation: none;
    }
  }

  @media (max-width: 960px) {
    .conversation-list {
      border-right: 0;
      border-bottom: 1px solid var(--color-border-light);
    }

    .conversation-list__scroll {
      max-height: 160px;
    }
  }
</style>
