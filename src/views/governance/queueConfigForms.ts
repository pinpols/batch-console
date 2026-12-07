/**
 * 队列/批处理窗口/业务日历/节假日治理表单的默认状态、行数据回填与提交载荷构造。
 *
 * 从 `QueueConfig.vue` 抽离纯数据结构与无副作用映射，保持视图层聚焦于交互与状态编排。
 */
import type {
  GovernanceBatchWindowRow,
  GovernanceBatchWindowSavePayload,
  GovernanceCalendarHolidayBatchPayload,
  GovernanceCalendarHolidayRow,
  GovernanceCalendarHolidaySavePayload,
  GovernanceCalendarRow,
  GovernanceCalendarSavePayload,
  GovernanceQueueRow,
  GovernanceQueueSavePayload,
} from '@/api/governance'
import { optionalText } from './queueConfigSupport'

export type TextRequirementValidator = (value: string, labelKey: string) => string

export interface QueueFormState {
  queueCode: string
  queueName: string
  queueType: string
  maxRunningJobs: number | undefined
  maxRunningPartitions: number | undefined
  maxQps: number | undefined
  workerGroup: string
  resourceTag: string
  priorityPolicy: string
  fairShareWeight: number | undefined
  enabled: boolean
  description: string
}

export interface WindowFormState {
  windowCode: string
  windowName: string
  timezone: string
  startTime: string
  endTime: string
  endStrategy: string
  outOfWindowAction: string
  allowCrossDay: boolean
  enabled: boolean
  description: string
}

export interface CalendarFormState {
  calendarCode: string
  calendarName: string
  timezone: string
  holidayRollRule: string
  catchUpPolicy: string
  catchUpMaxDays: number | undefined
  enabled: boolean
}

export interface HolidayFormState {
  bizDate: string
  bizDates: string[]
  dayType: string
  holidayName: string
  description: string
}

export function createEmptyQueueForm(): QueueFormState {
  return {
    queueCode: '',
    queueName: '',
    queueType: 'MIXED',
    maxRunningJobs: undefined,
    maxRunningPartitions: undefined,
    maxQps: undefined,
    workerGroup: '',
    resourceTag: '',
    priorityPolicy: '',
    fairShareWeight: undefined,
    enabled: true,
    description: '',
  }
}

export function queueRowToForm(row: GovernanceQueueRow): QueueFormState {
  return {
    queueCode: row.queueCode,
    queueName: row.queueName,
    queueType: row.queueType || 'MIXED',
    maxRunningJobs: row.concurrentCap ?? undefined,
    maxRunningPartitions: undefined,
    maxQps: row.burstLimit ?? undefined,
    workerGroup: '',
    resourceTag: '',
    priorityPolicy: '',
    fairShareWeight: undefined,
    enabled: row.enabled,
    description: '',
  }
}

export function buildQueueSavePayload(
  form: QueueFormState,
  tenantId: string,
  editingId: number | null,
  requireField: TextRequirementValidator,
): GovernanceQueueSavePayload {
  return {
    tenantId,
    ...(editingId == null
      ? { queueCode: requireField(form.queueCode, 'queueConfig.fieldQueueCode') }
      : {}),
    queueName: optionalText(form.queueName),
    queueType: requireField(form.queueType, 'queueConfig.fieldQueueType'),
    maxRunningJobs: form.maxRunningJobs,
    maxRunningPartitions: form.maxRunningPartitions,
    maxQps: form.maxQps,
    workerGroup: optionalText(form.workerGroup),
    resourceTag: optionalText(form.resourceTag),
    priorityPolicy: optionalText(form.priorityPolicy),
    fairShareWeight: form.fairShareWeight,
    enabled: form.enabled,
    description: optionalText(form.description),
  }
}

export function createEmptyWindowForm(): WindowFormState {
  return {
    windowCode: '',
    windowName: '',
    timezone: 'Asia/Shanghai',
    startTime: '00:00:00',
    endTime: '23:59:59',
    endStrategy: '',
    outOfWindowAction: '',
    allowCrossDay: false,
    enabled: true,
    description: '',
  }
}

export function windowRowToForm(row: GovernanceBatchWindowRow): WindowFormState {
  return {
    windowCode: row.windowCode,
    windowName: row.windowName,
    timezone: row.timezone || 'Asia/Shanghai',
    startTime: row.startTime || '00:00:00',
    endTime: row.endTime || '23:59:59',
    endStrategy: row.endStrategy,
    outOfWindowAction: row.outOfWindowAction,
    allowCrossDay: row.allowCrossDay,
    enabled: row.enabled,
    description: row.description,
  }
}

