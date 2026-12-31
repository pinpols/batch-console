<template>
  <el-dialog
    v-model="open"
    width="640px"
    append-to-body
    align-center
    class="operations-toolkit-dialog"
    :title="t('operationsToolkit.title')"
  >
    <el-tabs v-model="activeTab" class="pill-tabs toolkit-tabs">
      <el-tab-pane name="timezone" :label="t('operationsToolkit.tabs.timezone')">
        <TimezoneConverterPanel />
      </el-tab-pane>
      <el-tab-pane name="cron" :label="t('operationsToolkit.tabs.cron')">
        <CronToolPanel />
      </el-tab-pane>
      <el-tab-pane name="file" :label="t('operationsToolkit.tabs.file')">
        <FileInspectorPanel />
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import TimezoneConverterPanel from './TimezoneConverterPanel.vue'
  import CronToolPanel from './CronToolPanel.vue'
  import FileInspectorPanel from './FileInspectorPanel.vue'

  export type OperationsToolkitTab = 'timezone' | 'cron' | 'file'

  const props = withDefaults(
    defineProps<{
      modelValue: boolean
      initialTab?: OperationsToolkitTab
    }>(),
    { initialTab: 'timezone' },
  )
  const emit = defineEmits<{ (event: 'update:modelValue', value: boolean): void }>()
  const { t } = useI18n({ useScope: 'global' })
  const activeTab = ref<OperationsToolkitTab>(props.initialTab)
  const open = computed({
    get: () => props.modelValue,
    set: (value) => emit('update:modelValue', value),
  })

  watch(
    () => props.initialTab,
    (tab) => {
      activeTab.value = tab
    },
  )

  function show(tab: OperationsToolkitTab = 'timezone') {
    activeTab.value = tab
    emit('update:modelValue', true)
  }
  defineExpose({ show })
</script>

<style scoped>
  .toolkit-tabs {
    display: flex;
    flex-direction: column;
    height: min(468px, 72dvh);
  }

  .toolkit-tabs :deep(.el-tabs__header) {
    flex: none;
    margin-bottom: var(--space-md);
  }

  .toolkit-tabs :deep(.el-tabs__nav-wrap) {
    display: inline-flex;
    width: auto;
  }

  .toolkit-tabs :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .toolkit-tabs :deep(.el-tab-pane) {
    min-height: 100%;
    display: flex;
    flex-direction: column;
  }
</style>
