<template>
  <div class="scenario-template-control">
    <div class="scenario-template-control__heading">
      <div>
        <h3>{{ t('tenantPackageImportWizard.templateScopeTitle') }}</h3>
        <p>{{ t('tenantPackageImportWizard.templateScopeHint') }}</p>
      </div>
      <el-checkbox
        class="scenario-template-control__all"
        :class="{ 'is-all-checked': model.includes('ALL') }"
        :model-value="model.includes('ALL')"
        @change="(checked: unknown) => toggleAll(checked === true)"
      >
        {{ t('tenantPackageImportWizard.scenarioAll') }}
      </el-checkbox>
    </div>
    <div class="scenario-template-control__groups">
      <section
        v-for="group in groupedOptions"
        :key="group.key"
        class="scenario-template-control__group"
        :class="{
          'scenario-template-control__group--other': group.key === 'other',
          'is-active': isGroupActive(group.options),
        }"
      >
        <div class="scenario-template-control__group-head">
          <el-checkbox
            v-if="group.titleKey"
            class="scenario-template-control__group-check"
            :model-value="isGroupChecked(group.options)"
            :indeterminate="isGroupIndeterminate(group.options)"
            :disabled="model.includes('ALL')"
            @change="(checked: unknown) => toggleGroup(group.options, checked === true)"
          >
            {{ t(group.titleKey) }}
          </el-checkbox>
          <span v-else class="scenario-template-control__group-title">
            {{ t('tenantPackageImportWizard.scenarioOther') }}
          </span>
          <span class="scenario-template-control__group-count">
            {{ selectedCount(group.options) }}/{{ group.options.length }}
          </span>
        </div>
        <div class="scenario-template-control__options">
          <el-checkbox
            v-for="option in group.options"
            :key="option.value"
            class="scenario-template-control__chip"
            :model-value="isSelected(option.value)"
            :disabled="model.includes('ALL')"
            @change="(checked: unknown) => toggleScenario(option.value, checked === true)"
          >
            {{ t(option.formatKey ?? option.labelKey) }}
          </el-checkbox>
        </div>
      </section>
    </div>
    <div class="scenario-template-control__download">
      <div class="scenario-template-control__download-actions">
        <el-button
          class="scenario-template-control__button"
          size="small"
          type="primary"
          plain
          :icon="Download"
          :loading="loading"
          :disabled="model.length === 0"
          @click="$emit('download', 'blank')"
        >
          {{ t('tenantPackageImportWizard.btnDownloadTemplate') }}
        </el-button>
        <el-button
          class="scenario-template-control__button"
          size="small"
          plain
          :icon="Download"
          :disabled="loading || model.length === 0"
          @click="$emit('download', 'sample')"
        >
          {{ t('tenantPackageImportWizard.btnDownloadSample') }}
        </el-button>
      </div>
      <div class="scenario-template-control__reason-slot">
        <span v-if="model.length === 0" class="scenario-template-control__reason">
          {{ t('tenantPackageImportWizard.downloadNeedsScope') }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Download } from '@lucide/vue'
  import type { TenantPackageSampleScenario } from '@/api/tenantPackageExcel'

  type ScenarioOption = {
    value: TenantPackageSampleScenario
    labelKey: string
    formatKey?: string
  }
  type ScenarioGroup = {
    key: string
    titleKey?: string
    options: ScenarioOption[]
  }

  const model = defineModel<TenantPackageSampleScenario[]>({ required: true })
  defineProps<{ loading: boolean }>()
  defineEmits<{ download: [kind: 'blank' | 'sample'] }>()
  const { t } = useI18n({ useScope: 'global' })

  const groupedOptions = computed<ScenarioGroup[]>(() => [
    {
      key: 'import',
      titleKey: 'tenantPackageImportWizard.scenarioImport',
      options: [
        {
          value: 'IMPORT_DELIMITED',
          labelKey: 'tenantPackageImportWizard.scenarioImportDelimited',
          formatKey: 'tenantPackageImportWizard.formatDelimited',
        },
        {
          value: 'IMPORT_FIXED_WIDTH',
          labelKey: 'tenantPackageImportWizard.scenarioImportFixedWidth',
          formatKey: 'tenantPackageImportWizard.formatFixedWidth',
        },
        {
          value: 'IMPORT_EXCEL',
          labelKey: 'tenantPackageImportWizard.scenarioImportExcel',
          formatKey: 'tenantPackageImportWizard.formatExcel',
        },
        {
          value: 'IMPORT_XML',
          labelKey: 'tenantPackageImportWizard.scenarioImportXml',
          formatKey: 'tenantPackageImportWizard.formatXml',
        },
        {
          value: 'IMPORT_JSON',
          labelKey: 'tenantPackageImportWizard.scenarioImportJson',
          formatKey: 'tenantPackageImportWizard.formatJson',
        },
      ],
    },
    {
      key: 'export',
      titleKey: 'tenantPackageImportWizard.scenarioExport',
      options: [
        {
          value: 'EXPORT_DELIMITED',
          labelKey: 'tenantPackageImportWizard.scenarioExportDelimited',
          formatKey: 'tenantPackageImportWizard.formatDelimited',
        },
        {
          value: 'EXPORT_FIXED_WIDTH',
          labelKey: 'tenantPackageImportWizard.scenarioExportFixedWidth',
          formatKey: 'tenantPackageImportWizard.formatFixedWidth',
        },
        {
          value: 'EXPORT_EXCEL',
          labelKey: 'tenantPackageImportWizard.scenarioExportExcel',
          formatKey: 'tenantPackageImportWizard.formatExcel',
        },
        {
          value: 'EXPORT_JSON',
          labelKey: 'tenantPackageImportWizard.scenarioExportJson',
          formatKey: 'tenantPackageImportWizard.formatJson',
        },
      ],
    },
    {
      key: 'other',
      options: [
        { value: 'PROCESS', labelKey: 'tenantPackageImportWizard.scenarioProcess' },
        { value: 'DISPATCH', labelKey: 'tenantPackageImportWizard.scenarioDispatch' },
        { value: 'ATOMIC', labelKey: 'tenantPackageImportWizard.scenarioAtomic' },
        { value: 'WORKFLOW', labelKey: 'tenantPackageImportWizard.scenarioWorkflow' },
        { value: 'SCHEDULE', labelKey: 'tenantPackageImportWizard.scenarioSchedule' },
      ],
    },
  ])

  function toggleAll(checked: boolean) {
    model.value = checked ? ['ALL'] : []
  }

  function toggleScenario(scenario: TenantPackageSampleScenario, checked: boolean) {
    const selected = model.value.filter((item) => item !== 'ALL')
    model.value = checked
      ? [...new Set([...selected, scenario])]
      : selected.filter((item) => item !== scenario)
  }

  function isSelected(scenario: TenantPackageSampleScenario) {
    return model.value.includes('ALL') || model.value.includes(scenario)
  }

  function selectedCount(options: ScenarioOption[]) {
    if (model.value.includes('ALL')) return options.length
    return options.filter((option) => model.value.includes(option.value)).length
  }

  function isGroupActive(options: ScenarioOption[]) {
    return selectedCount(options) > 0
  }

  function isGroupChecked(options: ScenarioOption[]) {
    return (
      model.value.includes('ALL') || options.every((option) => model.value.includes(option.value))
    )
  }

  function isGroupIndeterminate(options: ScenarioOption[]) {
    return (
      !model.value.includes('ALL') &&
      options.some((option) => model.value.includes(option.value)) &&
      !isGroupChecked(options)
    )
  }

  function toggleGroup(options: ScenarioOption[], checked: boolean) {
    const selected = model.value.filter((item) => item !== 'ALL')
    const values = options.map((option) => option.value)
    model.value = checked
      ? [...new Set([...selected, ...values])]
      : selected.filter((item) => !values.includes(item))
  }
