<template>
  <FormDrawer
    v-model:visible="visible"
    :title="
      calendarEditingId == null
        ? t('queueConfig.calendarCreateTitle')
        : t('queueConfig.calendarEditTitle')
    "
    destroy-on-close
    :saving="saving"
    @submit="onSubmit"
  >
    <el-form
      ref="formRef"
      :model="calendarForm"
      :rules="rules"
      label-position="top"
      @submit.prevent="onSubmit"
    >
      <GovernanceCalendarFormFields :model="calendarForm" :editing="calendarEditingId != null" />
    </el-form>
  </FormDrawer>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import type { FormInstance } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import GovernanceCalendarFormFields, {
    type GovernanceCalendarFormModel,
  } from '@/components/governance/GovernanceCalendarFormFields.vue'
  import { buildGovernanceCalendarRules } from '@/composables/governanceResourceFormContract'

  const props = defineProps<{
    calendarForm: GovernanceCalendarFormModel
    calendarEditingId: number | null
    saving: boolean
  }>()
  const visible = defineModel<boolean>({ required: true })
  const emit = defineEmits<{ save: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const formRef = ref<FormInstance>()
  const rules = computed(() =>
    buildGovernanceCalendarRules(t, { editing: props.calendarEditingId != null }),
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
