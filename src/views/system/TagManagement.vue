<template>
  <component :is="inHub ? 'div' : PageContainer" :class="{ 'tm-embedded': inHub }">
    <PageHeader v-if="!inHub" compact />

    <div :class="inHub ? 'tag-pane' : 'workspace-card'">
      <div class="split-pane-container" :class="{ 'workspace-card__body': !inHub }">
        <div class="split-pane-layout">
          <!-- 左侧主区：全宽按标签搜索主表（点选任意行即可在右侧维护该资源全部标签） -->
          <div
            class="split-pane-layout__main tm-main"
            data-tag-pane="search"
            :aria-label="t('tagManagement.tabSearch')"
          >
            <TagSearchTab
              ref="searchTabRef"
              merged-pane
              :selected-resource="selectedResource"
              @select-resource="onSelectResource"
            />
          </div>

          <!-- 右侧维护侧栏：复用统一 SplitPaneCard 卡片壳（与主表边框、顶栏高度齐平） -->
          <SplitPaneCard
            as="aside"
            aside="md"
            padded
            :title="t('tagManagement.tabResource')"
            :count="tagRows.length"
            :highlighted="highlightedSection === 'resource'"
            data-tag-pane="resource"
          >
            <template #actions>
              <el-tooltip
                :content="t('tagResourceTab.needResourceTypeCode')"
                placement="top-end"
                :disabled="canCreate"
                :trigger-keys="[]"
              >
                <span class="add-tag-btn-wrap">
                  <el-button
                    size="small"
                    type="primary"
                    plain
                    :icon="Plus"
                    :disabled="!canCreate"
                    @click="openNewDialog"
                  >
                    {{ t('tagResourceTab.btnAddTag') }}
                  </el-button>
                </span>
              </el-tooltip>
            </template>

            <template #subhead>
              <form class="tm-locator" @submit.prevent="loadTags">
                <MetaSelect
                  v-model="queryForm.resourceType"
                  size="small"
                  clearable
                  class="tm-locator__type"
                  :placeholder="t('tagResourceTab.resourceTypeLabel')"
                  :options="resourceTypeOptions"
                />
                <el-input
                  v-model="queryForm.resourceCode"
                  size="small"
                  clearable
                  class="tm-locator__code"
                  :placeholder="t('tagResourceTab.resourceCodeLabel')"
                />
                <el-button
                  size="small"
                  native-type="submit"
                  :icon="Search"
                  :loading="loadingTags"
                  :aria-label="t('common.search')"
                />
              </form>
            </template>

            <div v-if="loadingTags && tagRows.length === 0" class="tm-inspector__skeleton">
              <el-skeleton :rows="3" animated />
            </div>

            <div v-else-if="loadTagsError" class="split-pane-card__state">
              <p class="split-pane-card__state-text">{{ t('empty.error') }}</p>
              <el-button size="small" @click="loadTags">{{ t('common.retry') }}</el-button>
            </div>

            <div v-else-if="tagRows.length === 0" class="split-pane-card__state">
              <span class="split-pane-card__state-icon" aria-hidden="true">
                <Tag :size="18" />
              </span>
              <p class="split-pane-card__state-text">
                {{ canCreate ? t('common.noData') : t('tagResourceTab.emptyNeedResource') }}
              </p>
            </div>

            <ul v-else class="tm-kv-list">
              <li v-for="row in tagRows" :key="String(row.tagKey)" class="tm-kv-row">
                <div class="tm-kv-row__head">
                  <CopyableText
                    v-if="row.tagKey"
                    :text="String(row.tagKey)"
                    class="tm-kv-row__key"
                  />
                  <div class="tm-kv-row__actions">
                    <button
                      type="button"
                      class="tm-kv-row__btn is-primary"
                      :title="t('common.save')"
                      :aria-label="t('common.save')"
                      :disabled="!loadedIdentityMatchesQuery || savingKey === String(row.tagKey)"
                      @click="saveRow(row)"
                    >
                      <Save :size="13" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="tm-kv-row__btn is-danger"
                      :title="t('tagResourceTab.btnDelete')"
                      :aria-label="t('tagResourceTab.btnDelete')"
                      :disabled="!loadedIdentityMatchesQuery || deletingKey === String(row.tagKey)"
                      @click="confirmDeleteTag(row)"
                    >
                      <Trash2 :size="13" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <el-input
                  v-model="editValueByKey[String(row.tagKey)]"
                  size="small"
                  clearable
                  :placeholder="t('tagResourceTab.valuePlaceholder')"
                  @keyup.enter="saveRow(row)"
                />
              </li>
            </ul>
          </SplitPaneCard>
        </div>
      </div>
    </div>

    <FormDialog
      v-model:visible="newDialogVisible"
      :title="t('tagResourceTab.dialogTitle')"
      size="sm"
      :saving="savingNew"
      @submit="saveNewTag"
    >
      <el-form label-position="top" class="tm-new-form" @submit.prevent="saveNewTag">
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
  </component>
