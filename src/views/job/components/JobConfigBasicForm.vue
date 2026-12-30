<template>
  <div class="job-config-basic-form">
    <GovernanceCalendarCreateDialog
      v-if="tenantId && canWriteSystem"
      v-model:visible="calendarMiniVisible"
      :tenant-id="tenantId"
      @created="onCalendarCreated"
    />
    <GovernanceWindowCreateDialog
      v-if="tenantId && canWriteSystem"
      v-model:visible="windowMiniVisible"
      :tenant-id="tenantId"
      @created="onWindowCreated"
    />
    <slot name="before" />
    <!-- 基本信息 -->
    <div v-if="showSection('basic')" class="config-group">
      <div v-if="!singleSection" class="config-group__title">
        {{ t('jobConfigBasic.groupBasic') }}
      </div>
      <!-- 先选作业类型，编码前缀随类型自动带出；与执行模式并排填满第一行 -->
      <el-form-item
        :label="t('jobDefinitionList.fieldJobType')"
        :prop="readonlyIdentity ? undefined : 'jobType'"
      >
        <el-input v-if="readonlyIdentity" :model-value="model.jobType" disabled />
        <MetaSelect v-else v-model="model.jobType" class="query-w-full" enum-key="jobType" />
      </el-form-item>
      <el-form-item :label="t('jobDefinitionList.fieldExecutionMode')" prop="executionMode">
        <MetaSelect
          v-model="model.executionMode"
          class="query-w-full"
          enum-key="executionMode"
          :options="executionModeOptions"
        />
      </el-form-item>
      <el-form-item
        class="config-full"
        :label="t('jobDefinitionList.fieldJobCode')"
        :prop="readonlyIdentity ? undefined : 'jobCode'"
      >
        <!-- 编辑/详情态走只读;新建态走 CodeNameBuilder(DOMAIN_BIZ[_vN] 拼接) -->
        <el-input v-if="readonlyIdentity" v-model="model.jobCode" disabled maxlength="128" />
        <CodeNameBuilder
          v-else
          v-model="model.jobCode"
          :default-domain="codeDomainForJobType(model.jobType)"
        />
      </el-form-item>
      <el-form-item :label="t('jobDefinitionList.fieldJobName')" prop="jobName">
        <el-input v-model="model.jobName" maxlength="256" show-word-limit />
      </el-form-item>
      <!-- 编辑态启停由独立开关操作维护，不与执行配置表单混提 -->
      <el-form-item
        v-if="!readonlyIdentity"
        :label="t('jobDefinitionList.enabledLabel')"
        prop="enabled"
      >
        <el-switch v-model="model.enabled" />
      </el-form-item>
      <el-form-item
        v-if="model.executionMode === 'INCREMENTAL'"
        class="config-full"
        :label="t('jobDefinitionList.fieldWatermark')"
        prop="watermarkField"
      >
        <el-input
          v-model="model.watermarkField"
          :placeholder="t('jobDefinitionList.fieldWatermarkPlaceholder')"
          maxlength="64"
          show-word-limit
        />
      </el-form-item>
    </div>

    <!-- 调度配置 -->
    <div v-if="showSection('schedule')" class="config-group">
      <div v-if="!singleSection" class="config-group__title">
        {{ t('jobConfigBasic.groupSchedule') }}
      </div>
      <el-form-item :label="t('jobDefinitionList.fieldScheduleType')" prop="scheduleType">
        <MetaSelect
          v-model="model.scheduleType"
          class="query-w-full"
          enum-key="scheduleType"
          :options="scheduleTypeOptions"
        />
      </el-form-item>
      <!-- 触发模式与调度类型强相关，放在调度分组；切换调度类型时清掉不兼容的取值 -->
      <el-form-item :label="t('jobConfigBasic.fieldTriggerMode')" prop="triggerMode">
        <MetaSelect
          v-model="model.triggerMode"
          class="query-w-full"
          enum-key="triggerMode"
          clearable
          :placeholder="t('jobConfigBasic.placeholderTriggerMode')"
        />
      </el-form-item>
      <!-- scheduleType=MANUAL 时不需要 cron / 日历 / 窗口,本组其他字段隐藏 -->
      <el-form-item
        v-if="!isManualSchedule"
        class="config-full"
        :label="t('jobDefinitionList.fieldScheduleExpr')"
        prop="scheduleExpr"
      >
        <CronExprInput v-model="model.scheduleExpr" />
      </el-form-item>
      <el-form-item
        v-if="!isManualSchedule"
        :label="t('jobConfigBasic.fieldDependsOnJobCode')"
        prop="dependsOnJobCode"
      >
        <el-input
          v-model="model.dependsOnJobCode"
          clearable
          maxlength="64"
          show-word-limit
          :placeholder="t('jobConfigBasic.placeholderDependsOnJobCode')"
        />
      </el-form-item>
      <el-form-item
        :class="{ 'config-full': isManualSchedule }"
        :label="t('jobConfigBasic.fieldTimezone')"
        prop="timezone"
      >
        <el-select
          v-model="model.timezone"
          class="query-w-full"
          filterable
          allow-create
          clearable
          :placeholder="t('jobConfigBasic.placeholderTimezone')"
        >
          <el-option v-for="tz in GOVERNANCE_TIMEZONE_OPTIONS" :key="tz" :label="tz" :value="tz" />
        </el-select>
      </el-form-item>
      <template v-if="!isManualSchedule">
        <el-form-item :label="t('jobConfigBasic.fieldCalendarCode')" prop="calendarCode">
          <div class="inline-create-wrapper">
            <el-select
              v-model="model.calendarCode"
              class="inline-create-input"
              filterable
              clearable
              allow-create
              :placeholder="t('jobConfigBasic.placeholderCalendar')"
            >
              <el-option
                v-for="c in mergedCalendarOptions"
                :key="c.value"
                :label="c.label ?? c.value"
                :value="c.value"
              />
            </el-select>
            <el-button
              v-if="tenantId && canWriteSystem"
              :icon="Plus"
              link
              type="primary"
              class="inline-create-btn"
              @click="calendarMiniVisible = true"
            >
              {{ t('jobConfigBasic.inlineCreateCalendar') }}
            </el-button>
          </div>
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldWindowCode')" prop="windowCode">
          <div class="inline-create-wrapper">
            <el-select
              v-model="model.windowCode"
              class="inline-create-input"
              filterable
              clearable
              allow-create
              :placeholder="t('jobConfigBasic.placeholderWindow')"
            >
              <el-option
                v-for="w in mergedWindowOptions"
                :key="w.value"
                :label="w.label ?? w.value"
                :value="w.value"
              />
            </el-select>
            <el-button
              v-if="tenantId && canWriteSystem"
              :icon="Plus"
              link
              type="primary"
              class="inline-create-btn"
              @click="windowMiniVisible = true"
            >
              {{ t('jobConfigBasic.inlineCreateWindow') }}
            </el-button>
          </div>
        </el-form-item>
      </template>
    </div>

    <!-- 资源 / 队列 -->
    <div
      v-if="showSection('resource')"
      class="config-group"
      :class="{ 'is-collapsed': isSectionCollapsed('resource') }"
    >
      <button
        v-if="collapsibleAdvanced && !singleSection"
        type="button"
        class="config-group__toggle"
        :aria-expanded="!isSectionCollapsed('resource')"
        @click="toggleAdvancedSection('resource')"
      >
        <ChevronRight
          :size="14"
          class="config-group__chevron"
          :class="{ 'is-open': !isSectionCollapsed('resource') }"
          aria-hidden="true"
        />
        <span class="config-group__toggle-title">
          {{
            t(
              canConfigureRouting
                ? 'jobConfigBasic.groupResource'
                : 'jobConfigBasic.groupExecutionPolicy',
            )
          }}
        </span>
        <span class="config-group__summary">{{ resourceSummary }}</span>
      </button>
      <div v-else-if="!singleSection" class="config-group__title">
        {{
          t(
            canConfigureRouting
              ? 'jobConfigBasic.groupResource'
              : 'jobConfigBasic.groupExecutionPolicy',
          )
        }}
      </div>
      <div v-show="!isSectionCollapsed('resource')" class="config-group__fields">
        <el-form-item
          v-if="canConfigureRouting"
          :label="t('jobDefinitionList.queueLabel')"
          prop="queueCode"
        >
          <MetaSelect
            v-model="model.queueCode"
            class="query-w-full"
            clearable
            filterable
            :options="queueOptions"
          />
        </el-form-item>
        <el-form-item
          v-if="canConfigureRouting"
          :label="t('jobDefinitionList.workerGroupLabel')"
          prop="workerGroup"
        >
          <el-select
            v-model="model.workerGroup"
            class="query-w-full"
            filterable
            allow-create
            clearable
          >
            <el-option
              v-for="g in workerGroupOptions ?? []"
              :key="g.value"
              :label="g.label ?? g.value"
              :value="g.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldShardStrategy')" prop="shardStrategy">
          <MetaSelect
            v-model="model.shardStrategy"
            class="query-w-full"
            enum-key="shardStrategy"
            clearable
            :placeholder="t('jobConfigBasic.placeholderShardStrategy')"
          />
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldPriority')" prop="priority">
          <el-input-number
            v-model="model.priority"
            :min="1"
            :max="9"
            controls-position="right"
            class="query-w-full"
          />
        </el-form-item>
      </div>
    </div>

    <!-- 重试与超时 -->
    <div
      v-if="showSection('retry')"
      class="config-group"
      :class="{ 'is-collapsed': isSectionCollapsed('retry') }"
    >
      <button
        v-if="collapsibleAdvanced && !singleSection"
        type="button"
        class="config-group__toggle"
        :aria-expanded="!isSectionCollapsed('retry')"
        @click="toggleAdvancedSection('retry')"
      >
        <ChevronRight
          :size="14"
          class="config-group__chevron"
          :class="{ 'is-open': !isSectionCollapsed('retry') }"
          aria-hidden="true"
        />
        <span class="config-group__toggle-title">{{ t('jobConfigBasic.groupRetry') }}</span>
        <span class="config-group__summary">{{ retrySummary }}</span>
      </button>
      <div v-else-if="!singleSection" class="config-group__title">
        {{ t('jobConfigBasic.groupRetry') }}
      </div>
      <div v-show="!isSectionCollapsed('retry')" class="config-group__fields">
        <el-form-item :label="t('jobConfigBasic.fieldRetryPolicy')" prop="retryPolicy">
          <MetaSelect
            v-model="model.retryPolicy"
            class="query-w-full"
            enum-key="retryPolicy"
            clearable
            :placeholder="t('jobConfigBasic.placeholderRetryPolicy')"
          />
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldRetryMaxCount')" prop="retryMaxCount">
          <el-input-number
            v-model="model.retryMaxCount"
            :min="0"
            :max="100"
            controls-position="right"
            class="query-w-full"
            :disabled="isNoRetry"
          />
          <span v-if="isNoRetry" class="field-hint">{{
            t('jobConfigBasic.retryMaxCountDisabledHint')
          }}</span>
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldTimeoutSeconds')" prop="timeoutSeconds">
          <el-input-number
            v-model="model.timeoutSeconds"
            :min="0"
            :max="86400"
            controls-position="right"
            class="query-w-full"
          />
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldDagEnabled')" prop="dagEnabled">
          <el-switch v-model="model.dagEnabled" />
        </el-form-item>
      </div>
    </div>

    <!-- 业务参数 -->
    <div
      v-if="showSection('params')"
      class="config-group"
      :class="{ 'is-collapsed': isSectionCollapsed('params') }"
    >
      <button
        v-if="collapsibleAdvanced && !singleSection"
        type="button"
        class="config-group__toggle"
        :aria-expanded="!isSectionCollapsed('params')"
        @click="toggleAdvancedSection('params')"
      >
        <ChevronRight
          :size="14"
          class="config-group__chevron"
          :class="{ 'is-open': !isSectionCollapsed('params') }"
          aria-hidden="true"
        />
        <span class="config-group__toggle-title">{{ t('jobConfigBasic.groupParams') }}</span>
        <span class="config-group__summary">{{ paramsSummary }}</span>
      </button>
      <div v-else-if="!singleSection" class="config-group__title">
        {{ t('jobConfigBasic.groupParams') }}
      </div>
      <div v-show="!isSectionCollapsed('params')" class="config-group__fields">
        <el-form-item :label="t('jobConfigBasic.fieldExecutionHandler')" prop="executionHandler">
          <el-input
            v-model="model.executionHandler"
            :placeholder="t('jobConfigBasic.placeholderExecutionHandler')"
          />
        </el-form-item>
        <el-form-item :label="t('jobConfigBasic.fieldBizType')" prop="bizType">
          <el-select v-model="model.bizType" class="query-w-full" filterable clearable allow-create>
            <el-option
              v-for="b in bizTypeOptions ?? []"
              :key="b.value"
              :label="b.label ?? b.value"
              :value="b.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item
          class="config-full"
          :label="t('jobConfigBasic.fieldParamSchema')"
          prop="paramSchema"
        >
          <JsonTextareaInput
            v-model="model.paramSchema"
            :rows="3"
            :placeholder="t('jobConfigBasic.placeholderJson')"
          />
        </el-form-item>
        <el-form-item
          class="config-full"
          :label="t('jobConfigBasic.fieldDefaultParams')"
          prop="defaultParams"
        >
          <JsonTextareaInput
            v-model="model.defaultParams"
            :rows="3"
            :placeholder="t('jobConfigBasic.placeholderJson')"
          />
        </el-form-item>
        <el-form-item
          class="config-full"
          :label="t('jobConfigBasic.fieldDescription')"
          prop="description"
        >
          <el-input
            v-model="model.description"
            type="textarea"
            :rows="2"
            maxlength="1024"
            show-word-limit
          />
        </el-form-item>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * Job 配置基础表单组件 — A.1 + 1+2+3 复用底座。
   *
   * 使用场景:
   *   - 编辑 drawer:替换原精简表单为完整作业配置
   *   - (Day 8+)新建作业向导 Step「基础信息」也会复用本组件
   *
   * 设计:
   *   - 通过 `defineModel` 双向绑定整个 form state(Vue 3.4+ shorthand)
   *   - 分组展示基本/调度/资源/重试与超时/业务参数
   *   - 不内含 el-form 包裹(调用方负责 form ref + 校验提交)
   *   - 字段下拉数据(executionMode / scheduleType / queue)由调用方传入,
   *     避免组件依赖 store / API,便于在新建向导、Bundle 选择等场景复用
   */
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { usePermission } from '@/composables/usePermission'
  import { ChevronRight, Plus } from '@lucide/vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import CodeNameBuilder from '@/components/common/CodeNameBuilder.vue'
  import { isTriggerModeCompatible } from '@/utils/scheduleTriggerModes'
  import type { MetaOption } from '@/api/meta'
  import type { JobEditFormState } from '@/views/job/jobEditFormTypes'
  import GovernanceCalendarCreateDialog from '@/components/governance/GovernanceCalendarCreateDialog.vue'
  import GovernanceWindowCreateDialog from '@/components/governance/GovernanceWindowCreateDialog.vue'
  import { GOVERNANCE_TIMEZONE_OPTIONS } from '@/composables/governanceResourceFormContract'
  import CronExprInput from '@/components/common/CronExprInput.vue'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import {
    useMetaBizTypesQuery,
    useMetaCalendarsQuery,
    useMetaWindowsQuery,
  } from '@/composables/queries/useConsoleMeta'

  // 不用 defineModel:父组件 const editForm = reactive(...) 是 reactive 对象,
  // v-model 反向赋值会触发 Vue「v-model cannot update const reactive binding」警告。
  // reactive 已是 mutable proxy,直接接 props 让子组件 mutate model 字段即可。
  const props = withDefaults(
    defineProps<{
      model: JobEditFormState
      /** 调用方当前 tenantId,用于「现场建子实体」(如新建 calendar 时知道挂到哪个租户) */
      tenantId?: string
      executionModeOptions?: MetaOption[]
      scheduleTypeOptions?: MetaOption[]
      queueOptions?: MetaOption[]
      /** 当前 tenant 已知的 worker group(从 job 列表去重 computed),可空时仅 allow-create */
      workerGroupOptions?: MetaOption[]
      /** 物理路由仅允许平台管理员配置。 */
      canConfigureRouting?: boolean
      /** 编辑态身份字段只读(jobCode/jobType)。Vue 对缺省 Boolean prop 强转 false,
       *  曾使 `!== false` 判定失效渲染出 CodeNameBuilder 并触发其 TDZ 崩溃 → 显式默认 true。 */
      readonlyIdentity?: boolean
      sections?: Array<'basic' | 'schedule' | 'resource' | 'retry' | 'params'>
      /** 为 true 时，非核心高阶分组（资源/重试/业务参数）默认折叠，按需展开（渐进披露） */
      collapsibleAdvanced?: boolean
    }>(),
    { readonlyIdentity: true, canConfigureRouting: false, collapsibleAdvanced: false },
  )
  const { canWriteSystem } = usePermission()
  const model = props.model
  const readonlyIdentity = computed(() => props.readonlyIdentity)

  /** 编码前缀与作业类型对应；打包类型取其基础业务域，其余类型不改用户已选的前缀 */
  const CODE_DOMAIN_BY_JOB_TYPE: Record<string, string> = {
    IMPORT: 'IMPORT',
    EXPORT: 'EXPORT',
    PROCESS: 'PROCESS',
    DISPATCH: 'DISPATCH',
    ATOMIC: 'ATOMIC',
    BUNDLE_IMPORT: 'IMPORT',
    BUNDLE_EXPORT: 'EXPORT',
    BUNDLE_DISPATCH: 'DISPATCH',
  }
  function codeDomainForJobType(jobType?: string | null): string | undefined {
    return jobType ? CODE_DOMAIN_BY_JOB_TYPE[jobType] : undefined
  }

  // 切换调度类型后，已选的触发模式若不再兼容（如改成 Cron 仍是手动）则清空，由后端按调度类型取默认值
  watch(
    () => model.scheduleType,
    (scheduleType) => {
      if (!isTriggerModeCompatible(scheduleType, model.triggerMode)) model.triggerMode = ''
    },
  )
  const canConfigureRouting = computed(() => props.canConfigureRouting)

  function showSection(section: 'basic' | 'schedule' | 'resource' | 'retry' | 'params') {
    return !props.sections || props.sections.includes(section)
  }

  // wizard 单步展示时调用方已经有自己的步骤标题,组内重复一遍很冗余;按 sections 长度自动收
  const singleSection = computed(() => (props.sections?.length ?? 0) === 1)

  type AdvancedSection = 'resource' | 'retry' | 'params'
  const expandedAdvanced = ref<Set<AdvancedSection>>(new Set())

  // 切换编辑的作业时重置折叠态，保持首屏聚焦核心字段
  watch(
    () => model.jobCode,
    () => {
      expandedAdvanced.value = new Set()
    },
  )

  function isSectionCollapsed(section: AdvancedSection): boolean {
    if (!props.collapsibleAdvanced || singleSection.value) return false
    return !expandedAdvanced.value.has(section)
  }

  function toggleAdvancedSection(section: AdvancedSection) {
    const next = new Set(expandedAdvanced.value)
    if (next.has(section)) next.delete(section)
    else next.add(section)
    expandedAdvanced.value = next
  }

  const resourceSummary = computed(() => {
    const parts: string[] = []
    if (props.canConfigureRouting && model.queueCode) parts.push(model.queueCode)
    if (props.canConfigureRouting && model.workerGroup) parts.push(model.workerGroup)
    if (model.shardStrategy) parts.push(model.shardStrategy)
    if (model.priority !== undefined && model.priority !== null && model.priority !== 5) {
      parts.push(`P${model.priority}`)
    }
    return parts.length > 0 ? parts.join(' · ') : t('jobConfigBasic.advancedDefaultHint')
  })

  const retrySummary = computed(() => {
    const parts: string[] = []
    if (model.retryPolicy && model.retryPolicy !== 'NONE') {
      parts.push(`${model.retryPolicy} ×${model.retryMaxCount ?? 0}`)
    }
    if (model.timeoutSeconds && model.timeoutSeconds > 0) {
      parts.push(`${model.timeoutSeconds}s`)
    }
    if (model.dagEnabled) parts.push('DAG')
    return parts.length > 0 ? parts.join(' · ') : t('jobConfigBasic.advancedDefaultHint')
  })

  const paramsSummary = computed(() => {
    let count = 0
    if (model.executionHandler?.trim()) count += 1
    if (model.bizType?.trim()) count += 1
    if (model.paramSchema?.trim()) count += 1
    if (model.defaultParams?.trim()) count += 1
    if (model.description?.trim()) count += 1
    return count > 0
      ? t('jobConfigBasic.advancedConfiguredCount', { n: count })
      : t('jobConfigBasic.advancedDefaultHint')
  })

  // 「现场建子实体」复用资源管理共享弹窗，创建成功后即时选回并补入本地选项
  const calendarMiniVisible = ref(false)
  const windowMiniVisible = ref(false)
  const createdCalendarCodes = ref<string[]>([])
  const createdWindowCodes = ref<string[]>([])
  // 下拉源:从 BE 拉取当前 tenant 的 calendar/window 列表,避免用户手输不存在的 code 造成脏引用
  // allow-create 兜底:编辑历史数据时 code 可能指向已删除资源,要让 UI 仍能正常显示
  const { data: calendarOptions } = useMetaCalendarsQuery()
  const { data: windowOptions } = useMetaWindowsQuery()
  const { data: bizTypeOptions } = useMetaBizTypesQuery()
  const mergedCalendarOptions = computed<MetaOption[]>(() => {
    const base = calendarOptions.value ?? []
    const existing = new Set(base.map((item) => item.value))
    const extras = createdCalendarCodes.value
      .filter((code) => code && !existing.has(code))
      .map((code) => ({ value: code, label: code }))
    return extras.length ? [...base, ...extras] : base
  })
  const mergedWindowOptions = computed<MetaOption[]>(() => {
    const base = windowOptions.value ?? []
    const existing = new Set(base.map((item) => item.value))
    const extras = createdWindowCodes.value
      .filter((code) => code && !existing.has(code))
      .map((code) => ({ value: code, label: code }))
    return extras.length ? [...base, ...extras] : base
  })
  function onCalendarCreated(code: string) {
    if (code && !createdCalendarCodes.value.includes(code)) {
      createdCalendarCodes.value = [...createdCalendarCodes.value, code]
    }
    model.calendarCode = code
  }
  function onWindowCreated(code: string) {
    if (code && !createdWindowCodes.value.includes(code)) {
      createdWindowCodes.value = [...createdWindowCodes.value, code]
    }
    model.windowCode = code
  }

  // Day 5 字段联动:scheduleType=MANUAL 时不需要 cron/日历/窗口;retryPolicy=NONE 时禁用重试次数
  const isManualSchedule = computed(() => model.scheduleType === 'MANUAL')
  const isNoRetry = computed(() => !model.retryPolicy || model.retryPolicy === 'NONE')

  // retryPolicy 切回 NONE 时自动归零 retryMaxCount(避免脏数据)
  watch(isNoRetry, (noRetry) => {
    if (noRetry) model.retryMaxCount = 0
  })

  // Cron 预设 / 校验 / 下次执行预览已迁移至 CronExprInput 子组件,本文件不再维护 CRON_PRESETS。

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .job-config-basic-form {
    display: flex;
    flex-direction: column;
  }

  /* 分组即表单分节：不画灰框，组间分隔线；统一由 grid row-gap 控制行距，避免 :last-child 导致右侧开关下沉 */
  .config-group {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 16px 20px;
  }

  .config-group :deep(.el-form-item) {
    margin-bottom: 0 !important;
  }

  .config-group + .config-group {
    margin-top: 20px;
    padding-top: 20px;
    border-top: 1px solid var(--color-border-light);
  }

  .config-group__title {
    display: flex;
    align-items: center;
    gap: 8px;
    grid-column: 1 / -1;
    margin-bottom: 0;
    color: var(--color-text-primary);
    font-size: 13.5px;
    font-weight: 600;
  }

  .config-group__title::before {
    content: '';
    width: 3px;
    height: 13px;
    border-radius: 999px;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .config-group > .config-full,
  .config-group > :deep(.el-alert),
  .config-group__fields {
    grid-column: 1 / -1;
  }

  .config-group__fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 16px 20px;
  }

  .config-group__fields > .config-full {
    grid-column: 1 / -1;
  }

  .config-group.is-collapsed {
    gap: 0;
  }

  .config-group__toggle {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 8px;
    width: calc(100% + 12px);
    padding: 4px 6px;
    margin: -4px -6px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-primary);
    font-size: 13.5px;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .config-group__toggle:hover {
    background: var(--color-bg-subtle);
  }

  .config-group__toggle:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .config-group__chevron {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
    transition:
      transform var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .config-group__chevron.is-open {
    transform: rotate(90deg);
    color: var(--color-primary-text);
  }

  .config-group__toggle-title {
    flex-shrink: 0;
  }

  .config-group__summary {
    margin-left: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--font-size-xs);
    font-weight: 400;
    color: var(--color-text-tertiary);
  }

  /* 两列并排时，纯开关项与左侧输入框底边严格齐平 */
  .config-group :deep(.el-form-item:has(> .el-form-item__content > .el-switch:only-child)) {
    align-self: end;
  }

  .config-group :deep(.el-form-item__content > .el-select),
  .config-group :deep(.el-form-item__content > .el-input-number) {
    width: 100%;
  }

  /* 字段下方提示(联动禁用时) */
  .field-hint {
    display: block;
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: var(--color-text-tertiary);
  }

  @media (max-width: 640px) {
    .config-group,
    .config-group__fields {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* 内联「+ 新建子实体」按钮容器 — 输入框 + 右侧 link 按钮一行布局 */
  .inline-create-wrapper {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
  }
  .inline-create-input {
    flex: 1;
  }
  .inline-create-btn {
    flex-shrink: 0;
    white-space: nowrap;
  }

  @media (max-width: 600px) {
    .inline-create-wrapper {
      align-items: stretch;
      flex-direction: column;
      gap: 4px;
    }

    .inline-create-btn {
      align-self: flex-start;
    }
  }
</style>
