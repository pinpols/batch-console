<template>
  <div>
    <ProTable
      :data="pagedSearchResults"
      :loading="searching"
      :error="searchError"
      :on-retry="doSearch"
      :total="searchTotal"
      v-model:page="searchPage"
      v-model:page-size="searchPageSize"
      :row-class-name="mergedPane ? searchRowClassName : undefined"
      @row-click="onSearchRowClick"
    >
      <template #query>
        <ListPageQueryBar
          :filter-busy="searchFilterBusy"
          :refresh-busy="searching"
          @search="() => runTagSearch(doSearch)"
          @reset="onResetTagSearch"
          @refresh="() => runTagSearchRefresh(doSearch)"
        >
          <template #leading>
            <slot name="mode" />
          </template>
          <el-form-item :label="t('tagSearchTab.resourceTypeLabel')">
            <MetaSelect
              v-model="searchFilters.resourceType"
              clearable
              :placeholder="t('tagSearchTab.resourceTypePlaceholder')"
              class="query-w-140"
              :options="resourceTypeOptions"
            />
          </el-form-item>
          <el-form-item :label="t('tagSearchTab.tagKeyLabel')">
            <!-- tagKey 改用 autocomplete:已注册 tagKey 作为下拉建议,省掉原"已注册 Key"独立面板。
                 BE 一开始就预拉了 tagKeys 列表,这里直接消费,0 额外请求。 -->
            <!-- el-autocomplete 的 #default 槽在 popper teleport 渲染,
                 scoped-slot 上下文易丢失(currentRenderingInstance 为 null → 'ce' NPE)。
                 我们的建议项只展示 value 纯文本,EP 默认渲染等价,去掉自定义槽。 -->
            <el-autocomplete
              v-model="searchForm.tagKey"
              :fetch-suggestions="suggestTagKeys"
              :placeholder="t('tagSearchTab.tagKeyPlaceholder')"
              :trigger-on-focus="true"
              class="query-w-180"
              clearable
            />
          </el-form-item>
          <el-form-item :label="t('tagSearchTab.tagValueLabel')">
            <el-input
              v-model="searchForm.tagValue"
              clearable
              :placeholder="t('tagSearchTab.tagValuePlaceholder')"
              class="query-w-140"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <!-- 自定义 empty 状态:区分"还没搜"和"搜了无结果",避免冷冰冰的"暂无数据" -->
      <template #empty>
        <EmptyState
          v-if="!hasSearched"
          :title="t('tagSearchTab.emptyInitialTitle')"
          :description="t('tagSearchTab.emptyInitialDesc')"
          :image-size="80"
        />
        <EmptyState
          v-else
          variant="filter-empty"
          :title="t('tagSearchTab.emptyNoMatchTitle')"
          :description="t('tagSearchTab.emptyNoMatchDesc')"
          :image-size="80"
        >
          <template #action>
            <el-button plain @click="onResetTagSearch">{{ t('common.reset') }}</el-button>
          </template>
        </EmptyState>
      </template>
      <el-table-column prop="resourceType" :label="t('tagSearchTab.colResourceType')" width="140">
        <template #default="{ row }">
          <StatusTag
            v-if="row.resourceType"
            :value="String(row.resourceType)"
            category="triggerResourceType"
          />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="resourceCode"
        :label="t('tagSearchTab.colResourceCode')"
        min-width="200"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.resourceCode" :text="String(row.resourceCode)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="tagKey" :label="t('tagSearchTab.colTagKey')" min-width="160">
        <template #default="{ row }">
          <CopyableText v-if="row.tagKey" :text="String(row.tagKey)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="tagValue" :label="t('tagSearchTab.colTagValue')" min-width="200">
        <template #default="{ row }">
          <CopyableText v-if="row.tagValue" :text="String(row.tagValue)" :copyable="false" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
    </ProTable>
  </div>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const props = defineProps<{
    mergedPane?: boolean
    selectedResource?: { resourceType: string; resourceCode: string } | null
  }>()
  const emit = defineEmits<{
    selectResource: [{ resourceType: string; resourceCode: string }]
    countChange: [number]
  }>()
  const { t } = useI18n({ useScope: 'global' })
  import { searchByTag, listTagKeys } from '@/api/tags'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { trimmedText } from '@/utils/trimmedText'

  const tenant = useTenantStore()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const resourceTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'triggerResourceType'),
  )

  const {
    loading: searching,
    error: searchError,
    load: loadSearchLatest,
    invalidate: invalidateSearchLatest,
  } = useLatestListLoad()
  const { load: loadKeysLatest } = useLatestListLoad()
  const {
    filterBusy: searchFilterBusy,
    runSearch: runTagSearch,
    runReset: runTagSearchReset,
    runRefresh: runTagSearchRefresh,
  } = useListFilterFeedback(searching)

  const searchForm = reactive({ tagKey: '', tagValue: '' })
  const searchFilters = reactive({ resourceType: '' as string })

  const searchResults = ref<Record<string, unknown>[]>([])
  const tagKeys = ref<string[]>([])
  // 用于区分"还没搜过"和"搜了但无结果"的两种空态
  const hasSearched = ref(false)

  const filteredSearchResults = computed(() => {
    let rows = searchResults.value
    const rt = trimmedText(searchFilters.resourceType)
    if (rt) rows = rows.filter((x) => String(x.resourceType ?? '') === rt)
    return rows
  })
  const {
    page: searchPage,
    pageSize: searchPageSize,
    rows: pagedSearchResults,
    total: searchTotal,
    goToPage,
  } = useLocalList(filteredSearchResults)
  watch(
    () => filteredSearchResults.value.length,
    (len) => {
      emit('countChange', len)
      const maxPage = Math.max(1, Math.ceil(len / searchPageSize.value))
      if (searchPage.value > maxPage) goToPage(maxPage)
    },
    { immediate: true },
  )

  function searchRowClassName({ row }: { row: Record<string, unknown> }) {
    if (!props.mergedPane) return ''
    const rt = String(row.resourceType ?? '')
    const rc = String(row.resourceCode ?? '')
    const isSelected =
      props.selectedResource != null &&
      props.selectedResource.resourceType === rt &&
      props.selectedResource.resourceCode === rc
    return isSelected
      ? 'tag-search-row-clickable tag-search-row-selected'
      : 'tag-search-row-clickable'
  }

  function onSearchRowClick(row: Record<string, unknown>) {
    if (!props.mergedPane) return
    const resourceType = String(row.resourceType ?? '').trim()
    const resourceCode = String(row.resourceCode ?? '').trim()
    if (!resourceType || !resourceCode) return
    emit('selectResource', { resourceType, resourceCode })
  }

  function onResetTagSearch() {
    void runTagSearchReset(() => {
      searchForm.tagKey = ''
      searchForm.tagValue = ''
      searchFilters.resourceType = ''
      searchResults.value = []
      hasSearched.value = false
    })
  }

  // autocomplete 回调:按输入前缀模糊匹配已注册 tagKey
  function suggestTagKeys(queryString: string, cb: (items: { value: string }[]) => void) {
    const trimmedQuery = queryString.trim()
    const q = trimmedQuery.toLowerCase()
    const matched = q ? tagKeys.value.filter((k) => k.toLowerCase().includes(q)) : tagKeys.value
    const suggestions = matched.slice(0, 20).map((value) => ({ value }))
    cb(suggestions)
  }

  async function doSearch(): Promise<boolean> {
    // 与原实现一致：先使上一次搜索失效，再校验租户与必填参数
    invalidateSearchLatest()
    if (!tenant.tenantId) return false
    if (!searchForm.tagKey.trim()) {
      ElMessage.warning(t('tagSearchTab.tagKeyRequired'))
      return false
    }
    const tagKey = searchForm.tagKey
    const tagValue = searchForm.tagValue || undefined
    return loadSearchLatest(
      (ctx) => searchByTag(ctx.tenantId, tagKey, tagValue),
      (data) => {
        searchResults.value = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
        hasSearched.value = true
      },
      {
        rethrow: false,
        onError: () => {
          searchResults.value = []
          hasSearched.value = true
        },
      },
    )
  }

  async function loadKeys(): Promise<boolean> {
    return loadKeysLatest(
      (ctx) => listTagKeys(ctx.tenantId),
      (data) => {
        // BE 可能返回 string[] 也可能 {key}[],归一成 string[]
        const tagKeyRows = Array.isArray(data) ? data : []
        const normalizedTagKeys = tagKeyRows.map((x) => {
          if (typeof x === 'string') return x
          if (x && typeof x === 'object' && 'key' in x)
            return String((x as Record<string, unknown>).key ?? '')
          return String(x ?? '')
        })
        tagKeys.value = normalizedTagKeys
      },
      {
        rethrow: false,
        onError: () => {
          tagKeys.value = []
        },
      },
    )
  }

  watch(
    () => tenant.tenantId,
    () => {
      searchResults.value = []
      tagKeys.value = []
      hasSearched.value = false
      searching.value = false
      searchError.value = null
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    searchResults.value = []
    tagKeys.value = []
    hasSearched.value = false
    void loadKeys()
  })

  defineExpose({ loadKeys })
</script>

<style scoped>
  :deep(.tag-search-row-clickable) {
    cursor: pointer;
  }

  :deep(.tag-search-row-selected > td.el-table__cell) {
    background-color: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card)) !important;
  }
  .tag-search__type {
    width: clamp(134px, 11vw, 160px);
    max-width: 100%;
  }

  .tag-search__key {
    width: clamp(190px, 21vw, 320px);
    max-width: 100%;
  }

  .tag-search__value {
    width: clamp(170px, 17vw, 260px);
    max-width: 100%;
  }

  @media (max-width: 900px) {
    .tag-search__key,
    .tag-search__value {
      width: min(320px, 100%);
    }
  }

  .tag-search__suggest {
    font-size: 13px;
    color: var(--color-text-primary);
  }
</style>
