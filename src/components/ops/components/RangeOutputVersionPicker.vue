<script setup lang="ts">
  import { ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { batchDayReplayApi, type ResultVersion } from '@/api/batchDayReplay'
  import { useTenantStore } from '@/stores/tenant'
  import { userErrorMessage } from '@/utils/userErrorMessage'

  const props = defineProps<{ dates: [string, string] | null; jobs: string[] }>()
  const emit = defineEmits<{ add: [number] }>()
  const { t } = useI18n()
  const tenant = useTenantStore()
  const day = ref('')
  const job = ref('')
  const versions = ref<ResultVersion[]>([])
  const loading = ref(false)
  const error = ref('')
  watch(
    () => props.dates,
    (dates) => {
      day.value = dates?.[0] ?? ''
    },
    { immediate: true },
  )
  watch(
    [day, job, () => tenant.tenantId, () => props.dates],
    async ([date, code, tenantId, dates], _, onCleanup) => {
      let current = true
      onCleanup(() => {
        current = false
      })
      versions.value = []
      error.value = ''
      loading.value = false
      if (!dates || !code || !tenantId || date < dates[0] || date > dates[1]) return
      loading.value = true
      try {
        const rows = await batchDayReplayApi.resultVersions(tenantId, `job:${code}:${date}`)
        if (current) versions.value = rows.filter((row) => row.status === 'PENDING')
      } catch (e) {
        if (current) error.value = userErrorMessage(e)
      } finally {
        if (current) loading.value = false
      }
    },
  )
  function outsideRange(date: Date) {
    const dates = props.dates
    if (!dates) return true
    const start = new Date(`${dates[0]}T00:00:00`)
    const end = new Date(`${dates[1]}T23:59:59`)
    return date < start || date > end
  }
</script>

<template>
  <el-date-picker
    v-model="day"
    type="date"
    value-format="YYYY-MM-DD"
    :clearable="false"
    :editable="false"
    :disabled-date="outsideRange"
    :aria-label="t('batchDayReplay.fieldBizDate')"
  />
  <el-select
    v-model="job"
    filterable
    :placeholder="t('batchDayReplay.jobCodePickerPlaceholder')"
    :aria-label="t('batchDayReplay.fieldJobCodes')"
  >
    <el-option v-for="code in jobs" :key="code" :value="code" />
  </el-select>
  <el-select
    :model-value="null"
    :loading="loading"
    :disabled="!day || !job"
    :aria-label="t('batchDayReplay.fieldVersionIds')"
    :placeholder="t('batchDayReplay.fieldVersionIds')"
    @change="emit('add', $event)"
  >
    <el-option
      v-for="row in versions"
      :key="row.id"
      :value="row.id"
      :label="`v${row.versionNo} · #${row.id}`"
    />
  </el-select>
  <el-alert v-if="error" :title="error" type="error" :closable="false" />
</template>
