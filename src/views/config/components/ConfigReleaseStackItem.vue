<template>
  <div class="cr-item" :class="{ 'is-stacked': group.hasStack && !expanded }">
    <div class="cr-rail">
      <span
        class="cr-rail__dot"
        :class="[
          `cr-tone-border--${configReleaseStatusTone(group.primary.configStatus)}`,
          { 'is-active': primaryActive },
        ]"
      />
      <span class="cr-rail__line" />
    </div>

    <div class="cr-stack" :class="{ 'is-collapsed': group.hasStack && !expanded }">
      <!-- 主卡片：未选中折叠为紧凑单行（一屏可直览 13–15 条），选中时自动展开详情摘要 -->
      <div
        class="cr-card cr-card--primary"
        :class="{ 'is-active': primaryActive }"
        role="button"
        tabindex="0"
        @click="emit('select', group.primary)"
        @keydown.enter="emit('select', group.primary)"
      >
        <div class="cr-card__row">
          <span class="cr-card__key" :title="group.primary.configKey">{{
            group.primary.configKey
          }}</span>
          <span
            class="cr-pill"
            :class="`cr-tone--${configReleaseStatusTone(group.primary.configStatus)}`"
          >
            {{ statusLabel(group.primary.configStatus) }}
          </span>
          <button
            v-if="group.hasStack"
            type="button"
            class="cr-stack__toggle"
            :class="{ 'is-open': expanded }"
            :aria-expanded="expanded"
            @click.stop="emit('toggle', group.key)"
          >
            <Layers :size="11" aria-hidden="true" />
            <span>{{
              expanded
                ? t('configReleaseList.versionStackCollapse')
                : t('configReleaseList.versionStackCount', { n: group.versions.length })
            }}</span>
            <ChevronDown :size="11" class="cr-stack__chev" aria-hidden="true" />
          </button>
          <span
            v-if="!primaryActive && group.primary.configName"
            class="cr-card__inline-name"
            :title="group.primary.configName"
          >
            {{ group.primary.configName }}
          </span>
          <span v-else class="cr-card__spacer" />
          <span v-if="!primaryActive" class="cr-card__ver-pill"
            >v{{ group.primary.versionNo }}</span
          >
          <span class="cr-card__time">{{
            fmtDatetime(group.primary.publishedAt ?? group.primary.createdAt)
          }}</span>
        </div>

        <div v-if="primaryActive" class="cr-card__expanded">
          <div class="cr-card__name">{{ group.primary.configName || group.primary.configKey }}</div>
          <div class="cr-card__meta">
            <span>
              {{ t('configReleaseList.colVersion') }}
              <span class="cr-card__meta-num">v{{ group.primary.versionNo }}</span>
            </span>
            <span>
              {{ t('configReleaseList.colType') }}
              <span class="cr-card__meta-val">{{ group.primary.configType || '—' }}</span>
            </span>
            <span>
              {{ t('configReleaseList.colCreatedBy') }}
              <span class="cr-card__meta-val">{{ group.primary.createdBy || '—' }}</span>
            </span>
          </div>
        </div>
      </div>

      <!-- 叠放态露出下层卡片边角，点击边角也可直接弹开历史版本 -->
      <div
        v-if="group.hasStack && !expanded"
        class="cr-stack__deck"
        :class="{ 'is-deep': group.history.length >= 2 }"
        aria-hidden="true"
        @click="emit('toggle', group.key)"
      >
        <span class="cr-stack__sheet cr-stack__sheet--1" />
        <span v-if="group.history.length >= 2" class="cr-stack__sheet cr-stack__sheet--2" />
      </div>

      <!-- 展开态：历史版本以弹簧物理滑动逐张展开，同样遵循单行紧凑/选中展开节奏 -->
      <Transition name="cr-stack-fan">
        <div v-if="group.hasStack && expanded" class="cr-stack__history">
          <div
            v-for="row in group.history"
            :key="row.id"
            class="cr-card cr-card--history"
            :class="{ 'is-active': selectedId === row.id }"
            role="button"
            tabindex="0"
            @click="emit('select', row)"
            @keydown.enter="emit('select', row)"
          >
            <div class="cr-card__row">
              <span class="cr-card__ver-badge">v{{ row.versionNo }}</span>
              <span
                class="cr-pill"
                :class="`cr-tone--${configReleaseStatusTone(row.configStatus)}`"
              >
                {{ statusLabel(row.configStatus) }}
              </span>
              <span class="cr-card__inline-name" :title="row.configName || row.configKey">
                {{ row.configName || row.configKey }}
              </span>
              <span class="cr-card__time">{{ fmtDatetime(row.publishedAt ?? row.createdAt) }}</span>
            </div>
            <div v-if="selectedId === row.id" class="cr-card__meta cr-card__meta--history">
              <span>
                {{ t('configReleaseList.colType') }}
                <span class="cr-card__meta-val">{{ row.configType || '—' }}</span>
              </span>
              <span>
                {{ t('configReleaseList.colCreatedBy') }}
                <span class="cr-card__meta-val">{{ row.createdBy || '—' }}</span>
              </span>
            </div>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { ChevronDown, Layers } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime } from '@/utils/datetime'
  import type { ConsoleConfigReleaseResponse } from '@/types/console-api'
  import { configReleaseStatusTone } from '../configReleasePresentation'
  import type { ConfigReleaseStackGroup } from '../configReleaseStack'

  const props = defineProps<{
    group: ConfigReleaseStackGroup
    selectedId: number | null
    expanded: boolean
    statusLabel: (status: string | undefined) => string
  }>()

  const emit = defineEmits<{
    select: [row: ConsoleConfigReleaseResponse]
    toggle: [key: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const primaryActive = computed(() => props.selectedId === props.group.primary.id)
</script>

<style scoped>
  .cr-item {
    display: flex;
    gap: 12px;
  }

  .cr-rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 12px;
    flex-shrink: 0;
  }

  .cr-rail__dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--color-bg-card);
    border: 2.5px solid var(--color-border);
    margin-top: 13px;
    z-index: 1;
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .cr-rail__dot.is-active {
    transform: scale(1.18);
  }

  .cr-tone-border--success {
    border-color: var(--color-success);
  }
  .cr-tone-border--warning {
    border-color: var(--color-warning);
  }
  .cr-tone-border--muted {
    border-color: var(--color-text-tertiary);
  }

  .cr-rail__line {
    flex: 1 1 0%;
    width: 2px;
    background: var(--color-border);
    margin: 2px 0;
  }

  .cr-stack {
    position: relative;
    flex: 1 1 0%;
    min-width: 0;
    margin-bottom: 5px;
  }

  .cr-stack.is-collapsed {
    margin-bottom: 10px;
  }

  .cr-card {
    position: relative;
    z-index: 2;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    padding: 7px 12px;
    cursor: pointer;
    transition:
      transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .cr-card:hover {
    border-color: var(--color-border-strong);
    background: var(--color-bg-subtle);
  }

  .cr-stack.is-collapsed:hover .cr-card--primary {
    transform: translateY(-1.5px);
    box-shadow: var(--shadow-card);
  }

  .cr-card.is-active {
    padding: 9px 13px;
    background: color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-card));
    border-color: var(--color-primary);
    box-shadow: var(--shadow-card);
  }

  /* 叠放物理卡片底边：紧凑露出 1~2 层错落缩进卡背 */
  .cr-stack__deck {
    position: relative;
    height: 5px;
    cursor: pointer;
  }

  .cr-stack__deck.is-deep {
    height: 9px;
  }

  .cr-stack__sheet {
    position: absolute;
    left: 0;
    right: 0;
    height: 12px;
    border: 1px solid var(--color-border-light);
    border-top: 0;
    border-radius: 0 0 var(--radius-control) var(--radius-control);
    background: var(--surface-recessed);
    transition:
      transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .cr-stack__sheet--1 {
    top: -7px;
    z-index: 1;
    transform: scaleX(0.978);
  }

  .cr-stack__sheet--2 {
    top: -3px;
    z-index: 0;
    transform: scaleX(0.954);
    opacity: 0.72;
  }

  .cr-stack.is-collapsed:hover .cr-stack__sheet--1 {
    transform: scaleX(0.982) translateY(2px);
    border-color: var(--color-border);
  }

  .cr-stack.is-collapsed:hover .cr-stack__sheet--2 {
    transform: scaleX(0.96) translateY(3.5px);
    border-color: var(--color-border);
  }

  .cr-stack__toggle {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 6px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .cr-stack__toggle:hover,
  .cr-stack__toggle.is-open {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 9%, var(--color-bg-card));
  }

  .cr-stack__chev {
    transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .cr-stack__toggle.is-open .cr-stack__chev {
    transform: rotate(180deg);
  }

  /* 历史版本展开区：左侧细竖线串联，卡片略微内收区分主次 */
  .cr-stack__history {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin-top: 5px;
    padding-left: 14px;
  }

  .cr-stack__history::before {
    content: '';
    position: absolute;
    left: 5px;
    top: 2px;
    bottom: 8px;
    width: 2px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
  }

  .cr-card--history {
    padding: 6px 11px;
    background: color-mix(in srgb, var(--surface-recessed) 65%, var(--color-bg-card));
  }

  .cr-card__row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    line-height: 1.35;
  }

  .cr-card__key {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 44%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12.5px;
    font-weight: 600;
    font-family: var(--font-mono);
    color: var(--color-primary-text);
  }

  .cr-card.is-active .cr-card__key {
    max-width: none;
  }

  .cr-card__inline-name {
    flex: 1 1 0%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12.5px;
    color: var(--color-text-secondary);
  }

  .cr-card__spacer {
    flex: 1 1 0%;
  }

  .cr-card__ver-pill {
    flex-shrink: 0;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .cr-card__ver-badge {
    flex-shrink: 0;
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 700;
    color: var(--color-text-primary);
  }

  .cr-card__time {
    flex-shrink: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono, monospace);
    font-variant-numeric: tabular-nums;
  }

  .cr-card__expanded {
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px dashed var(--color-border-light);
  }

  .cr-card__name {
    overflow-wrap: anywhere;
    font-size: 13px;
    color: var(--color-text-primary);
  }

  .cr-card__meta {
    margin-top: 5px;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .cr-card__meta--history {
    margin-top: 6px;
    padding-top: 5px;
    border-top: 1px dashed var(--color-border-light);
  }

  .cr-card__meta-num {
    font-family: var(--font-mono, monospace);
    color: var(--color-text-primary);
  }

  .cr-card__meta-val {
    color: var(--color-text-primary);
  }

  .cr-pill {
    flex-shrink: 0;
    font-size: var(--font-size-xs);
    padding: 1px 7px;
    border-radius: 6px;
    white-space: nowrap;
  }

  .cr-tone--success {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
  }
  .cr-tone--warning {
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 14%, transparent);
  }
  .cr-tone--muted {
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
  }

  /* 弹簧展开/收起物理过渡 */
  .cr-stack-fan-enter-active {
    transition:
      opacity 0.2s ease-out,
      transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .cr-stack-fan-leave-active {
    transition:
      opacity 0.14s ease-in,
      transform 0.16s ease-in;
  }
  .cr-stack-fan-enter-from,
  .cr-stack-fan-leave-to {
    opacity: 0;
    transform: translateY(-6px) scaleY(0.96);
    transform-origin: top center;
  }

  @media (prefers-reduced-motion: reduce) {
    .cr-rail__dot,
    .cr-card,
    .cr-stack__sheet,
    .cr-stack__chev,
    .cr-stack-fan-enter-active,
    .cr-stack-fan-leave-active {
      transition: none;
    }
  }
</style>
