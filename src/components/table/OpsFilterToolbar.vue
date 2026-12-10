<template>
  <section class="ops-filter-toolbar">
    <div v-if="$slots.saved" class="ops-filter-toolbar__saved">
      <slot name="saved" />
    </div>

    <form
      class="ops-filter-toolbar__main"
      @submit.prevent="emit('search')"
      @keydown.enter="onFormEnter"
    >
      <div v-if="$slots.status" class="ops-filter-toolbar__status">
        <slot name="status" />
      </div>
      <div class="ops-filter-toolbar__filters">
        <slot />
      </div>
      <div class="ops-filter-toolbar__actions">
        <slot name="before-actions" />
        <el-button
          v-if="showSearch"
          type="primary"
          native-type="button"
          :icon="Search"
          :loading="filterBusy"
          :disabled="disabled"
          @click="emit('search')"
        >
          {{ t('common.search') }}
        </el-button>
        <el-button
          v-if="showReset"
          plain
          native-type="button"
          :disabled="disabled || filterBusy"
          @click="emit('reset')"
        >
          {{ t('common.reset') }}
        </el-button>
        <span
          v-if="(showSearch || showReset) && showRefresh"
          class="ops-actions__sep"
          aria-hidden="true"
        />
        <el-button
          v-if="showRefresh"
          plain
          native-type="button"
          class="ops-icon-btn"
          :icon="Refresh"
          :title="t('common.refresh')"
          :aria-label="t('common.refresh')"
          :loading="refreshBusy"
          :disabled="disabled"
          @click="emit('refresh')"
        >
          <span class="sr-only">{{ t('common.refresh') }}</span>
        </el-button>
        <span ref="tailRef" class="ops-actions__tail" />
        <slot name="actions" />
      </div>
    </form>

    <div v-if="$slots.context" class="ops-filter-toolbar__context">
      <slot name="context" />
    </div>
    <slot name="monitor" />
  </section>
</template>

<script setup lang="ts">
  import { inject, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh, Search } from '@lucide/vue'
  import { PRO_TABLE_QUERY_TAIL_KEY } from './proTableContext'

  withDefaults(
    defineProps<{
      filterBusy?: boolean
      refreshBusy?: boolean
      disabled?: boolean
      showSearch?: boolean
      showReset?: boolean
      showRefresh?: boolean
    }>(),
    {
      filterBusy: false,
      refreshBusy: false,
      disabled: false,
      showSearch: true,
      showReset: true,
      showRefresh: true,
    },
  )

  const emit = defineEmits<{
    (event: 'search'): void
    (event: 'reset'): void
    (event: 'refresh'): void
  }>()

  const { t } = useI18n({ useScope: 'global' })

  function onFormEnter(event: KeyboardEvent) {
    if (event.isComposing) return
    const target = event.target as HTMLElement | null
    if (!target || target.tagName !== 'INPUT') return
    // 下拉检索框内回车用于选中候选项，不触发整栏查询
    if (target.closest('.el-select, .el-autocomplete, .el-cascader')) return
    event.preventDefault()
    emit('search')
  }

  const tailRef = ref<HTMLElement | null>(null)
  const proTableTail = inject(PRO_TABLE_QUERY_TAIL_KEY, null)
  onMounted(() => {
    if (proTableTail) proTableTail.value = tailRef.value
  })
  onBeforeUnmount(() => {
    if (proTableTail && proTableTail.value === tailRef.value) {
      proTableTail.value = null
    }
  })
</script>

<style scoped>
  .ops-filter-toolbar {
    /* 按工具栏自身宽度换行：带侧栏时内容区远窄于视口，按视口判断会把筛选项挤成一窄列 */
    container-type: inline-size;
    display: grid;
    min-width: 0;
    margin: 2px 0 6px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-input);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .ops-filter-toolbar__saved {
    display: flex;
    align-items: center;
    min-height: 32px;
    padding: 4px 10px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .ops-filter-toolbar__main {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 6px 10px;
  }

  .ops-filter-toolbar__status {
    display: flex;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    flex: 0 0 auto;
  }

  .ops-filter-toolbar__filters {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 6px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .ops-filter-toolbar__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    flex: 0 0 auto;
    flex-wrap: wrap;
    max-width: 100%;
  }

  .ops-filter-toolbar__actions :deep(.el-button + .el-button) {
    margin-left: 0;
  }

  .ops-filter-toolbar__actions :deep(.el-button) {
    min-width: 66px;
    padding-inline: 10px;
  }

  .ops-actions__sep {
    display: inline-block;
    width: 1px;
    height: 18px;
    margin: 0 2px;
    background: var(--color-border-light);
    flex-shrink: 0;
  }

  .ops-actions__tail {
    display: inline-flex;
    align-items: center;
  }

  .ops-actions__tail:empty {
    display: none;
  }

  .ops-filter-toolbar__actions :deep(.el-button.ops-icon-btn) {
    width: var(--control-height-md);
    min-width: var(--control-height-md);
    height: var(--control-height-md);
    padding: 0;
    justify-content: center;
  }

  .ops-filter-toolbar__actions :deep(.el-button.ops-icon-btn > span) {
    margin-left: 0;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .ops-filter-toolbar__context {
    padding: 0 10px 6px;
  }

  .ops-filter-toolbar__filters :deep(.el-input),
  .ops-filter-toolbar__filters :deep(.el-select),
  .ops-filter-toolbar__filters :deep(.el-date-editor) {
    min-width: 0;
    max-width: 100%;
  }

  @container (max-width: 1180px) {
    .ops-filter-toolbar__main {
      align-items: center;
      flex-wrap: wrap;
    }

    .ops-filter-toolbar__filters {
      flex: 1 1 320px;
    }

    .ops-filter-toolbar__actions {
      margin-left: auto;
    }
  }

  @media (max-width: 720px) {
    .ops-filter-toolbar__main,
    .ops-filter-toolbar__filters,
    .ops-filter-toolbar__actions {
      align-items: stretch;
      flex-direction: column;
    }

    .ops-filter-toolbar__main {
      flex-wrap: nowrap;
    }

    .ops-filter-toolbar__status,
    .ops-filter-toolbar__filters,
    .ops-filter-toolbar__actions {
      width: 100%;
    }

    .ops-filter-toolbar__filters {
      order: 0;
      flex-basis: auto;
    }

    .ops-filter-toolbar__actions {
      margin-left: 0;
    }

    .ops-filter-toolbar__actions :deep(.el-button) {
      width: 100%;
      margin-left: 0;
    }
  }
</style>
