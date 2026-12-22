<template>
  <DetailDrawer
    :visible="modelValue"
    class="tenant-pkg-guide-drawer"
    :title="t('tenantPackageImportWizard.guideDrawerTitle')"
    size="min(1280px, 94vw)"
    destroy-on-close
    @update:visible="emit('update:modelValue', $event)"
    @open="loadGuideIfNeeded"
  >
    <template #header>
      <div class="guide-drawer-head">
        <div class="guide-drawer-head__base">
          <el-tooltip
            :content="t('nav.collapseToggle')"
            placement="bottom"
            :show-after="200"
            :trigger-keys="[]"
          >
            <button
              type="button"
              class="guide-drawer-head__toggle"
              :aria-label="t('nav.collapseToggle')"
              :aria-pressed="navCollapsed"
              @click="navCollapsed = !navCollapsed"
            >
              <PanelLeftOpen v-if="navCollapsed" :size="15" aria-hidden="true" />
              <PanelLeftClose v-else :size="15" aria-hidden="true" />
            </button>
          </el-tooltip>
          <span class="guide-drawer-head__title">
            {{ t('tenantPackageImportWizard.guideDrawerTitle') }}
          </span>
          <el-tooltip
            :content="t('tenantPackageImportWizard.guideDrawerIntroBody')"
            placement="bottom"
            :show-after="150"
            :trigger-keys="[]"
          >
            <button
              type="button"
              class="guide-drawer-head__info"
              :aria-label="t('tenantPackageImportWizard.guideDrawerIntroBody')"
            >
              <Info :size="14" aria-hidden="true" />
            </button>
          </el-tooltip>
        </div>
        <template v-if="activeSheet">
          <span class="guide-drawer-head__divider" aria-hidden="true" />
          <div class="guide-drawer-head__sheet">
            <h3 class="guide__title">{{ activeSheet.sheetName }}</h3>
            <span class="guide__counts">
              {{
                t('tenantPackageImportWizard.guideSheetSummary', {
                  total: activeSheet.columns.length,
                  required: requiredCount,
                })
              }}
            </span>
            <el-tag
              v-if="activeSheet.appliesTo"
              size="small"
              type="primary"
              effect="plain"
              class="guide__applies-tag"
            >
              {{ activeSheet.appliesTo }}
            </el-tag>
          </div>
        </template>
      </div>
    </template>

    <div v-loading="loading" class="guide" :class="{ 'guide--nav-collapsed': navCollapsed }">
      <!-- 左侧：工作表目录，按当前筛选显示每张表命中的列数，搜索时直接看出哪些表有结果 -->
      <nav
        v-show="!navCollapsed"
        class="guide__nav"
        :aria-label="t('tenantPackageImportWizard.guideNavTitle')"
      >
        <p class="guide__nav-title">{{ t('tenantPackageImportWizard.guideNavTitle') }}</p>
        <ul class="guide__sheets">
          <li v-for="item in sheetItems" :key="item.sheet.sheetName">
            <button
              type="button"
              class="guide__sheet"
              :class="{
                'guide__sheet--active': item.sheet.sheetName === activeSheet?.sheetName,
                'guide__sheet--empty': item.matched === 0,
              }"
              :aria-current="item.sheet.sheetName === activeSheet?.sheetName ? 'true' : undefined"
              @click="sheetName = item.sheet.sheetName"
            >
              <span class="guide__sheet-name">{{ item.sheet.sheetName }}</span>
              <span class="guide__sheet-count">
                {{ t('tenantPackageImportWizard.guideNavMatched', { count: item.matched }) }}
              </span>
            </button>
          </li>
        </ul>
      </nav>

      <section class="guide__main">
        <div class="guide__toolbar">
          <!-- 窄屏或手动折叠左侧目录时，改用下拉选择工作表 -->
          <el-select
            v-model="sheetName"
            class="guide__sheet-select"
            :class="{ 'guide__sheet-select--visible': navCollapsed }"
            size="small"
            filterable
            :placeholder="t('tenantPackageImportWizard.guideSheetPlaceholder')"
            :aria-label="t('tenantPackageImportWizard.guideSheetPlaceholder')"
          >
            <el-option
              v-for="item in sheetItems"
              :key="item.sheet.sheetName"
              :label="`${item.sheet.sheetName}（${t('tenantPackageImportWizard.guideNavMatched', { count: item.matched })}）`"
              :value="item.sheet.sheetName"
            />
          </el-select>
          <el-input
            v-model="keyword"
            class="guide__search"
            size="small"
            clearable
            :prefix-icon="Search"
            :placeholder="t('tenantPackageImportWizard.guideSearchPlaceholder')"
            :aria-label="t('tenantPackageImportWizard.guideSearchPlaceholder')"
          />
          <el-select
            v-model="scenario"
            class="guide__scenario"
            size="small"
            filterable
            :placeholder="t('tenantPackageImportWizard.guideScenarioPlaceholder')"
            :aria-label="t('tenantPackageImportWizard.guideScenarioPlaceholder')"
          >
            <el-option
              v-for="option in scenarioOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
          <el-segmented v-model="levelFilter" size="small" :options="levelOptions" />
        </div>

        <el-table
          class="guide__table console-table"
          :data="visibleColumns"
          row-key="columnName"
          size="small"
          height="100%"
          :empty-text="t('common.noData')"
        >
          <el-table-column type="expand" width="38">
            <template #default="{ row }">
              <div class="guide-detail">
                <div class="guide-detail__block">
                  <span class="guide-detail__label">
                    {{ t('tenantPackageImportWizard.guideColFillExample') }}
                  </span>
                  <div class="guide-detail__code-wrap">
                    <pre>{{ row.fillExample || row.example || '—' }}</pre>
                    <el-tooltip
                      v-if="row.fillExample || row.example"
                      :content="t('tenantPackageImportWizard.guideCopyExample')"
                      placement="top"
                      :show-after="150"
                      :trigger-keys="[]"
                    >
                      <button
                        type="button"
                        class="guide-detail__copy"
                        :class="{ 'is-copied': copiedColumn === row.columnName }"
                        :aria-label="t('tenantPackageImportWizard.guideCopyExample')"
                        @click="
                          copyFillExample(row.columnName, String(row.fillExample || row.example))
                        "
                      >
                        <Check
                          v-if="copiedColumn === row.columnName"
                          :size="13"
                          aria-hidden="true"
                        />
                        <Copy v-else :size="13" aria-hidden="true" />
                      </button>
                    </el-tooltip>
                  </div>
                </div>
                <div class="guide-detail__side">
                  <div class="guide-detail__block">
                    <span class="guide-detail__label">
                      {{ t('tenantPackageImportWizard.guideColAppliesTo') }}
                    </span>
                    <p class="guide-detail__value">{{ row.appliesTo || '—' }}</p>
                  </div>
                  <div v-if="row.allowedValues?.length" class="guide-detail__block">
                    <span class="guide-detail__label">
                      {{ t('tenantPackageImportWizard.guideColAllowed') }}
                    </span>
                    <CopyableText
                      class="guide-detail__allowed"
                      :text="row.allowedValues.join(' / ')"
                    />
                  </div>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('tenantPackageImportWizard.guideColColumn')" min-width="180">
            <template #default="{ row }">
              <div class="guide-column">
                <CopyableText
                  v-if="row.columnName"
                  class="guide-mono"
                  :text="String(row.columnName)"
                />
                <span v-else class="cell-empty">—</span>
                <el-tag
                  size="small"
                  effect="plain"
                  :type="levelTag(row).type"
                  class="guide-mini-tag"
                >
                  {{ levelTag(row).label }}
                </el-tag>
                <el-tag
                  v-if="row.readOnly"
                  size="small"
                  type="info"
                  effect="plain"
                  class="guide-mini-tag"
                >
                  {{ t('tenantPackageImportWizard.guideReadOnly') }}
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('tenantPackageImportWizard.guideColFormat')" width="86">
            <template #default="{ row }">
              <span class="guide-format">{{ row.format || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column
            :label="t('tenantPackageImportWizard.guideColDescription')"
            min-width="200"
          >
            <template #default="{ row }">
              <div class="guide-description">
                <span class="guide-description__text">{{ row.description || '—' }}</span>
                <div v-if="row.allowedValues?.length" class="guide-description__values">
                  <el-tag
                    v-for="value in row.allowedValues.slice(0, ALLOWED_PREVIEW)"
                    :key="value"
                    size="small"
                    type="info"
                    effect="plain"
                    class="guide-enum-tag"
                  >
                    {{ value }}
                  </el-tag>
                  <span
                    v-if="row.allowedValues.length > ALLOWED_PREVIEW"
                    class="guide-description__more"
                  >
                    {{
                      t('tenantPackageImportWizard.guideAllowedMore', {
                        count: row.allowedValues.length - ALLOWED_PREVIEW,
                      })
                    }}
                  </span>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column :label="t('tenantPackageImportWizard.guideColDefault')" min-width="160">
            <template #default="{ row }">
              <span class="guide-cell-text">{{ row.defaultBehavior || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('tenantPackageImportWizard.guideColExample')" min-width="120">
            <template #default="{ row }">
              <CopyableText v-if="row.example" class="guide-mono" :text="String(row.example)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
        </el-table>
      </section>
    </div>
  </DetailDrawer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Check, Copy, Info, PanelLeftClose, PanelLeftOpen, Search } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'
  import {
    tenantPackageGuide,
    type TenantPackageColumnGuide,
    type TenantPackageSampleScenario,
    type TenantPackageSheetGuide,
  } from '@/api/tenantPackageExcel'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { guideMatchesScenario } from './tenantPackageGuide'

  defineProps<{ modelValue: boolean }>()
  const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

  const { t } = useI18n({ useScope: 'global' })

  /** 说明列下直接展示的可选值个数，其余收进展开行。 */
  const ALLOWED_PREVIEW = 6

  type LevelFilter = 'all' | 'required' | 'common' | 'advanced'

  const loading = ref(false)
  const navCollapsed = ref(false)
  const sheets = shallowRef<TenantPackageSheetGuide[]>([])
  const sheetName = ref('')
  const keyword = ref('')
  const scenario = ref<TenantPackageSampleScenario>('ALL')
  const levelFilter = ref<LevelFilter>('all')

  const scenarioOptions = computed<Array<{ label: string; value: TenantPackageSampleScenario }>>(
    () => [
      { label: t('tenantPackageImportWizard.scenarioAll'), value: 'ALL' },
      { label: t('tenantPackageImportWizard.scenarioImportDelimited'), value: 'IMPORT_DELIMITED' },
      {
        label: t('tenantPackageImportWizard.scenarioImportFixedWidth'),
        value: 'IMPORT_FIXED_WIDTH',
      },
      { label: t('tenantPackageImportWizard.scenarioImportExcel'), value: 'IMPORT_EXCEL' },
      { label: t('tenantPackageImportWizard.scenarioImportXml'), value: 'IMPORT_XML' },
      { label: t('tenantPackageImportWizard.scenarioImportJson'), value: 'IMPORT_JSON' },
      { label: t('tenantPackageImportWizard.scenarioExportDelimited'), value: 'EXPORT_DELIMITED' },
      {
        label: t('tenantPackageImportWizard.scenarioExportFixedWidth'),
        value: 'EXPORT_FIXED_WIDTH',
      },
      { label: t('tenantPackageImportWizard.scenarioExportExcel'), value: 'EXPORT_EXCEL' },
      { label: t('tenantPackageImportWizard.scenarioExportJson'), value: 'EXPORT_JSON' },
      { label: t('tenantPackageImportWizard.scenarioProcess'), value: 'PROCESS' },
      { label: t('tenantPackageImportWizard.scenarioDispatch'), value: 'DISPATCH' },
      { label: t('tenantPackageImportWizard.scenarioAtomic'), value: 'ATOMIC' },
      { label: t('tenantPackageImportWizard.scenarioWorkflow'), value: 'WORKFLOW' },
      { label: t('tenantPackageImportWizard.scenarioSchedule'), value: 'SCHEDULE' },
    ],
  )

  const levelOptions = computed(() => [
    { label: t('tenantPackageImportWizard.guideFilterAll'), value: 'all' },
    { label: t('tenantPackageImportWizard.guideFilterRequired'), value: 'required' },
    { label: t('tenantPackageImportWizard.guideFilterCommon'), value: 'common' },
    { label: t('tenantPackageImportWizard.guideFilterAdvanced'), value: 'advanced' },
  ])

  /** 后端 guideLevel 取值为中文层级；必填优先于层级展示。 */
  function levelTag(column: { required?: boolean; guideLevel?: string }): {
    label: string
    type: 'danger' | 'primary' | 'warning' | 'info'
  } {
    if (column.required)
      return { label: t('tenantPackageImportWizard.guideRequired'), type: 'danger' }
    if (column.guideLevel === '常用') {
      return { label: t('tenantPackageImportWizard.guideFilterCommon'), type: 'primary' }
    }
    if (column.guideLevel === '高级') {
      return { label: t('tenantPackageImportWizard.guideFilterAdvanced'), type: 'warning' }
    }
    return { label: t('tenantPackageImportWizard.guideOptional'), type: 'info' }
  }

  function columnMatches(
    column: TenantPackageColumnGuide,
    sheet: TenantPackageSheetGuide,
  ): boolean {
    if (!guideMatchesScenario([sheet.appliesTo ?? '', column.appliesTo ?? ''], scenario.value)) {
      return false
    }
    if (levelFilter.value === 'required' && !column.required) return false
    if (levelFilter.value === 'common' && column.guideLevel !== '常用') return false
    if (levelFilter.value === 'advanced' && column.guideLevel !== '高级') return false
    const query = keyword.value.trim().toLowerCase()
    if (!query) return true
    const searchable = [
      column.columnName,
      column.guideLevel,
      column.format,
      column.description,
      column.example,
      column.fillExample,
      column.defaultBehavior,
      column.appliesTo,
      ...(column.allowedValues ?? []),
    ]
    return searchable.some((value) => value && String(value).toLowerCase().includes(query))
  }

  const sheetItems = computed(() =>
    sheets.value.map((sheet) => ({
      sheet,
      matched: sheet.columns.filter((column) => columnMatches(column, sheet)).length,
    })),
  )

  const activeSheet = computed<TenantPackageSheetGuide | null>(
    () =>
      sheets.value.find((sheet) => sheet.sheetName === sheetName.value) ?? sheets.value[0] ?? null,
  )

  const requiredCount = computed(
    () => activeSheet.value?.columns.filter((column) => column.required).length ?? 0,
  )

  const visibleColumns = computed<TenantPackageColumnGuide[]>(() => {
    const sheet = activeSheet.value
    return sheet ? sheet.columns.filter((column) => columnMatches(column, sheet)) : []
  })

  const copiedColumn = ref<string | null>(null)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })

  async function copyFillExample(columnName: string | undefined, text: string) {
    const ok = await copyText(text)
    if (ok) {
      ElMessage.success(t('tenantPackageImportWizard.guideCopiedToast'))
      copiedColumn.value = columnName ?? null
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copiedColumn.value = null
      }, 1500)
    } else {
      ElMessage.warning(t('tenantPackageImportWizard.guideCopyFailedToast'))
    }
  }

  async function loadGuideIfNeeded() {
    if (sheets.value.length || loading.value) return
    loading.value = true
    try {
      const response = await tenantPackageGuide()
      sheets.value = response.sheets ?? []
      sheetName.value = sheets.value[0]?.sheetName ?? ''
    } finally {
      loading.value = false
    }
  }