</template>

<script setup lang="ts">
  import { computed, inject, reactive, ref } from 'vue'
  import { routeLocationKey } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Plus, Save, Search, Tag, Trash2 } from '@lucide/vue'
  import {
    deleteResourceTag,
    listResourceTags,
    upsertResourceTag,
    type ResourceType,
  } from '@/api/tags'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import SplitPaneCard from '@/components/common/SplitPaneCard.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import TagSearchTab from './components/TagSearchTab.vue'
  import {
    tagResourceIdentityMatches,
    type TagResourceIdentity,
  } from './components/tagResourceIdentity'

  const { t } = useI18n({ useScope: 'global' })
  const inHub = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null) != null
  const injectedRoute = inject(routeLocationKey, null)
  const tenant = useTenantStore()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const resourceTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'triggerResourceType'),
  )

  const highlightedSection = computed<'search' | 'resource' | null>(() => {
    const raw = injectedRoute?.query.tagTab ?? injectedRoute?.query.tab
    if (raw === 'search' || raw === 'resource') return raw
    return null
  })

  const searchTabRef = ref<{ loadKeys: () => Promise<boolean> } | null>(null)
  const selectedResource = ref<{ resourceType: string; resourceCode: string } | null>(null)

  const { loading: loadingTags, error: loadTagsError, load: loadTagsLatest } = useLatestListLoad()
  const queryForm = reactive({ resourceType: '' as string, resourceCode: '' })
  const canCreate = computed(
    () => !!queryForm.resourceType && queryForm.resourceCode.trim().length > 0,
  )
  const editValueByKey = reactive<Record<string, string>>({})
  const savingKey = ref('')
  const deletingKey = ref('')
  const tagRows = ref<Record<string, unknown>[]>([])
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

  function onSelectResource(target: { resourceType: string; resourceCode: string }) {
    selectedResource.value = target
    queryForm.resourceType = target.resourceType
    queryForm.resourceCode = target.resourceCode
    void loadTags()
  }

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
      void searchTabRef.value?.loadKeys()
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

  const savingNew = ref(false)
  const newTag = reactive({ tagKey: '', tagValue: '' })
  const newDialogVisible = ref(false)

  function openNewDialog() {
    newTag.tagKey = ''
    newTag.tagValue = ''
    newDialogVisible.value = true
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
        irreversible: true,
      })
      if (!tagResourceIdentityMatches(identity, currentIdentity())) {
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
      void searchTabRef.value?.loadKeys()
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
    selectedResource.value = null
  })
</script>

<style scoped>
  .tm-embedded,
  .tag-pane {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    min-width: 0;
    min-height: 0;
  }

  .tm-main > :deep(div) {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .tm-locator {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 30%, var(--color-bg-card));
  }

  .tm-locator__type {
    width: 108px;
    flex-shrink: 0;
  }

  .tm-locator__code {
    flex: 1 1 0%;
    min-width: 0;
  }

  .tm-inspector__skeleton {
    padding: 8px 0;
  }

  .tm-kv-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .tm-kv-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--color-bg-card);
  }

  .tm-kv-row__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }

  .tm-kv-row__key {
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .tm-kv-row__actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  .tm-kv-row__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .tm-kv-row__btn.is-primary:hover,
  .tm-kv-row__btn.is-primary:focus-visible {
    color: var(--color-primary);
    background: var(--color-primary-soft);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 30%, transparent);
    outline: none;
  }

  .tm-kv-row__btn.is-danger:hover,
  .tm-kv-row__btn.is-danger:focus-visible {
    color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-danger) 30%, transparent);
    outline: none;
  }

  .tm-kv-row__btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .add-tag-btn-wrap {
    display: inline-flex;
  }

  .tm-new-form {
    padding-top: 4px;
  }
</style>
