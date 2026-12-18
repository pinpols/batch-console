<template>
  <div class="error-row-editor">
    <el-alert
      v-for="(msg, mi) in row.messages"
      :key="mi"
      type="error"
      :closable="false"
      show-icon
      class="error-row-editor__msg"
      :title="msg"
    />
    <el-form label-position="top" class="error-row-editor__form">
      <el-form-item
        v-for="col in visibleColumns"
        :key="col"
        class="error-row-editor__field"
        :class="{ 'error-row-editor__field--flagged': flaggedSet.has(col) }"
      >
        <template #label>
          <span class="error-row-editor__label">
            <span>{{ col }}</span>
            <el-tag v-if="flaggedSet.has(col)" size="small" type="danger" effect="plain">
              {{ t('tenantPackageImportWizard.flaggedBadge') }}
            </el-tag>
          </span>
        </template>
        <el-select
          v-if="allowedValuesFor(col).length > 0"
          v-model="draft[col]"
          filterable
          :disabled="isColumnDisabled(col)"
          :clearable="!isColumnDisabled(col)"
          class="wizard-stretch"
          :placeholder="t('tenantPackageImportWizard.selectPlaceholder')"
        >
          <el-option v-for="val in allowedValuesFor(col)" :key="val" :label="val" :value="val" />
        </el-select>
        <el-input
          v-else
          v-model="draft[col]"
          :disabled="isColumnDisabled(col)"
          :clearable="!isColumnDisabled(col)"
          :placeholder="t('tenantPackageImportWizard.cellPlaceholder')"
        />
      </el-form-item>
    </el-form>
    <div v-if="hiddenOtherCount > 0" class="error-row-editor__more">
      <el-button text type="primary" size="small" @click="showAllFields = !showAllFields">
        {{
          showAllFields
            ? t('tenantPackageImportWizard.otherFieldsCollapse')
            : t('tenantPackageImportWizard.otherFieldsToggle', { count: hiddenOtherCount })
        }}
      </el-button>
    </div>
    <div class="form-action-bar">
      <el-button :disabled="disabled" @click="$emit('reset')">
        {{ t('tenantPackageImportWizard.btnResetRow') }}
      </el-button>
      <el-button type="primary" :loading="saving" :disabled="disabled" @click="$emit('save')">
        {{ t('tenantPackageImportWizard.btnSaveRow') }}
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { TenantPackageColumnGuide } from '@/api/tenantPackageExcel'
  import type { PreviewErrorRow } from '@/composables/useImportWizard'
  import { partitionErrorRowColumns } from './tenantPackageErrorEditor'

  const props = defineProps<{
    row: PreviewErrorRow
    draft: Record<string, string>
    sheetGuides?: Map<string, TenantPackageColumnGuide>
    saving: boolean
    disabled: boolean
  }>()

  defineEmits<{
    reset: []
    save: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const showAllFields = ref(false)

  const partitioned = computed(() => partitionErrorRowColumns(props.row))
  const flaggedSet = computed(() => new Set(partitioned.value.flagged))

  const visibleColumns = computed(() => {
    const { flagged, others } = partitioned.value
    if (flagged.length === 0) return others
    return showAllFields.value ? [...flagged, ...others] : flagged
  })

  const hiddenOtherCount = computed(() => {
    const { flagged, others } = partitioned.value
    return flagged.length > 0 ? others.length : 0
  })

  function allowedValuesFor(columnName: string): string[] {
    return props.sheetGuides?.get(columnName)?.allowedValues ?? []
  }

  function isReadOnlyColumn(columnName: string): boolean {
    return Boolean(props.sheetGuides?.get(columnName)?.readOnly)
  }

  function isColumnDisabled(columnName: string): boolean {
    return props.disabled || isReadOnlyColumn(columnName)
  }
</script>

<style scoped>
  .error-row-editor__msg {
    margin-bottom: 10px;
  }

  .error-row-editor__label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .error-row-editor__field--flagged :deep(.el-input__wrapper),
  .error-row-editor__field--flagged :deep(.el-select__wrapper) {
    box-shadow: 0 0 0 1px var(--color-danger) inset;
    background: color-mix(in srgb, var(--color-danger) 4%, var(--color-bg-card));
  }

  .error-row-editor__more {
    margin: 4px 0 8px;
  }

  .wizard-stretch {
    width: 100%;
  }
</style>