</script>

<style scoped>
  .scenario-template-control {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    width: 100%;
    min-width: 0;
    padding: 0;
  }

  .scenario-template-control__heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .scenario-template-control__heading h3 {
    margin: 0;
    color: var(--color-text-primary);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
  }

  .scenario-template-control__heading p {
    margin: 2px 0 0;
    color: var(--color-text-tertiary);
    font-size: 12px;
    line-height: 1.45;
  }

  .scenario-template-control__all {
    flex-shrink: 0;
    padding: 4px 12px;
    border: 1px solid var(--color-border);
    border-radius: 999px;
    background: var(--color-bg-subtle);
    transition:
      border-color 0.16s ease,
      background-color 0.16s ease;
  }

  .scenario-template-control__all.is-all-checked {
    border-color: color-mix(in srgb, var(--color-primary) 45%, transparent);
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card));
  }

  .scenario-template-control__groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
    gap: 10px;
  }

  .scenario-template-control__group {
    min-width: 0;
    padding: 10px 12px 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm, 8px);
    background: var(--color-bg-subtle);
    transition: border-color 0.16s ease;
  }

  .scenario-template-control__group.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-border-light));
  }

  .scenario-template-control__group--other {
    grid-column: 1 / -1;
  }

  .scenario-template-control__group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 8px;
    margin-bottom: 10px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .scenario-template-control__group-check :deep(.el-checkbox__label) {
    color: var(--color-text-primary);
    font-size: 13px;
    font-weight: 600;
  }

  .scenario-template-control__group-title {
    color: var(--color-text-primary);
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
  }

  .scenario-template-control__group-count {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-tertiary);
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
  }

  .scenario-template-control__options {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .scenario-template-control :deep(.el-checkbox) {
    min-width: 0;
    height: auto;
    margin-right: 0;
    white-space: normal;
  }

  /* 子项以轻胶囊承载，选中态淡主色高亮，层级清晰且与父级分组头拉开对比 */
  .scenario-template-control__options :deep(.el-checkbox.scenario-template-control__chip) {
    padding: 5px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: 6px;
    background: var(--color-bg-card);
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }

  .scenario-template-control__options
    :deep(.el-checkbox.scenario-template-control__chip:not(.is-disabled):hover) {
    border-color: color-mix(in srgb, var(--color-primary) 50%, var(--color-border));
  }

  .scenario-template-control__options
    :deep(.el-checkbox.scenario-template-control__chip.is-checked) {
    border-color: color-mix(in srgb, var(--color-primary) 45%, transparent);
    background: color-mix(in srgb, var(--color-primary) 9%, var(--color-bg-card));
  }

  /* 选中态仅变色不改字重，避免文字略微加宽触发 flex-wrap 换行抖动 */
  .scenario-template-control__options :deep(.el-checkbox.is-checked .el-checkbox__label) {
    color: var(--color-primary-text);
  }

  .scenario-template-control__download {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding-top: 2px;
  }

  .scenario-template-control__download-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  /* 固定提示位高度，勾选/取消勾选时下方区域与底部分页不上下跳动 */
  .scenario-template-control__reason-slot {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 18px;
    line-height: 18px;
  }

  .scenario-template-control__reason {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    line-height: 18px;
  }

  .scenario-template-control__options :deep(.el-checkbox.is-disabled) {
    cursor: not-allowed;
    opacity: 0.72;
  }

  .scenario-template-control :deep(.el-checkbox__label) {
    padding-left: 6px;
    font-size: 12.5px;
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.35;
  }

  .scenario-template-control :deep(.el-checkbox__inner) {
    width: 15px;
    height: 15px;
    background: var(--color-bg-card);
    border-color: color-mix(in srgb, var(--color-text-secondary) 60%, transparent);
    border-radius: 4px;
  }

  .scenario-template-control
    :deep(.el-checkbox__input.is-checked:not(.is-disabled) .el-checkbox__inner),
  .scenario-template-control
    :deep(.el-checkbox__input.is-indeterminate:not(.is-disabled) .el-checkbox__inner) {
    background: var(--color-primary);
    border-color: var(--color-primary);
  }

  .scenario-template-control :deep(.el-checkbox__input.is-checked .el-checkbox__inner::after) {
    top: 2px;
    left: 4.5px;
  }
</style>
