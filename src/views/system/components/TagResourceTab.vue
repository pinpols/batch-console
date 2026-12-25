<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingTags"
      @search="() => runSearch(loadTags)"
      @reset="() => runReset(resetTagFilter)"
      @refresh="() => runRefresh(loadTags)"
    >
      <template #leading>
        <slot name="mode" />
      </template>
      <el-form-item :label="t('tagResourceTab.resourceTypeLabel')">
        <MetaSelect
          v-model="queryForm.resourceType"
          clearable
          :placeholder="t('tagResourceTab.resourceTypePlaceholder')"
          class="query-w-140"
          :options="resourceTypeOptions"
        />
      </el-form-item>
      <el-form-item :label="t('tagResourceTab.resourceCodeLabel')">
        <el-input
          v-model="queryForm.resourceCode"
          clearable
          :placeholder="t('tagResourceTab.resourceCodePlaceholder')"
          class="query-w-220"
        />
      </el-form-item>
    </ListPageQueryBar>

    <DataState
      inline
      :loading="loadingTags"
      :error="loadTagsError"
      :has-data="tagRows.length > 0"
      :on-retry="loadTags"
    >
      <el-table
        v-loading="loadingTags"
        :data="pagedTagRows"
        stripe
        border
        size="small"
        class="console-table"
      >
        <template #empty>
          <EmptyState
            variant="empty"
            :description="canCreate ? t('common.noData') : t('tagResourceTab.emptyNeedResource')"
            :image-size="80"
          />
        </template>
        <el-table-column prop="tagKey" :label="t('tagResourceTab.colTagKey')" min-width="220">
          <template #default="{ row }">
            <CopyableText v-if="row.tagKey" :text="String(row.tagKey)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('tagResourceTab.colTagValue')" min-width="260">
          <template #default="{ row }">
            <el-input
              v-model="editValueByKey[String(row.tagKey)]"
              clearable
              :placeholder="t('tagResourceTab.valuePlaceholder')"
            />
          </template>
        </el-table-column>
        <el-table-column :label="t('tagResourceTab.colActions')" width="170" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button
                size="small"
                plain
                type="primary"
                :icon="Save"
                :loading="savingKey === String(row.tagKey)"
                :disabled="!loadedIdentityMatchesQuery"
                @click="saveRow(row)"
              >
                {{ t('common.save') }}
              </el-button>
              <el-button
                size="small"
                plain
                type="danger"
                :icon="Trash2"
                :loading="deletingKey === String(row.tagKey)"
                :disabled="!loadedIdentityMatchesQuery"
                @click="confirmDeleteTag(row)"
              >
                {{ t('tagResourceTab.btnDelete') }}
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </DataState>
    <TablePagerBar
      v-model:page="tagPage"
      v-model:page-size="tagPageSize"
      :total="tagTotal"
      @update:page-size="changeTagPageSize"
    />

    <FormDialog
      v-model:visible="newDialogVisible"
      :title="t('tagResourceTab.dialogTitle')"
      size="sm"
      :saving="savingNew"
      @submit="saveNewTag"
    >
      <el-form label-position="top" class="new-dialog-form" @submit.prevent="saveNewTag">
        <el-form-item :label="t('tagResourceTab.fieldTagKey')" required>
          <el-input
            v-model="newTag.tagKey"
            :placeholder="t('tagResourceTab.tagKeyPlaceholder')"
            maxlength="64"
          />
        </el-form-item>
        <el-form-item :label="t('tagResourceTab.fieldTagValue')">
          <el-input
            v-model="newTag.tagValue"
            :placeholder="t('tagResourceTab.tagValueOptionalPlaceholder')"
          />
        </el-form-item>
      </el-form>
    </FormDialog>
  </div>
</template>

