<template>
  <FormDrawer
    v-model:visible="visible"
    :title="
      windowEditingId == null
        ? t('queueConfig.windowCreateTitle')
        : t('queueConfig.windowEditTitle')
    "
    destroy-on-close
    :saving="saving"
    @submit="onSubmit"
  >
    <el-form
      ref="formRef"
      :model="windowForm"
      :rules="rules"
      label-position="top"
      @submit.prevent="onSubmit"
    >
      <GovernanceWindowFormFields :model="windowForm" :editing="windowEditingId != null" />
    </el-form>
  </FormDrawer>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import type { FormInstance } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import GovernanceWindowFormFields, {
    type GovernanceWindowFormModel,
  } from '@/components/governance/GovernanceWindowFormFields.vue'
  import { buildGovernanceBatchWindowRules } from '@/composables/governanceResourceFormContract'

  /** 批次窗口编辑抽屉：复用 GovernanceWindowFormFields，按“基本信息 / 开放时间 / 窗口外行为”分节 */
  const props = defineProps<{
    windowForm: GovernanceWindowFormModel
    windowEditingId: number | null
    saving: boolean
  }>()
  const visible = defineModel<boolean>({ required: true })
  const emit = defineEmits<{ save: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const formRef = ref<FormInstance>()
  const rules = computed(() =>
    buildGovernanceBatchWindowRules(t, { editing: props.windowEditingId != null }),
  )

  async function onSubmit() {
    const validate = formRef.value?.validate
    if (typeof validate === 'function') {
      const valid = await validate().catch(() => false)
      if (!valid) return
    }
    emit('save')
  }
</script>
