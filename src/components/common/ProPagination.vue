<template>
  <div class="pro-pagination">
    <!-- offset 模式:el-pagination 跳页 + 总数 -->
    <el-pagination
      v-if="mode === 'page'"
      size="small"
      background
      layout="total, sizes, prev, pager, next, jumper"
      :total="total ?? 0"
      :current-page="pageNo ?? 1"
      :page-size="pageSize"
      :page-sizes="pageSizes"
      @current-change="onPageChange"
      @size-change="onSizeChange"
    />

    <!-- cursor 模式:右置对齐，按「提示 → 条数选择 → 上一页 / 下一页」排布，与标准分页条保持一致 -->
    <div v-else class="pro-pagination__cursor">
      <span class="pro-pagination__hint">{{ t('proPagination.cursorHint') }}</span>
      <el-select
        :model-value="pageSize"
        size="small"
        :aria-label="t('proPagination.pageSizeLabel', { n: pageSize })"
        class="pro-pagination__size"
        @change="$emit('size-change', $event)"
      >
        <el-option
          v-for="size in pageSizes"
          :key="size"
          :label="t('proPagination.pageSizeLabel', { n: size })"
          :value="size"
        />
      </el-select>
      <div class="pro-pagination__nav">
        <button
          type="button"
          class="pro-pagination__arrow-btn"
          :disabled="!hasPrev"
          :aria-label="t('proPagination.prev')"
          :title="t('proPagination.prev')"
          @click="$emit('prev')"
        >
          <ChevronLeft :size="14" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="pro-pagination__arrow-btn"
          :disabled="!hasMore"
          :aria-label="t('proPagination.next')"
          :title="t('proPagination.next')"
          @click="$emit('next')"
        >
          <ChevronRight :size="14" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 双轨分页组件(ADR-031)。
   * - mode='page':渲染 el-pagination,支持跳页 + 总数
   * - mode='cursor':渲染「上一页 / 下一页 + size」,不支持跳页 / 总数
   */
  import { useI18n } from 'vue-i18n'
  import { ChevronLeft, ChevronRight } from '@lucide/vue'
  import type { PaginationMode } from '@/api/pagination'
  import { DEFAULT_PAGE_SIZES } from '@/constants/pagination'

  const { t } = useI18n({ useScope: 'global' })

  withDefaults(
    defineProps<{
      mode: PaginationMode
      pageNo?: number | null
      pageSize: number
      total?: number | null
      hasMore: boolean
      hasPrev?: boolean
      pageSizes?: number[]
    }>(),
    {
      pageNo: 1,
      total: 0,
      hasPrev: false,
      pageSizes: () => [...DEFAULT_PAGE_SIZES],
    },
  )

  const emit = defineEmits<{
    'page-change': [pageNo: number]
    'size-change': [pageSize: number]
    next: []
    prev: []
  }>()

  function onPageChange(n: number) {
    emit('page-change', n)
  }
  function onSizeChange(n: number) {
    emit('size-change', n)
  }
</script>

<style scoped>
  .pro-pagination {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-sm, 8px);
    width: 100%;
    margin-top: var(--page-block-gap);
    padding-top: var(--page-block-gap);
    border-top: 1px solid var(--color-border-light);
  }

  .pro-pagination__cursor {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: var(--space-sm, 8px);
    margin-left: auto;
  }

  .pro-pagination__nav {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .pro-pagination__arrow-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-height-sm);
    height: var(--control-height-sm);
    min-width: var(--control-height-sm);
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--el-border-radius-small, 4px);
    background: var(--el-fill-color-light, var(--color-bg-subtle));
    color: var(--color-text-primary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .pro-pagination__arrow-btn:hover:not(:disabled) {
    color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
  }

  .pro-pagination__arrow-btn:disabled {
    color: var(--color-text-secondary);
    opacity: 0.55;
    cursor: not-allowed;
  }

  .pro-pagination__size {
    width: clamp(82px, 7.2vw, 108px);
    flex: 0 0 auto;
  }

  .pro-pagination__hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }
</style>
