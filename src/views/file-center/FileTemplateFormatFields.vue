<template>
  <FormSection :title="t('fileTemplateList.sectionFormat')" :columns="3">
    <el-form-item
      :class="{ 'form-block__span-2': fileFormatType !== 'DELIMITED' }"
      :label="t('fileTemplateList.fieldFileFormatType')"
    >
      <MetaSelect
        v-model="fileFormatType"
        enum-key="fileTemplateFormat"
        class="query-w-full"
        clearable
      />
    </el-form-item>
    <template v-if="fileFormatType === 'DELIMITED'">
      <el-form-item :label="t('fileTemplateList.fieldDelimiter')">
        <el-input v-model="delimiter" maxlength="8" />
      </el-form-item>
      <el-form-item :label="t('fileTemplateList.fieldLineSeparator')">
        <el-input v-model="lineSeparator" maxlength="16" />
      </el-form-item>
    </template>
    <div class="form-block__full format-advanced-toggle">
      <el-button
        type="primary"
        link
        :aria-expanded="showAdvanced"
        @click="showAdvanced = !showAdvanced"
      >
        {{ showAdvanced ? t('fileTemplateList.hideAdvanced') : t('fileTemplateList.showAdvanced') }}
      </el-button>
    </div>
    <template v-if="showAdvanced">
      <el-form-item :label="t('fileTemplateList.fieldCharset')">
        <el-input v-model="charset" maxlength="32" />
      </el-form-item>
      <el-form-item :label="t('fileTemplateList.fieldTargetCharset')">
        <el-input v-model="targetCharset" maxlength="32" />
      </el-form-item>
      <el-form-item :label="t('fileTemplateList.fieldWithBom')">
        <el-switch v-model="withBom" />
      </el-form-item>
    </template>
  </FormSection>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import FormSection from '@/components/common/FormSection.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'

  const { t } = useI18n({ useScope: 'global' })
  const fileFormatType = defineModel<string>('fileFormatType', { required: true })
  const delimiter = defineModel<string>('delimiter', { required: true })
  const lineSeparator = defineModel<string>('lineSeparator', { required: true })
  const charset = defineModel<string>('charset', { required: true })
  const targetCharset = defineModel<string>('targetCharset', { required: true })
  const withBom = defineModel<boolean>('withBom', { required: true })
  const showAdvanced = defineModel<boolean>('showAdvanced', { required: true })
</script>

<style scoped>
  .format-advanced-toggle {
    display: flex;
    align-items: center;
    margin-top: -4px;
  }
</style>
