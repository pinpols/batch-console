<template>
  <el-dialog
    v-model="open"
    width="640px"
    append-to-body
    align-center
    :close-on-click-modal="false"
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
  import {
    patchOperationsToolkitState,
    readOperationsToolkitState,
    type OperationsToolkitTabKey,
  } from '@/utils/operationsToolkit'
  import TimezoneConverterPanel from './TimezoneConverterPanel.vue'
  import CronToolPanel from './CronToolPanel.vue'
  import FileInspectorPanel from './FileInspectorPanel.vue'

  export type OperationsToolkitTab = OperationsToolkitTabKey

  const VALID_TABS = new Set<OperationsToolkitTab>(['timezone', 'cron', 'file'])

  const props = defineProps<{
    modelValue: boolean
    initialTab?: OperationsToolkitTab
  }>()
  const emit = defineEmits<{ (event: 'update:modelValue', value: boolean): void }>()
  const { t } = useI18n({ useScope: 'global' })

  const cachedTab = readOperationsToolkitState().activeTab
  const resolvedDefaultTab: OperationsToolkitTab =
    props.initialTab && VALID_TABS.has(props.initialTab)
      ? props.initialTab
      : cachedTab && VALID_TABS.has(cachedTab)
        ? cachedTab
        : 'timezone'

  const activeTab = ref<OperationsToolkitTab>(resolvedDefaultTab)
  const open = computed({
    get: () => props.modelValue,
    set: (value) => emit('update:modelValue', value),
  })

  watch([() => props.modelValue, () => props.initialTab], ([visible, tab]) => {
    if (visible && tab && VALID_TABS.has(tab)) {
      activeTab.value = tab
    }
  })

  watch(activeTab, (tab) => {
    patchOperationsToolkitState({ activeTab: tab })
  })

  function show(tab?: OperationsToolkitTab) {
    if (tab && VALID_TABS.has(tab)) {
      activeTab.value = tab
    }
    emit('update:modelValue', true)
  }
  defineExpose({ show })
</script>

<style scoped>
  .toolkit-tabs {
    display: flex;
    flex-direction: column;
    height: min(476px, 72dvh);
  }

  .toolkit-tabs :deep(.el-tabs__header) {
    flex: none;
    align-self: flex-start;
    width: fit-content;
    max-width: 100%;
    margin-bottom: var(--space-md);
  }

  .toolkit-tabs :deep(.el-tabs__nav-wrap) {
    display: inline-flex;
    width: fit-content;
    max-width: 100%;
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
