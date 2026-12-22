<template>
  <li v-if="divided" class="el-dropdown-menu__item--divided" role="separator" />
  <li class="el-dropdown-menu__item timezone-entry" @click.stop>
    <el-dropdown
      trigger="click"
      placement="left-start"
      popper-class="timezone-dropdown-popper"
      :show-arrow="false"
      @command="changeDisplayTimezone"
    >
      <button
        type="button"
        class="timezone-entry__hit"
        :aria-label="timezoneTooltip"
        :title="timezoneTooltip"
      >
        <el-icon><TimezoneIcon /></el-icon>
        <span class="timezone-entry__label">{{ t('layoutHeader.timezoneLabel') }}</span>
        <span class="timezone-entry__offset">{{ timezoneOffsetLabel(currentTimezone) }}</span>
        <ChevronRight :size="13" class="timezone-entry__caret" aria-hidden="true" />
      </button>
      <template #dropdown>
        <el-dropdown-menu class="timezone-menu">
          <li class="timezone-menu__header" role="presentation">
            <div class="timezone-menu__title-row">
              <span class="timezone-menu__label">{{ t('layoutHeader.timezoneLabel') }}</span>
              <span class="timezone-menu__current">{{ currentTimezone }}</span>
            </div>
            <p class="timezone-menu__hint">{{ t('layoutHeader.timezoneScopeHint') }}</p>
          </li>
          <el-dropdown-item
            v-for="timezone in timezoneOptions"
            :key="timezone"
            :command="timezone"
            :class="{ 'is-active': timezone === currentTimezone }"
          >
            <span class="timezone-option">
              <span class="timezone-option__check" aria-hidden="true">
                <Check v-if="timezone === currentTimezone" :size="14" />
              </span>
              <span class="timezone-option__name">{{ timezone }}</span>
              <span class="timezone-option__offset">{{ timezoneOffsetLabel(timezone) }}</span>
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </li>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Check, ChevronRight, Globe2 as TimezoneIcon } from '@lucide/vue'
  import {
    displayTimezone,
    getDisplayTimezoneOptions,
    getTimezoneOffsetLabel,
    writeDisplayTimezone,
  } from '@/constants/timezone'

  defineProps<{ divided?: boolean }>()
  const { t } = useI18n({ useScope: 'global' })
  const currentTimezone = displayTimezone
  const timezoneOptions = computed(() => getDisplayTimezoneOptions(currentTimezone.value))
  const timezoneOffsetLabel = getTimezoneOffsetLabel
  const timezoneTooltip = computed(() =>
    t('layoutHeader.timezoneTooltipWithCurrent', { timezone: currentTimezone.value }),
  )

  function changeDisplayTimezone(timezone: string | number | object) {
    if (typeof timezone !== 'string' || timezone === currentTimezone.value) return
    try {
      writeDisplayTimezone(timezone)
      ElMessage.info({
        icon: TimezoneIcon,
        message: t('layoutHeader.timezoneChanged', { timezone }),
      })
    } catch {
      ElMessage.error(t('layoutHeader.invalidTimezone'))
    }
  }
</script>

<style scoped>
  .timezone-entry {
    padding: 0;
  }

  .timezone-entry :deep(.el-dropdown) {
    display: block;
    width: 100%;
  }

  .timezone-entry__hit {
    display: flex;
    align-items: center;
    gap: 0;
    width: 100%;
    margin: 0;
    padding: 7px 12px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    line-height: 22px;
    text-align: left;
    cursor: pointer;
    outline: none; /* focus-ring-override: 下一条 .timezone-entry__hit:focus-visible 提供替代焦点环 */
  }

  .timezone-entry__hit:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: -2px;
    border-radius: var(--radius-sm);
  }

  .timezone-entry__label {
    flex: 1 1 auto;
  }

  .timezone-entry__offset {
    flex: 0 0 auto;
    margin-left: 8px;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
  }

  .timezone-entry__caret {
    flex-shrink: 0;
    margin-left: 2px;
    color: var(--color-text-tertiary);
    opacity: 0.72;
  }

  :global(.timezone-dropdown-popper .timezone-menu) {
    width: 268px;
    padding: 4px;
  }

  :global(.timezone-dropdown-popper .timezone-menu__header) {
    padding: 8px 10px 9px;
    margin-bottom: 4px;
    border-bottom: 1px solid var(--color-border-light);
    list-style: none;
  }

  :global(.timezone-dropdown-popper .timezone-menu__title-row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  :global(.timezone-dropdown-popper .timezone-menu__label) {
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1.3;
  }

  :global(.timezone-dropdown-popper .timezone-menu__current) {
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
  }

  :global(.timezone-dropdown-popper .timezone-menu__hint) {
    margin: 6px 0 0;
    color: var(--color-text-tertiary);
    font-size: 11px;
    line-height: 1.45;
    white-space: normal;
  }

  :global(.timezone-dropdown-popper .el-dropdown-menu__item) {
    padding: 0 10px;
    height: 30px;
    line-height: 30px;
    border-radius: var(--radius-sm);
    margin: 1px 0;
  }

  :global(.timezone-dropdown-popper .el-dropdown-menu__item.is-active) {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    color: var(--color-primary-text);
  }

  :global(.timezone-dropdown-popper .timezone-option) {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
  }

  :global(.timezone-dropdown-popper .timezone-option__check) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    flex: 0 0 14px;
    color: var(--color-primary-text);
  }

  :global(.timezone-dropdown-popper .timezone-option__name) {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  :global(.timezone-dropdown-popper .el-dropdown-menu__item.is-active .timezone-option__name) {
    font-weight: 600;
  }

  :global(.timezone-dropdown-popper .timezone-option__offset) {
    flex: 0 0 auto;
    margin-left: auto;
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  :global(.timezone-dropdown-popper .el-dropdown-menu__item.is-active .timezone-option__offset) {
    color: var(--color-primary-text);
  }
</style>
