<template>
  <FormDrawer
    v-model:visible="editorVisible"
    :title="
      editingId == null
        ? t('fileTemplateList.channelCreateTitle')
        : t('fileTemplateList.channelEditTitle')
    "
    size="lg"
    destroy-on-close
    :saving="saving"
    @submit="emit('save')"
  >
    <el-form :model="form" label-position="top" @submit.prevent>
      <FormSection :title="t('fileTemplateList.sectionBasic')" :columns="3">
        <el-form-item
          class="form-block__full"
          :label="t('fileTemplateList.fieldChannelCode')"
          required
        >
          <el-input v-if="editingId != null" v-model="form.channelCode" disabled maxlength="128" />
          <CodeNameBuilder v-else v-model="form.channelCode" default-domain="DISPATCH" />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldChannelName')">
          <el-input v-model="form.channelName" maxlength="256" />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldChannelType')" required>
          <MetaSelect v-model="form.channelType" enum-key="channelType" class="query-w-full" />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldEnabled')">
          <el-switch v-model="form.enabled" />
        </el-form-item>
      </FormSection>
      <FormSection
        :title="t('fileTemplateList.sectionChannelTarget')"
        :description="t('fileTemplateList.sectionChannelTargetDesc')"
        :columns="3"
      >
        <el-form-item class="form-block__full" :label="t('fileTemplateList.fieldTargetEndpoint')">
          <el-input v-model="form.targetEndpoint" maxlength="512" />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldAuthType')">
          <MetaSelect v-model="form.authType" enum-key="authType" class="query-w-full" clearable />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldReceiptPolicy')">
          <MetaSelect
            v-model="form.receiptPolicy"
            enum-key="receiptPolicy"
            class="query-w-full"
            clearable
          />
        </el-form-item>
        <el-form-item :label="t('fileTemplateList.fieldTimeoutSeconds')">
          <el-input-number
            v-model="form.timeoutSeconds"
            :min="0"
            :max="2147483647"
            controls-position="right"
            class="query-w-full"
          />
        </el-form-item>
      </FormSection>
      <FormSection :title="t('fileTemplateList.sectionChannelAdvanced')">
        <el-form-item :label="t('fileTemplateList.fieldConfigJson')">
          <JsonTextareaInput v-model="form.configJson" :rows="5" expect="object" />
          <div class="field-hint">{{ t('fileTemplateList.configJsonSecretHint') }}</div>
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDrawer>

  <DetailDrawer
    v-model:visible="detailVisible"
    :title="t('workerManagement.channelDetailTitle')"
    size="640px"
  >
    <el-descriptions v-if="detailRow" :column="isMobile ? 1 : 2" border size="small">
      <el-descriptions-item :label="t('workerManagement.channelCodeLabel')">
        {{ detailRow.channelCode }}
      </el-descriptions-item>
      <el-descriptions-item :label="t('workerManagement.channelTypeLabel')">
        {{ detailRow.channelType }}
      </el-descriptions-item>
      <el-descriptions-item :label="t('workerManagement.channelColEnabled')">
        {{ detailRow.enabled ? t('workerManagement.yes') : t('workerManagement.no') }}
      </el-descriptions-item>
      <el-descriptions-item :label="t('workerManagement.channelColTimeout')">
        {{ detailRow.timeoutSeconds ?? '—' }}
      </el-descriptions-item>
      <el-descriptions-item
        :label="t('workerManagement.channelColUpdated')"
        :span="isMobile ? 1 : 2"
      >
        <DatetimeText :value="detailRow.updatedAt" />
      </el-descriptions-item>
    </el-descriptions>
    <RawJsonDisclosure
      v-if="detailRow"
      :data="detailRow"
      :title="t('workerManagement.channelDetailRawResponse')"
      compact
    />
  </DetailDrawer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { useI18n } from 'vue-i18n'
  import { useResponsive } from '@/composables/useResponsive'
  import CodeNameBuilder from '@/components/common/CodeNameBuilder.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import RawJsonDisclosure from '@/components/common/RawJsonDisclosure.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import type { ConsoleFileChannelResponse } from '@/types/console-api'

  interface FileChannelForm {
    channelCode: string
    channelName: string
    channelType: string
    targetEndpoint: string
    authType: string
    configJson: string
    receiptPolicy: string
    timeoutSeconds: number
    enabled: boolean
  }

  defineProps<{
    editingId: number | null
    saving: boolean
    detailRow: ConsoleFileChannelResponse | null
    form: FileChannelForm
  }>()
  const editorVisible = defineModel<boolean>('editorVisible', { required: true })
  const detailVisible = defineModel<boolean>('detailVisible', { required: true })
  const emit = defineEmits<{ save: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
</script>
