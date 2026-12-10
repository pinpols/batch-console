<template>
  <ListPageQueryBar
    class="governance-query"
    :filter-busy="filterBusy"
    :refresh-busy="refreshBusy"
    @search="emit('search')"
    @reset="emit('reset')"
    @refresh="emit('refresh')"
  >
    <el-form-item :label="t('governanceFilter.keywordLabel')">
      <el-input
        :model-value="keyword"
        clearable
        :placeholder="keywordPlaceholder"
        class="query-w-320"
        @update:model-value="(v: string) => emit('update:keyword', v)"
      />
    </el-form-item>
    <el-form-item :label="t('governanceFilter.enabledLabel')">
      <el-select
        :model-value="enabled"
        clearable
        :placeholder="t('governanceFilter.allPlaceholder')"
        class="query-w-160"
        @update:model-value="(v: unknown) => emit('update:enabled', v as boolean | undefined)"
      >
        <el-option :label="t('governanceFilter.optEnabled')" :value="true" />
        <el-option :label="t('governanceFilter.optDisabled')" :value="false" />
      </el-select>
    </el-form-item>
  </ListPageQueryBar>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'

  const { t } = useI18n({ useScope: 'global' })

  defineProps<{
    keyword: string
    enabled: boolean | undefined
    keywordPlaceholder: string
    filterBusy: boolean
    refreshBusy: boolean
  }>()

  const emit = defineEmits<{
    (e: 'update:keyword', v: string): void
    (e: 'update:enabled', v: boolean | undefined): void
    (e: 'search'): void
    (e: 'reset'): void
    (e: 'refresh'): void
  }>()
</script>

<style scoped>
  .governance-query {
    margin-bottom: 12px;
  }
</style>