</script>

<style scoped>
  :global(.tenant-pkg-guide-drawer .el-drawer__header) {
    margin-bottom: 0;
    padding: 10px 16px;
    border-bottom: 1px solid var(--color-border-light);
  }

  :global(.tenant-pkg-guide-drawer .el-drawer__body) {
    padding: 0;
    overflow: hidden;
  }

  .guide-drawer-head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
    min-width: 0;
  }

  .guide-drawer-head__base {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .guide-drawer-head__toggle,
  .guide-drawer-head__info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-input);
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .guide-drawer-head__toggle:hover,
  .guide-drawer-head__info:hover {
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    border-color: color-mix(in srgb, var(--color-primary) 24%, transparent);
  }

  .guide-drawer-head__toggle:focus-visible,
  .guide-drawer-head__info:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .guide-drawer-head__title {
    font-size: 14.5px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
  }

  .guide-drawer-head__divider {
    width: 1px;
    height: 16px;
    background: var(--color-border);
    flex-shrink: 0;
  }

  .guide-drawer-head__sheet {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }

  .guide {
    display: grid;
    grid-template-columns: 224px minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  .guide--nav-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }

  .guide__nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    padding: 10px 10px 14px 12px;
    overflow-y: auto;
    border-right: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 55%, transparent);
  }

  .guide__nav-title {
    margin: 2px 0 0;
    padding: 0 4px;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .guide__sheets {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .guide__sheet {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    width: 100%;
    padding: 6px 8px;
    border: 1px solid transparent;
    border-radius: var(--radius-input);
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .guide__sheet:hover {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .guide__sheet:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .guide__sheet--active {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    border-color: color-mix(in srgb, var(--color-primary) 26%, transparent);
    color: var(--color-primary-text);
  }

  .guide__sheet--empty {
    color: var(--color-text-placeholder);
  }

  .guide__sheet-name {
    min-width: 0;
    overflow: hidden;
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .guide__sheet-count {
    flex-shrink: 0;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 85%, transparent);
    border: 1px solid var(--color-border-light);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    line-height: 1.4;
  }

  .guide__sheet--active .guide__sheet-count {
    background: color-mix(in srgb, var(--color-primary) 16%, transparent);
    border-color: color-mix(in srgb, var(--color-primary) 30%, transparent);
    color: var(--color-primary-text);
  }

  .guide__main {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    min-height: 0;
    padding: 12px 16px 14px;
    overflow: hidden;
  }

  .guide__title {
    margin: 0;
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-primary-text);
    line-height: 1.3;
  }

  .guide__counts {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .guide__applies-tag {
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: var(--font-size-xs);
  }

  /* 筛选行：搜索伸缩，场景下拉定宽，层级按内容宽度；放不下时整体换行 */
  .guide__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .guide__sheet-select {
    display: none;
    flex: 0 1 210px;
    min-width: 170px;
  }

  .guide__sheet-select--visible {
    display: inline-flex;
  }

  .guide__search {
    flex: 1 1 200px;
    min-width: 0;
  }

  .guide__scenario {
    flex: 0 1 190px;
    min-width: 150px;
  }

  .guide__table {
    flex: 1 1 0;
    min-height: 0;
    width: 100%;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    overflow: hidden;
  }

  .guide__table :deep(th.el-table__cell) {
    padding: 6px 8px;
    font-size: 11.5px;
    font-weight: 600;
  }

  .guide__table :deep(td.el-table__cell) {
    padding: 6px 8px;
    font-size: 12px;
    line-height: 1.45;
  }

  .guide__table :deep(.cell) {
    padding: 0 4px;
    line-height: 1.45;
  }

  .guide-column {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .guide-mono {
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 11.5px;
  }

  .guide-format {
    font-size: 11.5px;
    color: var(--color-text-secondary);
  }

  .guide-mini-tag {
    height: 18px;
    padding: 0 5px;
    font-size: 10.5px;
    line-height: 16px;
  }

  .guide-enum-tag {
    height: 18px;
    padding: 0 5px;
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 10.5px;
    line-height: 16px;
    background: color-mix(in srgb, var(--color-bg-subtle) 85%, transparent);
    border-color: var(--color-border-light);
  }

  .guide-description {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .guide-description__text {
    white-space: normal;
    word-break: break-word;
  }

  .guide-description__values {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .guide-description__more {
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 18px;
  }

  .guide-cell-text {
    font-size: 11.5px;
    color: var(--color-text-secondary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .guide-detail {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(200px, 1fr);
    gap: 14px;
    margin: 4px 10px 6px 42px;
    padding: 9px 12px;
    border-radius: var(--radius-input);
    border: 1px solid var(--color-border-light);
    border-left: 2px solid color-mix(in srgb, var(--color-primary) 65%, transparent);
    background: color-mix(in srgb, var(--color-bg-subtle) 75%, transparent);
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .guide-detail__block {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .guide-detail__side {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 14px;
    border-left: 1px solid var(--color-border-light);
    min-width: 0;
  }

  .guide-detail__label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
    letter-spacing: 0.02em;
    line-height: 1.3;
  }

  .guide-detail__value {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-primary);
    line-height: 1.45;
    word-break: break-word;
  }

  .guide-detail__allowed {
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 11.5px;
    color: var(--color-text-primary);
  }

  .guide-detail__code-wrap {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 5px 6px 5px 10px;
    min-width: 0;
    border-radius: var(--radius-input);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .guide-detail__code-wrap pre {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    padding: 0;
    max-height: 220px;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 11.5px;
    line-height: 22px;
    background: transparent;
    color: var(--color-text-primary);
  }

  .guide-detail__copy {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-badge);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .guide-detail__copy:hover {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 35%, transparent);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  .guide-detail__copy.is-copied {
    color: var(--color-success-text);
  }

  .guide-detail__copy:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  @media (max-width: 900px) {
    .guide {
      grid-template-columns: minmax(0, 1fr);
    }

    .guide__nav {
      display: none;
    }

    .guide__sheet-select {
      display: block;
    }

    .guide-detail {
      grid-template-columns: 1fr;
      margin-left: 12px;
    }

    .guide-detail__side {
      padding-left: 0;
      padding-top: 8px;
      border-left: 0;
      border-top: 1px solid var(--color-border-light);
    }
  }

  @media (max-width: 720px) {
    .guide__search,
    .guide__scenario {
      flex-basis: 100%;
    }
  }
</style>