export function buildWindowSavePayload(
  form: WindowFormState,
  tenantId: string,
  editingId: number | null,
  requireField: TextRequirementValidator,
): GovernanceBatchWindowSavePayload {
  return {
    tenantId,
    ...(editingId == null
      ? { windowCode: requireField(form.windowCode, 'queueConfig.fieldWindowCode') }
      : {}),
    windowName: optionalText(form.windowName),
    timezone: requireField(form.timezone, 'queueConfig.fieldTimezone'),
    startTime: requireField(form.startTime, 'queueConfig.fieldStartTime'),
    endTime: requireField(form.endTime, 'queueConfig.fieldEndTime'),
    endStrategy: optionalText(form.endStrategy),
    outOfWindowAction: optionalText(form.outOfWindowAction),
    allowCrossDay: form.allowCrossDay,
    enabled: form.enabled,
    description: optionalText(form.description),
  }
}

export function createEmptyCalendarForm(): CalendarFormState {
  return {
    calendarCode: '',
    calendarName: '',
    timezone: 'Asia/Shanghai',
    holidayRollRule: '',
    catchUpPolicy: '',
    catchUpMaxDays: undefined,
    enabled: true,
  }
}

export function calendarRowToForm(row: GovernanceCalendarRow): CalendarFormState {
  return {
    calendarCode: row.calendarCode,
    calendarName: row.calendarName,
    timezone: row.timezone || 'Asia/Shanghai',
    holidayRollRule: '',
    catchUpPolicy: '',
    catchUpMaxDays: undefined,
    enabled: row.enabled,
  }
}

export function buildCalendarSavePayload(
  form: CalendarFormState,
  tenantId: string,
  requireField: TextRequirementValidator,
): GovernanceCalendarSavePayload {
  return {
    tenantId,
    calendarCode: requireField(form.calendarCode, 'queueConfig.fieldCalendarCode'),
    calendarName: requireField(form.calendarName, 'queueConfig.fieldCalendarName'),
    timezone: requireField(form.timezone, 'queueConfig.fieldTimezone'),
    holidayRollRule: optionalText(form.holidayRollRule),
    catchUpPolicy: optionalText(form.catchUpPolicy),
    catchUpMaxDays: form.catchUpMaxDays,
    enabled: form.enabled,
  }
}

export function createEmptyHolidayForm(): HolidayFormState {
  return {
    bizDate: '',
    bizDates: [],
    dayType: 'HOLIDAY',
    holidayName: '',
    description: '',
  }
}

export function holidayRowToForm(row: GovernanceCalendarHolidayRow): HolidayFormState {
  return {
    bizDate: row.holidayDate,
    bizDates: row.holidayDate ? [row.holidayDate] : [],
    dayType: row.holidayType,
    holidayName: row.holidayName,
    description: row.description,
  }
}

export function buildHolidaySavePayload(
  form: HolidayFormState,
  tenantId: string,
  requireField: TextRequirementValidator,
): GovernanceCalendarHolidaySavePayload {
  return {
    tenantId,
    bizDate: requireField(form.bizDate, 'queueConfig.fieldBizDate'),
    dayType: requireField(form.dayType, 'queueConfig.fieldDayType'),
    holidayName: optionalText(form.holidayName),
    description: optionalText(form.description),
  }
}

/** 构造同日历、同类型的多日期批量导入载荷，自动去重并按日期升序排列。 */
export function buildHolidayBatchPayload(
  form: HolidayFormState,
  tenantId: string,
  requireField: TextRequirementValidator,
): GovernanceCalendarHolidayBatchPayload {
  const candidates = form.bizDates.length > 0 ? form.bizDates : form.bizDate ? [form.bizDate] : []
  const uniqueDates = Array.from(
    new Set(candidates.map((item) => item.trim()).filter(Boolean)),
  ).sort()
  if (uniqueDates.length === 0) {
    requireField('', 'queueConfig.fieldBizDate')
  }
  const dayType = requireField(form.dayType, 'queueConfig.fieldDayType')
  const holidayName = optionalText(form.holidayName)
  const description = optionalText(form.description)
  return {
    tenantId,
    items: uniqueDates.map((bizDate) => ({
      bizDate,
      dayType,
      holidayName,
      description,
    })),
  }
}