<script setup lang="ts">
  import FormDialog from '@/components/common/FormDialog.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { Save, Trash2 } from '@lucide/vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { listResourceTags, upsertResourceTag, deleteResourceTag } from '@/api/tags'
  import type { ResourceType } from '@/api/tags'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import { tagResourceIdentityMatches } from './tagResourceIdentity'
  import type { TagResourceIdentity } from './tagResourceIdentity'

  const tenant = useTenantStore()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const resourceTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'triggerResourceType'),
  )

  const { loading: loadingTags, error: loadTagsError, load: loadTagsLatest } = useLatestListLoad()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingTags)
  const queryForm = reactive({ resourceType: '' as string, resourceCode: '' })
  const canCreate = computed(
    () => !!queryForm.resourceType && queryForm.resourceCode.trim().length > 0,
  )
  // 父组件(TagManagement)的「新增」按钮按此 gating。此前父组件靠 ref 读本组件 expose 的
  // computed(resourceTabRef.value?.canCreate?.value),跨组件 computed 依赖追踪偶发不触发 → 表单填好
  // 按钮却不解锁(e2e 实测 ~1/3 偶发)。改为显式 emit,父组件用普通 ref 接,reactivity 可靠。
  const emit = defineEmits<{
    canCreateChange: [boolean]
    changed: []
    countChange: [number]
  }>()
  watch(canCreate, (v) => emit('canCreateChange', v), { immediate: true })
  const editValueByKey = reactive<Record<string, string>>({})
  const savingKey = ref('')
  const deletingKey = ref('')
  const tagRows = ref<Record<string, unknown>[]>([])
  const {
    page: tagPage,
    pageSize: tagPageSize,
    rows: pagedTagRows,
    total: tagTotal,
    goToPage,
    changePageSize: changeTagPageSize,
  } = useLocalList(tagRows)
  watch(
    () => tagRows.value.length,
    (len) => {
      emit('countChange', len)
      const maxPage = Math.max(1, Math.ceil(len / tagPageSize.value))
      if (tagPage.value > maxPage) goToPage(maxPage)
    },
    { immediate: true },
  )
  const loadedIdentity = ref<TagResourceIdentity | null>(null)
  let loadGeneration = 0
  const currentIdentity = (): TagResourceIdentity => ({
    tenantId: String(tenant.tenantId),
    resourceType: queryForm.resourceType,
    resourceCode: queryForm.resourceCode,
  })
  const loadedIdentityMatchesQuery = computed(() =>
    tagResourceIdentityMatches(loadedIdentity.value, currentIdentity()),
  )

  function resetTagFilter() {
    loadGeneration += 1
    queryForm.resourceType = ''
    queryForm.resourceCode = ''
    tagRows.value = []
    loadedIdentity.value = null
  }

  const savingNew = ref(false)
  const newTag = reactive({ tagKey: '', tagValue: '' })
  const newDialogVisible = ref(false)

  async function loadTags(): Promise<boolean> {
    if (!queryForm.resourceType || !queryForm.resourceCode.trim()) {
      ElMessage.warning(t('tagResourceTab.needResourceTypeCode'))
      return false
    }
    const requestIdentity = currentIdentity()
    const requestGeneration = ++loadGeneration
    return loadTagsLatest(
      async (ctx) => {
        try {
          const data = await listResourceTags(
            ctx.tenantId,
            requestIdentity.resourceType as ResourceType,
            requestIdentity.resourceCode,
          )
          const requestWasSuperseded = requestGeneration !== loadGeneration
          const responseMatchesCurrentResource = tagResourceIdentityMatches(
            requestIdentity,
            currentIdentity(),
          )
          return requestWasSuperseded || !responseMatchesCurrentResource
            ? { commit: false as const, data: [] as Record<string, unknown>[] }
            : {
                commit: true as const,
                data: Array.isArray(data) ? (data as Record<string, unknown>[]) : [],
              }
        } catch (err) {
          if (requestGeneration !== loadGeneration) {
            return { commit: false as const, data: [] as Record<string, unknown>[] }
          }
          throw err
        }
      },
      (payload) => {
        if (!payload.commit) return
        tagRows.value = payload.data
        loadedIdentity.value = requestIdentity
        Object.keys(editValueByKey).forEach((k) => delete editValueByKey[k])
        payload.data.forEach((row) => {
          const tagKey = String(row.tagKey ?? '')
          editValueByKey[tagKey] = row.tagValue ? String(row.tagValue) : ''
        })
      },
      {
        rethrow: false,
        onError: () => {
          if (requestGeneration === loadGeneration) {
            tagRows.value = []
            loadedIdentity.value = null
          }
        },
      },
    )
  }

  async function upsertTag(
    tagKey: string,
    tagValue: string,
    identity: TagResourceIdentity = currentIdentity(),
  ) {
    if (!identity.resourceType || !identity.resourceCode.trim()) {
      ElMessage.warning(t('tagResourceTab.selectAbove'))
      return false
    }
    if (!tagKey.trim()) {
      ElMessage.warning(t('tagResourceTab.tagKeyRequired'))
      return false
    }
    try {
      await upsertResourceTag(identity.tenantId, {
        resourceType: identity.resourceType as ResourceType,
        resourceCode: identity.resourceCode,
        tagKey,
        ...(tagValue ? { tagValue } : {}),
      })
      ElMessage.success(t('tagResourceTab.savedToast'))
      await loadTags()
      emit('changed')
      return true
    } catch {
      ElMessage.error(t('tagResourceTab.saveFailed'))
      return false
    }
  }

  async function saveRow(row: Record<string, unknown>) {
    if (!loadedIdentityMatchesQuery.value || !loadedIdentity.value) {
      ElMessage.warning(t('tagResourceTab.selectAbove'))
      return
    }
    const k = String(row.tagKey ?? '')
    savingKey.value = k
    try {
      await upsertTag(k, editValueByKey[k] ?? '', loadedIdentity.value)
    } finally {
      savingKey.value = ''
    }
  }

  async function saveNewTag() {
    if (!newTag.tagKey.trim()) {
      ElMessage.warning(t('tagResourceTab.tagKeyRequired'))
      return
    }
    savingNew.value = true
    try {
      const saved = await upsertTag(newTag.tagKey.trim(), newTag.tagValue.trim())
      if (!saved) return
      newTag.tagKey = ''
      newTag.tagValue = ''
      newDialogVisible.value = false
    } finally {
      savingNew.value = false
    }
  }

  function openNewDialog() {
    newTag.tagKey = ''
    newTag.tagValue = ''
    newDialogVisible.value = true
  }

  async function confirmDeleteTag(row: Record<string, unknown>) {
    if (!loadedIdentityMatchesQuery.value || !loadedIdentity.value) {
      ElMessage.warning(t('tagResourceTab.selectAbove'))
      return
    }
    const identity = { ...loadedIdentity.value }
    deletingKey.value = String(row.tagKey ?? '')
    try {
      await confirmDanger({
        verb: t('tagResourceTab.deleteVerb'),
        target: t('tagResourceTab.deleteTarget', { key: row.tagKey }),
        consequence: t('tagResourceTab.deleteConsequence', {
          type: identity.resourceType,
          code: identity.resourceCode,
        }),
        // 后端为物理删除（delete from），无法恢复
        irreversible: true,
      })
      const identityAfterConfirmation = currentIdentity()
      if (!tagResourceIdentityMatches(identity, identityAfterConfirmation)) {
        ElMessage.warning(t('tagResourceTab.selectAbove'))
        return
      }
      await deleteResourceTag(
        identity.tenantId,
        identity.resourceType,
        identity.resourceCode,
        String(row.tagKey),
      )
      ElMessage.success(t('tagResourceTab.deletedToast'))
      await loadTags()
      emit('changed')
    } catch {
      /* cancel */
    } finally {
      deletingKey.value = ''
    }
  }

  useTenantReload(() => {
    loadGeneration += 1
    tagRows.value = []
    loadedIdentity.value = null
  })

  function selectResource(resourceType: string, resourceCode: string) {
    queryForm.resourceType = resourceType
    queryForm.resourceCode = resourceCode
    goToPage(1)
    void loadTags()
  }

  defineExpose({ openNewDialog, canCreate, selectResource })
</script>

<style scoped>
  .tag-query__type {
    width: clamp(134px, 11vw, 160px);
    max-width: 100%;
  }

  .tag-query__code {
    width: clamp(170px, 17vw, 260px);
    max-width: 100%;
  }

  @media (max-width: 900px) {
    .tag-query__code {
      width: min(320px, 100%);
    }
  }

  .new-dialog-form {
    padding-top: 4px;
  }
</style>
