<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('jobInstanceList.bulkResultTitle')"
    width="var(--dialog-w-lg)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <el-alert
      :title="
        t('jobInstanceList.bulkResultSummary', {
          ok: okCount,
          fail: failureCount,
        })
      "
      :type="failureCount > 0 ? 'warning' : 'success'"
      :closable="false"
      show-icon
    />
    <el-table :data="rows" size="small" class="bulk-result-table">
      <el-table-column
        prop="instanceNo"
        :label="t('jobInstanceList.colInstanceNo')"
        min-width="130"
      />
      <el-table-column prop="jobCode" :label="t('jobInstanceList.colJobCode')" min-width="130">
        <template #default="{ row }">
          <CopyableText v-if="row.jobCode" :text="String(row.jobCode)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="bizDate" :label="t('jobInstanceList.colBizDate')" width="120" />
      <el-table-column :label="t('jobInstanceList.bulkResultStatus')" width="96">
        <template #default="{ row }">
          <el-tag size="small" :type="row.succeeded ? 'success' : 'danger'">
            {{
              row.succeeded
                ? t('jobInstanceList.bulkResultSucceeded')
                : t('jobInstanceList.bulkResultFailed')
            }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column
        prop="message"
        :label="t('jobInstanceList.bulkResultReason')"
        min-width="180"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.message" :text="String(row.message)" :copyable="false" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
    </el-table>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">{{ t('common.close') }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'

  export interface JobInstanceBulkResultRow {
    instanceNo: string
    jobCode: string
    bizDate: string
    succeeded: boolean
    message: string
  }

  defineProps<{
    modelValue: boolean
    okCount: number
    failureCount: number
    rows: JobInstanceBulkResultRow[]
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', value: boolean): void
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .bulk-result-table {
    margin-top: 12px;
  }
</style>
