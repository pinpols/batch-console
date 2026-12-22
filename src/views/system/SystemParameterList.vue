<template>
  <PageContainer>
    <PageHeader>
      <template #actions>
        <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
          {{ t('systemParameterList.headerCreate') }}
        </el-button>
      </template>
    </PageHeader>

    <SectionCard>
      <ProTable
        auto-fill-height
        :data="pagedRows"
        :loading="tableBlocking"
        :total="filteredTotal"
        v-model:page="page"
        v-model:page-size="pageSize"
        :has-active-filters="!!keyword"
        @reset="onReset"
        @change="slicePage"
        :error="loadError"
        :on-retry="load"
      >
        <template #query>
          <ListPageQueryBar
            :filter-busy="filterBusy"
            :refresh-busy="loading"
            @search="onSearch"
            @reset="onReset"
            @refresh="() => runRefresh(load)"
          >
            <el-form-item :label="t('systemParameterList.keywordLabel')">
              <el-input
                class="query-w-200"
                v-model="kwDraft"
                clearable
                :placeholder="t('systemParameterList.keywordPlaceholder')"
              />
            </el-form-item>
          </ListPageQueryBar>
        </template>
        <el-table-column prop="key" :label="t('systemParameterList.colKey')" min-width="200">
          <template #default="{ row }">
            <CopyableText v-if="row.key" :text="row.key" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="value" :label="t('systemParameterList.colValue')" min-width="320">
          <template #default="{ row }">
            <div v-if="inlineEditingKey === row.key" class="param-inline-editor">
              <div class="param-inline-editor__controls">
                <el-input
                  v-if="isMultilineInline"
                  v-model="inlineDraft"
                  type="textarea"
                  :autosize="{ minRows: 2, maxRows: 5 }"
                  size="small"
                  :disabled="inlineSaving || writesFrozen"
                  :placeholder="t('systemParameterList.fieldValuePlaceholder')"
                  @keydown.ctrl.enter.prevent="
                    saveInlineEdit(row as { key: string; value: string })
                  "
                  @keydown.meta.enter.prevent="
                    saveInlineEdit(row as { key: string; value: string })
                  "
                  @keydown.esc.prevent="cancelInlineEdit"
                />
                <el-input
                  v-else
                  v-model="inlineDraft"
                  size="small"
                  :disabled="inlineSaving || writesFrozen"
                  :placeholder="t('systemParameterList.fieldValuePlaceholder')"
                  @keydown.enter.prevent="saveInlineEdit(row as { key: string; value: string })"
                  @keydown.esc.prevent="cancelInlineEdit"
                />
                <div class="param-inline-editor__actions">
                  <el-button
                    type="primary"
                    size="small"
                    :icon="Check"
                    :loading="inlineSaving"
                    :disabled="writesFrozen"
                    :aria-label="t('systemParameterList.inlineSave')"
                    @click="saveInlineEdit(row as { key: string; value: string })"
                  />
                  <el-button
                    size="small"
                    :icon="X"
                    :disabled="inlineSaving"
                    :aria-label="t('systemParameterList.inlineCancel')"
                    @click="cancelInlineEdit"
                  />
                </div>
              </div>
              <div v-if="inlineError" class="param-inline-editor__error" role="alert">
                {{ inlineError }}
              </div>
            </div>
            <div
              v-else
              class="param-value-display"
              :class="{ 'is-editable': !writesFrozen }"
              :title="!writesFrozen ? t('systemParameterList.inlineEditHint') : undefined"
            >
              <span
                class="param-value-display__text"
                :role="writesFrozen ? undefined : 'button'"
                :tabindex="writesFrozen ? undefined : 0"
                :aria-label="writesFrozen ? undefined : t('systemParameterList.actionInlineEdit')"
                @click="!writesFrozen && startInlineEdit(row as { key: string; value: string })"
                @keydown.enter.prevent="
                  !writesFrozen && startInlineEdit(row as { key: string; value: string })
                "
                @keydown.space.prevent="
                  !writesFrozen && startInlineEdit(row as { key: string; value: string })
                "
              >
                <CopyableText v-if="row.value" :text="String(row.value)" :copyable="false" />
                <span v-else class="cell-empty">—</span>
              </span>
              <el-button
                v-if="!writesFrozen"
                link
                size="small"
                class="param-value-display__trigger"
                :icon="Pencil"
                :aria-label="t('systemParameterList.actionInlineEdit')"
                @click="startInlineEdit(row as { key: string; value: string })"
              />
            </div>
          </template>
        </el-table-column>
        <el-table-column
          :label="t('systemParameterList.colActions')"
          :width="parameterActionColumnWidth"
          fixed="right"
        >
          <template #default="{ row }">
            <RowActions :actions="parameterRowActions(row as { key: string; value: string })" />
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>

    <FormDialog
      v-model:visible="dialogVisible"
      :title="
        editingKey
          ? t('systemParameterList.dialogEditTitle')
          : t('systemParameterList.dialogCreateTitle')
      "
      :description="t('systemParameterList.formDescription')"
      size="sm"
      :saving="saveAction.loading.value"
      :submit-disabled="writesFrozen"
      @submit="save"
    >
      <el-form
        ref="paramFormRef"
        :model="form"
        :rules="formRules"
        label-position="top"
        @submit.prevent="save"
      >
        <el-form-item :label="t('systemParameterList.fieldKey')" prop="key">
          <el-input
            v-model="form.key"
            :disabled="!!editingKey"
            :placeholder="t('systemParameterList.fieldKeyPlaceholder')"
            maxlength="128"
          />
        </el-form-item>
        <el-form-item :label="t('systemParameterList.fieldValue')" prop="value">
          <el-input
            v-model="form.value"
            type="textarea"
            :rows="3"
            :placeholder="t('systemParameterList.fieldValuePlaceholder')"
          />
        </el-form-item>
      </el-form>
    </FormDialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import { ref, reactive, computed, nextTick } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import { Check, Pencil, Plus, X } from '@lucide/vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import {
    listSystemParameters,
    upsertSystemParameter,
    deleteSystemParameter,
  } from '@/api/systemParameters'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLocalList } from '@/composables/useLocalList'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'

  const tenant = useTenantStore()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const PARAM_VALUE_MAX_LENGTH = 4096
  const dialogVisible = ref(false)
  const editingKey = ref('')
  const inlineEditingKey = ref<string | null>(null)
  const inlineDraft = ref('')
  const inlineError = ref('')
  const inlineSaving = ref(false)
  const isMultilineInline = computed(
    () => inlineDraft.value.includes('\n') || inlineDraft.value.length > 80,
  )
  const allRows = ref<{ key: string; value: string }[]>([])
  const form = reactive({ key: '', value: '' })

  const { formRef: paramFormRef, validate: validateParamForm, clearValidate } = useFormValidate()
  const formRules: FormRules = {
    key: [
      rules.required(t('systemParameterList.keyRequired')),
      rules.pattern(/^[a-zA-Z0-9._-]+$/, t('systemParameterList.keyPattern')),
      rules.maxLength(128),
    ],
  }
  const kwDraft = ref('')
  const keyword = ref('')

  const filtered = computed(() => {
    const trimmedKeyword = keyword.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (!k) return allRows.value
    return allRows.value.filter((r) => r.key.toLowerCase().includes(k))
  })

  const {
    page,
    pageSize,
    rows: pagedRows,
    total: filteredTotal,
    resetPage,
  } = useLocalList(filtered)

  function slicePage() {}
  function onSearch() {
    return runSearch(() => {
      keyword.value = kwDraft.value
      resetPage()
    })
  }
  function onReset() {
    return runReset(() => {
      kwDraft.value = ''
      keyword.value = ''
      resetPage()
    })
  }

  function normalizeParameters(data: unknown): { key: string; value: string }[] {
    if (Array.isArray(data)) {
      // BE 返 List<SystemParameterEntity> {paramKey, paramValue, ...},翻译到本地 {key, value}
      return (data as Array<Record<string, unknown>>).map((r) => ({
        key: String(r.paramKey ?? r.key ?? ''),
        value: String(r.paramValue ?? r.value ?? ''),
      }))
    }
    return Object.entries(data as Record<string, string>).map(([key, value]) => ({
      key,
      value: String(value),
    }))
  }

  async function load(): Promise<boolean> {
    inlineEditingKey.value = null
    inlineError.value = ''
    return loadLatest(
      (ctx) => listSystemParameters(ctx.tenantId),
      (data) => {
        allRows.value = normalizeParameters(data)
      },
      {
        // 沿用失败清空列表且由页面错误态呈现的行为
        onError: () => {
          allRows.value = []
        },
        rethrow: false,
      },
    )
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    editingKey.value = ''
    form.key = ''
    form.value = ''
    dialogVisible.value = true
    void nextTick(clearValidate)
  }

  function openEdit(row: { key: string; value: string }) {
    inlineEditingKey.value = null
    inlineError.value = ''
    editingKey.value = row.key
    form.key = row.key
    form.value = row.value
    dialogVisible.value = true
    void nextTick(clearValidate)
  }

  function startInlineEdit(row: { key: string; value: string }) {
    if (writesFrozen.value || !ensureWriteAvailable()) return
    inlineEditingKey.value = row.key
    inlineDraft.value = row.value
    inlineError.value = ''
  }

  function cancelInlineEdit() {
    if (inlineSaving.value) return
    inlineEditingKey.value = null
    inlineDraft.value = ''
    inlineError.value = ''
  }

  async function saveInlineEdit(row: { key: string; value: string }) {
    if (inlineSaving.value || writesFrozen.value || !ensureWriteAvailable()) return
    if (inlineDraft.value.length > PARAM_VALUE_MAX_LENGTH) {
      inlineError.value = t('systemParameterList.valueTooLong', { max: PARAM_VALUE_MAX_LENGTH })
      return
    }
    if (inlineDraft.value === row.value) {
      cancelInlineEdit()
      return
    }
    inlineSaving.value = true
    inlineError.value = ''
    try {
      await upsertSystemParameter(tenant.tenantId, { key: row.key, value: inlineDraft.value })
      ElMessage.success(t('systemParameterList.saveSuccess'))
      inlineEditingKey.value = null
      inlineDraft.value = ''
      await load()
    } finally {
      inlineSaving.value = false
    }
  }

  const parameterActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('systemParameterList.actionEdit'), t('systemParameterList.actionDelete')],
      {
        minWidth: 160,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function parameterRowActions(row: { key: string; value: string }): RowAction[] {
    return [
      {
        key: 'edit',
        label: t('systemParameterList.actionEdit'),
        primary: true,
        onClick: () => openEdit(row),
      },
      {
        key: 'delete',
        label: t('systemParameterList.actionDelete'),
        danger: true,
        divided: true,
        onClick: () => confirmDelete(row),
      },
    ]
  }

  // useAsyncAction:连点抗抖,完成后 300ms 内 :loading 仍 true
  const saveAction = useAsyncAction(
    async () => {
      await upsertSystemParameter(tenant.tenantId, { key: form.key, value: form.value })
      ElMessage.success(t('systemParameterList.saveSuccess'))
      dialogVisible.value = false
      await load()
    },
    { cooldownMs: 300 },
  )

  async function save() {
    if (!ensureWriteAvailable()) return
    if (!(await validateParamForm())) return
    await saveAction.run()
  }

  async function confirmDelete(row: { key: string }) {
    try {
      await confirmDanger({
        verb: t('systemParameterList.deleteVerb'),
        target: t('systemParameterList.deleteTarget', { key: row.key }),
        consequence: t('systemParameterList.deleteConsequence'),
        irreversible: true,
      })
      await deleteSystemParameter(tenant.tenantId, row.key)
      ElMessage.success(t('systemParameterList.deleteSuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  useTenantReload(load)
</script>

<style scoped>
  .param-value-display {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    min-width: 0;
  }

  .param-value-display__text {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .param-value-display.is-editable .param-value-display__text {
    cursor: pointer;
    border-radius: var(--radius-xs);
    padding: 2px 4px;
    margin: -2px -4px;
    transition: background-color 0.15s ease;
  }

  .param-value-display.is-editable .param-value-display__text:hover,
  .param-value-display.is-editable .param-value-display__text:focus-visible {
    background: var(--color-bg-subtle);
  }

  .param-value-display.is-editable .param-value-display__text:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .param-value-display__trigger {
    flex: 0 0 auto;
    opacity: 0;
    transition: opacity var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .param-value-display:hover .param-value-display__trigger,
  .param-value-display:focus-within .param-value-display__trigger,
  .param-value-display__trigger:focus-visible {
    opacity: 0.9;
  }

  .param-inline-editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
  }

  .param-inline-editor__controls {
    display: flex;
    align-items: flex-start;
    gap: var(--space-xs);
  }

  .param-inline-editor__actions {
    display: flex;
    align-items: center;
    gap: var(--space-2xs);
    flex: 0 0 auto;
  }

  .param-inline-editor__error {
    color: var(--color-danger-text);
    font-size: var(--font-size-xs);
    line-height: 1.4;
  }
</style>
