<template>
  <FormDialog
    :visible="modelValue"
    @update:visible="emit('update:modelValue', $event)"
    :title="t('workflowDefinitionList.triggerTitle')"
    size="sm"
    :saving="busy"
    :submit-disabled="!bizDate"
    :submit-text="t('workflowDefinitionList.actionTrigger')"
    @submit="emit('submit')"
  >
    <el-form label-position="top">
      <el-form-item :label="t('workflowDefinitionList.triggerBizDate')" required>
        <el-date-picker
          :model-value="bizDate"
          @update:model-value="emit('update:bizDate', $event)"
          type="date"
          value-format="YYYY-MM-DD"
          :placeholder="t('workflowDefinitionList.triggerBizDatePlaceholder')"
          class="w-full"
        />
      </el-form-item>
      <el-alert :title="t('workflowDefinitionList.triggerHint')" type="info" :closable="false" />
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import FormDialog from '@/components/common/FormDialog.vue'

  defineProps<{ modelValue: boolean; bizDate: string; busy: boolean }>()
  const emit = defineEmits<{
    'update:modelValue': [value: boolean]
    'update:bizDate': [value: string]
    submit: []
  }>()
  const { t } = useI18n({ useScope: 'global' })
</script>
