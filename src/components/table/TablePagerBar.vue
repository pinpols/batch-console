<template>
  <div v-show="visible" class="table-pager-bar">
    <el-pagination
      :current-page="page"
      :page-size="pageSize"
      :total="total"
      :page-sizes="pageSizes"
      :disabled="disabled"
      size="small"
      :layout="resolvedLayout"
      background
      @current-change="onPageChange"
      @size-change="onSizeChange"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { DEFAULT_PAGE_SIZES } from '@/constants/pagination'

  const props = withDefaults(
    defineProps<{
      page: number
      pageSize: number
      total: number
      pageSizes?: number[]
      /** 总条数不超过每页条数时隐藏（空表也隐藏） */
      hideWhenSinglePage?: boolean
      disabled?: boolean
      layout?: string
    }>(),
    {
      pageSizes: () => [...DEFAULT_PAGE_SIZES],
      hideWhenSinglePage: false,
      disabled: false,
      layout: undefined,
    },
  )

  const resolvedLayout = computed(() => {
    if (props.layout) return props.layout
    // 固定页大小（仅 1 个档位）时收起无意义的下拉与跳页，适配弹窗/抽屉/次级小表
    return (props.pageSizes?.length ?? 0) <= 1
      ? 'total, prev, pager, next'
      : 'total, sizes, prev, pager, next, jumper'
  })

  const emit = defineEmits<{
    (e: 'update:page', v: number): void
    (e: 'update:pageSize', v: number): void
  }>()

  // 一级列表右下角分页条默认常驻展示（含 0 条与单页态），避免切页/筛选时分页栏忽隐忽现引起布局跳动
  const visible = computed(() => {
    if (!props.hideWhenSinglePage) return true
    if (props.total <= 0) return false
    const minSize = Math.min(...(props.pageSizes ?? [props.pageSize]))
    return props.total > minSize
  })

  function onPageChange(p: number) {
    emit('update:page', p)
  }

  /** 仅上报每页条数；翻回第 1 页由 ProTable 等父组件处理 */
  function onSizeChange(s: number) {
    emit('update:pageSize', s)
  }
</script>
