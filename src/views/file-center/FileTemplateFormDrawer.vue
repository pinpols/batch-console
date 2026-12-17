<template>
  <FormDrawer
    :visible="visible"
    :title="
      editingId == null
        ? t('fileTemplateList.templateCreateTitle')
        : t('fileTemplateList.templateEditTitle')
    "
    size="lg"
    destroy-on-close
    :saving="saving"
    @update:visible="emit('update:visible', $event)"
    @submit="emit('submit')"
  >
    <DraftRecoveryBanner
      :saved-at="templateDraft.pendingSavedAt.value"
      @restore="onRestoreDraft"
      @discard="templateDraft.discardDraft()"
    />
    <el-form :model="form" label-position="top">
      <!-- 基本信息 -->
      <FormSection :title="t('fileTemplateList.sectionBasic')" :columns="3">
        <el-form-item
          class="form-block__full"
          :label="t('fileTemplateList.fieldTemplateCode')"
          required
        >
          <el-input v-if="editingId != null" v-model="form.templateCode" disabled maxlength="128" />
          <!-- 新建态:CodeNameBuilder 默认 DOMAIN=IMPORT(文件模板多用于导入) -->
          <CodeNameBuilder v-else v-model="form.templateCode" default-domain="IMPORT" />
        </el-form-item>
        <el-form-item class="form-block__span-2" :label="t('fileTemplateList.fieldTemplateName')"
          ><el-input v-model="form.templateName" maxlength="256"
        /></el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldTemplateType')" required
          ><MetaSelect v-model="form.templateType" enum-key="fileTemplateType" class="query-w-full"
        /></el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldBizType')"
          ><MetaSelect v-model="form.bizType" :options="bizTypeOptions" clearable filterable
        /></el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldVersion')"
          ><el-input-number
            v-model="form.version"
            :min="1"
            :max="2147483647"
            controls-position="right"
        /></el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldEnabled')"
          ><el-switch v-model="form.enabled"
        /></el-form-item>
        <el-form-item class="form-block__full" :label="t('fileTemplateList.fieldDescription')"
          ><el-input v-model="form.description" type="textarea" maxlength="512" show-word-limit
        /></el-form-item>
      </FormSection>

      <!-- 文件格式:按所选格式渐进披露;编码等高级项默认折叠 -->
      <FileTemplateFormatFields
        v-model:file-format-type="form.fileFormatType"
        v-model:delimiter="form.delimiter"
        v-model:line-separator="form.lineSeparator"
        v-model:charset="form.charset"
        v-model:target-charset="form.targetCharset"
        v-model:with-bom="form.withBom"
        :show-advanced="showFormatAdvanced"
        @update:show-advanced="emit('update:showFormatAdvanced', $event)"
      />

      <!-- 字段映射 -->
      <FormSection :title="t('fileTemplateList.sectionMapping')">
        <MappingDraftAssistant
          v-if="
            editingId == null && isDelimited && ['IMPORT', 'EXPORT'].includes(form.templateType)
          "
          :tenant-id="tenantId"
          :direction="form.templateType === 'EXPORT' ? 'EXPORT' : 'IMPORT'"
          :can-apply="
            !form.fieldMappingsJson.trim() &&
            !form.queryParamSchemaJson.trim() &&
            (form.templateType !== 'EXPORT' || !form.defaultQuerySql.trim())
          "
          @apply="emit('apply-mapping-draft', $event)"
        />
        <el-form-item :label="t('fileTemplateList.fieldFieldMappingsJson')">
          <JsonTextareaInput
            v-model="form.fieldMappingsJson"
            :rows="4"
            :initialize-default="false"
          />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldQueryParamSchemaJson')">
          <JsonTextareaInput
            v-model="form.queryParamSchemaJson"
            :rows="3"
            :initialize-default="false"
          />
        </el-form-item>
        <el-form-item
          v-if="form.templateType === 'EXPORT'"
          :label="t('fileTemplateList.fieldDefaultQuerySql')"
        >
          <el-input v-model="form.defaultQuerySql" type="textarea" :rows="4" />
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDrawer>
</template>

<script setup lang="ts">
  import { computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import DraftRecoveryBanner from '@/components/common/DraftRecoveryBanner.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import CodeNameBuilder from '@/components/common/CodeNameBuilder.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import FileTemplateFormatFields from './FileTemplateFormatFields.vue'
  import MappingDraftAssistant from './MappingDraftAssistant.vue'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useFormLocalDraft } from '@/composables/useLocalPreference'
  import type { FileTemplateMappingDraftResponse } from '@/api/system'
  import type { createFileTemplateForm } from './fileTemplateForm'

  const props = defineProps<{
    visible: boolean
    editingId: number | null
    saving: boolean
    form: ReturnType<typeof createFileTemplateForm>
    bizTypeOptions: Array<{ value: string; label: string }>
    showFormatAdvanced: boolean
    isDelimited: boolean
    tenantId: string
  }>()

  const emit = defineEmits<{
    (e: 'update:visible', value: boolean): void
    (e: 'update:showFormatAdvanced', value: boolean): void
    (e: 'submit'): void
    (e: 'apply-mapping-draft', draft: FileTemplateMappingDraftResponse): void
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const draftKey = computed(
    () =>
      `${STORAGE_KEYS.fileTemplateDraftPrefix}${props.tenantId || 'default'}:${props.editingId ?? 'new'}`,
  )
  const templateDraft = useFormLocalDraft({
    storageKey: draftKey,
    capture: () => ({ ...props.form }),
    apply: (data) => {
      Object.assign(props.form, data)
    },
    isEmpty: (data) =>
      !data.templateCode.trim() &&
      !data.templateName.trim() &&
      !data.fieldMappingsJson.trim() &&
      !data.description.trim(),
    autoSaveSource: () => ({ ...props.form }),
    canAutoSave: () => props.visible && !props.saving,
  })

  watch(
    () => props.visible,
    (open) => {
      if (open) templateDraft.checkDraft()
    },
  )

  function onRestoreDraft() {
    if (templateDraft.restoreDraft()) {
      ElMessage.success(t('dirtyForm.draftRestored'))
    }
  }

  defineExpose({
    clearDraft: templateDraft.clearDraft,
  })
</script>
