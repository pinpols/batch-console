<template>
  <div>
    <ProTable
      :data="pagedSearchResults.records"
      :loading="searching"
      :error="searchError"
      :on-retry="doSearch"
      :total="pagedSearchResults.total"
      v-model:page="searchPage"
      v-model:page-size="searchPageSize"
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
              class="query-w-220"
              clearable
            />
          </el-form-item>
          <el-form-item :label="t('tagSearchTab.tagValueLabel')">
            <el-input
              v-model="searchForm.tagValue"
              clearable
              :placeholder="t('tagSearchTab.tagValuePlaceholder')"
              class="query-w-180"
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

  const { t } = useI18n({ useScope: 'global' })
  import { toPageResult } from '@/api/adapters'
  import { searchByTag, listTagKeys } from '@/api/tags'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import { trimmedText } from '@/utils/trimmedText'

  const tenant = useTenantStore()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const resourceTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'triggerResourceType'),
  )

  const { loading: searching, error: searchError, run: runSearchTag } = useListLoadState()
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

  const searchPage = ref(1)
  const searchPageSize = ref(15)

  const filteredSearchResults = computed(() => {
    let rows = searchResults.value
    const rt = trimmedText(searchFilters.resourceType)
    if (rt) rows = rows.filter((x) => String(x.resourceType ?? '') === rt)
    return rows
  })
  const pagedSearchResults = computed(() =>
    toPageResult(filteredSearchResults.value, searchPage.value, searchPageSize.value),
  )
  watch(
    () => filteredSearchResults.value.length,
    (len) => {
      const maxPage = Math.max(1, Math.ceil(len / searchPageSize.value))
      if (searchPage.value > maxPage) searchPage.value = maxPage
    },
  )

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

  const searchScope = useTenantRequestScope()
  const keysScope = useTenantRequestScope()
  async function doSearch() {
    const request = searchScope.begin()
    if (!request.tenantId) return
    if (!searchForm.tagKey.trim()) {
      ElMessage.warning(t('tagSearchTab.tagKeyRequired'))
      return
    }
    await runSearchTag(
      async () => {
        const data = await searchByTag(
          request.tenantId,
          searchForm.tagKey,
          searchForm.tagValue || undefined,
        )
        if (!searchScope.isCurrent(request)) return
        searchResults.value = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
        hasSearched.value = true
      },
      () => searchScope.isCurrent(request),
    ).catch(() => {
      if (!searchScope.isCurrent(request)) return
      searchResults.value = []
      hasSearched.value = true
    })
  }

  async function loadKeys() {
    const request = keysScope.begin()
    if (!request.tenantId) return
    try {
      const data = await listTagKeys(request.tenantId)
      if (!keysScope.isCurrent(request)) return
      // BE 可能返回 string[] 也可能 {key}[],归一成 string[]
      const tagKeyRows = Array.isArray(data) ? data : []
      const normalizedTagKeys = tagKeyRows.map((x) => {
        if (typeof x === 'string') return x
        if (x && typeof x === 'object' && 'key' in x)
          return String((x as Record<string, unknown>).key ?? '')
        return String(x ?? '')
      })
      tagKeys.value = normalizedTagKeys
    } catch {
      if (!keysScope.isCurrent(request)) return
      tagKeys.value = []
    }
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
</script>

<style scoped>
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
