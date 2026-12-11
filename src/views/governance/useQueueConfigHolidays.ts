import { computed, reactive, ref, watch, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  governanceApi,
  type GovernanceCalendarHolidayRow,
  type GovernanceCalendarRow,
} from '@/api/governance'
import { useTenantStore } from '@/stores/tenant'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import { confirmDanger } from '@/composables/useDangerConfirm'
import { toPageResult } from '@/api/adapters'
import { EMBEDDED_PAGE_SIZE } from '@/constants/pagination'
import {
  buildHolidayBatchPayload,
  buildHolidaySavePayload,
  createEmptyHolidayForm,
  holidayRowToForm,
} from './queueConfigForms'
import { clampPage } from './queueConfigSupport'

type TranslateFn = (key: string, params?: Record<string, unknown>) => string

export interface UseQueueConfigHolidaysOptions {
  canMutateConfig: Ref<boolean>
  saving: Ref<boolean>
  requireField: (value: string, labelKey: string) => string
  handleValidationError: (err: unknown) => void
  t: TranslateFn
}

/** 治理日历节假日抽屉的查询、分页、增删改与租户切走保护逻辑。 */
export function useQueueConfigHolidays(options: UseQueueConfigHolidaysOptions) {
  const { canMutateConfig, saving, requireField, handleValidationError, t } = options
  const tenant = useTenantStore()

  const holidayLoading = ref(false)
  const holidayLoaded = ref(false)
  const holidayError = ref(false)
  const holidayScope = useTenantRequestScope()
  const holidayActionScope = useTenantRequestScope()
  let holidayActionRevision = 0

  const holidays = ref<GovernanceCalendarHolidayRow[]>([])
  const holidayDrawerVisible = ref(false)
  const holidayDrawerTitle = ref(t('queueConfig.holidayDrawerTitle'))
  const currentCalendarId = ref<number | null>(null)
  const holidayDialogVisible = ref(false)
  const holidayEditingId = ref<number | null>(null)
  const holidayPage = ref(1)
  const holidayPageSize = ref(EMBEDDED_PAGE_SIZE)
  const holidayForm = reactive(createEmptyHolidayForm())

  function onHolidayPageSize(size: number) {
    holidayPageSize.value = size
    holidayPage.value = 1
  }

  const pagedHolidays = computed(() =>
    toPageResult(holidays.value, holidayPage.value, holidayPageSize.value),
  )

  watch([holidays, holidayPageSize], () =>
    clampPage(holidayPage, holidays.value.length, holidayPageSize.value),
  )

  async function openHolidays(row: GovernanceCalendarRow) {
    holidayActionRevision++
    holidayDialogVisible.value = false
    holidayEditingId.value = null
    holidayPage.value = 1
    holidayDrawerVisible.value = true
    currentCalendarId.value = row.id
    holidayDrawerTitle.value = t('queueConfig.holidayDrawerTitleWithCode', {
      code: row.calendarCode,
    })
    await reloadCurrentHolidays()
  }

  function openHolidayCreate() {
    if (!canMutateConfig.value) return
    holidayEditingId.value = null
    Object.assign(holidayForm, createEmptyHolidayForm())
    holidayDialogVisible.value = true
  }

  function openHolidayEdit(row: GovernanceCalendarHolidayRow) {
    if (!canMutateConfig.value) return
    holidayEditingId.value = row.id
    Object.assign(holidayForm, holidayRowToForm(row))
    holidayDialogVisible.value = true
  }

  async function reloadCurrentHolidays() {
    const calendarId = currentCalendarId.value
    const scope = holidayScope.begin()
    holidays.value = []
    holidayLoaded.value = false
    holidayError.value = false
    holidayLoading.value = false
    if (!calendarId || !scope.tenantId) {
      holidayError.value = true
      return
    }
    holidayLoading.value = true
    const isCurrent = () =>
      holidayScope.isCurrent(scope) &&
      holidayDrawerVisible.value &&
      currentCalendarId.value === calendarId
    try {
      const records = await governanceApi.listCalendarHolidays(calendarId, scope.tenantId)
      if (isCurrent()) {
        holidays.value = records
        holidayLoaded.value = true
      }
    } catch {
      if (isCurrent()) holidayError.value = true
    } finally {
      if (isCurrent()) holidayLoading.value = false
    }
  }

  function removeSelectedHolidayDate(date: string) {
    holidayForm.bizDates = holidayForm.bizDates.filter((item) => item !== date)
  }

  async function saveHoliday() {
    const calendarId = currentCalendarId.value
    if (!canMutateConfig.value || !calendarId || !holidayDialogVisible.value || saving.value) return
    const scope = holidayActionScope.begin()
    const revision = ++holidayActionRevision
    const editingId = holidayEditingId.value
    const isCurrent = () =>
      holidayActionScope.isCurrent(scope) &&
      revision === holidayActionRevision &&
      holidayDrawerVisible.value &&
      currentCalendarId.value === calendarId &&
      canMutateConfig.value
    saving.value = true
    try {
      if (editingId == null) {
        const batchPayload = buildHolidayBatchPayload(holidayForm, tenant.tenantId, requireField)
        await governanceApi.importCalendarHolidays(calendarId, batchPayload)
        if (!isCurrent()) return
        ElMessage.success(
          batchPayload.items.length > 1
            ? t('queueConfig.holidayBatchSaveSuccess', { count: batchPayload.items.length })
            : t('fileTemplateList.saveSuccess'),
        )
      } else {
        const payload = buildHolidaySavePayload(holidayForm, tenant.tenantId, requireField)
        await governanceApi.updateCalendarHoliday(calendarId, editingId, payload)
        if (!isCurrent()) return
        ElMessage.success(t('fileTemplateList.saveSuccess'))
      }
      holidayDialogVisible.value = false
      await reloadCurrentHolidays()
    } catch (err) {
      if (isCurrent()) handleValidationError(err)
    } finally {
      saving.value = false
    }
  }

  async function deleteHoliday(row: GovernanceCalendarHolidayRow) {
    const calendarId = currentCalendarId.value
    if (!canMutateConfig.value || !calendarId || !row.id) return
    const scope = holidayActionScope.begin()
    const revision = ++holidayActionRevision
    const isCurrent = () =>
      holidayActionScope.isCurrent(scope) &&
      revision === holidayActionRevision &&
      holidayDrawerVisible.value &&
      currentCalendarId.value === calendarId &&
      canMutateConfig.value
    try {
      await confirmDanger({
        verb: t('common.delete'),
        target: t('queueConfig.holidayTarget', { date: row.holidayDate }),
        consequence: t('queueConfig.holidayConsequence'),
        irreversible: true,
      })
    } catch {
      return
    }
    if (!isCurrent()) return
    await governanceApi.deleteCalendarHoliday(calendarId, row.id, scope.tenantId)
    if (!isCurrent()) return
    ElMessage.success(t('fileTemplateList.saveSuccess'))
    await reloadCurrentHolidays()
  }

  watch(
    () => tenant.tenantId,
    () => {
      holidayActionRevision++
      holidayDrawerVisible.value = false
      holidayDialogVisible.value = false
      currentCalendarId.value = null
      holidays.value = []
      holidayLoaded.value = false
      holidayLoading.value = false
      holidayError.value = false
    },
    { flush: 'sync' },
  )

  watch(holidayDrawerVisible, (visible) => {
    if (!visible) {
      holidayActionRevision++
      holidayLoading.value = false
      holidayLoaded.value = false
      holidays.value = []
    }
  })

  return {
    holidays,
    holidayLoading,
    holidayLoaded,
    holidayError,
    holidayDrawerVisible,
    holidayDrawerTitle,
    currentCalendarId,
    holidayDialogVisible,
    holidayEditingId,
    holidayPage,
    holidayPageSize,
    holidayForm,
    pagedHolidays,
    onHolidayPageSize,
    openHolidays,
    openHolidayCreate,
    openHolidayEdit,
    removeSelectedHolidayDate,
    reloadCurrentHolidays,
    saveHoliday,
    deleteHoliday,
  }
}
