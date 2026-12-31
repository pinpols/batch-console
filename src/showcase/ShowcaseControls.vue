<template>
  <section class="showcase-section" id="controls" data-testid="showcase-controls">
    <h2>AT01–AT06 控件样例</h2>
    <p class="showcase-hint">
      直接复用生产控件与样式类；通过页面顶部切换主题、语言、密度。悬停 / 聚焦 /
      键盘状态请直接交互观察；交互事件计入页面底部计数器。
    </p>

    <article class="showcase-card" data-showcase-control="AT01">
      <h3 class="showcase-card-title">
        按钮与行操作
        <span class="showcase-state-tag">AT01</span>
      </h3>
      <div class="showcase-row">
        <el-button type="primary" data-probe="button" @click="track('button:primary')">
          {{ t('common.confirm') }}
        </el-button>
        <el-button @click="track('button:default')">{{ t('common.cancel') }}</el-button>
        <el-button type="danger" plain @click="track('button:danger')">
          {{ t('common.delete') }}
        </el-button>
        <el-button type="primary" plain :loading="true">{{ t('common.save') }}</el-button>
        <el-button disabled>{{ t('common.submit') }}</el-button>
        <el-button
          :icon="RefreshCw"
          :aria-label="t('common.refresh')"
          @click="track('button:icon')"
        />
        <el-button link type="primary" @click="track('button:link')">
          {{ t('common.detail') }}
        </el-button>
      </div>
      <div class="showcase-row">
        <span class="showcase-state-tag">long-text</span>
        <el-button type="primary" plain @click="track('button:long')">
          {{ t('approvals.keywordLabel') }} · LONG_ENGLISH_ACTION_LABEL_WITH_CODE_001
        </el-button>
        <div data-probe="pill">
          <StatusTag value="SUCCESS" category="instance" />
        </div>
        <StatusTag value="FAILED" category="instance" />
        <StatusTag value="RUNNING" category="instance" />
      </div>
      <div class="showcase-stack" data-showcase-state="row-actions">
        <span class="showcase-state-tag">hover / focus / disabled / loading</span>
        <div class="showcase-row">
          <RowActions :actions="rowActionSamples" />
        </div>
        <span class="showcase-disabled-note">
          {{ t('approvals.selfApprovalForbidden') }}（禁用按钮带 title，点击不触发事件）
        </span>
      </div>
      <div class="showcase-mobile-stage">
        <div class="mobile-layout" data-probe="mobile-button">
          <div class="showcase-row">
            <button
              type="button"
              class="m-btn m-btn--primary"
              @click="track('mobile-button:primary')"
            >
              {{ t('common.confirm') }}
            </button>
            <button
              type="button"
              class="m-btn m-btn--plain-danger"
              @click="track('mobile-button:danger')"
            >
              {{ t('common.delete') }}
            </button>
            <button type="button" class="m-btn" disabled>{{ t('common.submit') }}</button>
          </div>
        </div>
      </div>
    </article>

    <article class="showcase-card" data-showcase-control="AT02">
      <h3 class="showcase-card-title">
        下拉框
        <span class="showcase-state-tag">AT02</span>
      </h3>
      <div class="showcase-grid">
        <div class="showcase-stack">
          <div data-probe="select">
            <MetaSelect
              v-model="selectedType"
              enum-key="approvalType"
              :options="approvalTypeOptions"
              clearable
              filterable
              :placeholder="t('approvals.typePlaceholder')"
              @change="onSelectChange"
            />
          </div>
          <MetaSelect
            v-model="selectedDisabledType"
            enum-key="approvalType"
            :options="approvalTypeOptions"
            disabled
            :placeholder="t('approvals.typePlaceholder')"
          />
          <el-select
            v-model="selectedLoadingType"
            loading
            disabled
            :placeholder="t('approvals.typePlaceholder')"
          />
        </div>
        <div class="showcase-stack">
          <span class="showcase-state-tag">long-text / empty</span>
          <el-select
            v-model="selectedLongType"
            class="showcase-long-select"
            clearable
            :placeholder="t('common.all')"
          >
            <el-option
              label="CONFIG_RELEASE · EXTREMELY_LONG_APPROVAL_TYPE_DESCRIPTION_001"
              value="LONG"
            />
          </el-select>
          <el-select
            v-model="emptyType"
            :placeholder="t('common.all')"
            :no-data-text="t('empty.default')"
          />
          <span class="showcase-muted showcase-long-text" :title="longOptionHint">
            {{ longOptionHint }}
          </span>
        </div>
      </div>
      <div class="showcase-row">
        <span class="showcase-state-tag">desktop select / mobile picker</span>
        <span class="showcase-muted">当前值：{{ selectedType || '—' }}</span>
      </div>
      <div class="showcase-mobile-stage">
        <div class="mobile-layout">
          <div class="showcase-stack">
            <div class="showcase-row">
              <button
                type="button"
                class="m-btn m-btn--plain-primary"
                data-testid="open-mobile-picker"
                @click="pickerOpen = true"
              >
                {{ t('approvals.typeLabel') }}: {{ selectedMobileTypeLabel }}
              </button>
              <button type="button" class="m-btn" disabled>{{ t('common.submit') }}</button>
            </div>
            <MPickerSheet
              v-model:open="pickerOpen"
              :title="t('approvals.typeLabel')"
              :model-value="selectedMobileType"
              :options="mobilePickerOptions"
              searchable
              :search-placeholder="t('approvals.typePlaceholder')"
              @select="onMobilePickerSelect"
              @search="onMobilePickerSearch"
            />
          </div>
        </div>
      </div>
    </article>

    <article class="showcase-card" data-showcase-control="AT03">
      <h3 class="showcase-card-title">
        输入框
        <span class="showcase-state-tag">AT03</span>
      </h3>
      <div class="showcase-grid">
        <div class="showcase-stack">
          <div data-probe="input">
            <el-input
              v-model="keyword"
              clearable
              :placeholder="t('approvals.keywordPlaceholder')"
              @input="track('input:keyword')"
            />
          </div>
          <el-input
            v-model="disabledKeyword"
            disabled
            :placeholder="t('approvals.keywordPlaceholder')"
          />
          <el-form label-position="top" @submit.prevent>
            <el-form-item
              :label="t('approvals.keywordLabel')"
              :error="t('form.required', { field: t('approvals.keywordLabel') })"
            >
              <el-input
                v-model="requiredKeyword"
                :placeholder="t('approvals.keywordPlaceholder')"
              />
            </el-form-item>
          </el-form>
          <el-input
            v-model="longKeyword"
            type="textarea"
            :rows="2"
            :placeholder="t('approvals.keywordPlaceholder')"
          />
        </div>
        <div class="showcase-stack">
          <span class="showcase-state-tag">date / TraceIdInput / long text</span>
          <el-date-picker
            v-model="sampleDate"
            type="date"
            value-format="YYYY-MM-DD"
            :placeholder="t('dateRangePicker.startDate')"
          />
          <TraceIdInput
            v-model="traceId"
            :go-to="false"
            @update:model-value="track('input:trace')"
          />
          <span class="showcase-disabled-note">
            TraceIdInput 使用 :go-to=&quot;false&quot;，不跳转真实诊断路由；粘贴与回车行为保留。
          </span>
        </div>
      </div>
      <div class="showcase-mobile-stage">
        <div class="mobile-layout">
          <MSearchBar
            v-model="mobileKeyword"
            :debounce="0"
            :placeholder="t('approvals.keywordPlaceholder')"
            @search="onMobileSearch"
          />
        </div>
      </div>
    </article>

    <article class="showcase-card" data-showcase-control="AT04">
      <h3 class="showcase-card-title">
        Tab
        <span class="showcase-state-tag">AT04</span>
      </h3>
      <div data-probe="tab">
        <el-tabs v-model="activePrimaryTab" class="pill-tabs" @tab-change="onPrimaryTabChange">
          <el-tab-pane :label="t('approvals.tabGeneral')" name="general">
            <div class="showcase-muted">{{ t('approvals.tabGeneral') }}</div>
          </el-tab-pane>
          <el-tab-pane :label="t('approvals.tabCatchUp')" name="catch-up">
            <div class="showcase-muted">{{ t('approvals.tabCatchUp') }}</div>
          </el-tab-pane>
        </el-tabs>
      </div>
      <el-tabs v-model="activeSubTab" class="sub-tabs-underline" @tab-change="onSubTabChange">
        <el-tab-pane :label="t('opsSummary.tabDaily')" name="daily">
          <span class="showcase-muted">{{ t('opsSummary.tabDaily') }}</span>
        </el-tab-pane>
        <el-tab-pane :label="t('opsSummary.tabAttention')" name="attention">
          <span class="showcase-muted">{{ t('opsSummary.tabAttention') }}</span>
        </el-tab-pane>
      </el-tabs>
      <div class="showcase-row">
        <span class="showcase-state-tag">StatusSegment keyboard</span>
        <StatusSegment
          v-model="segmentValue"
          :items="segmentItems"
          :aria-label="t('approvals.statusLabel')"
          @update:model-value="onSegmentChange"
        />
        <span class="showcase-muted" data-testid="segment-value">{{ segmentValue }}</span>
      </div>
      <div class="showcase-mobile-stage">
        <div class="mobile-layout">
          <div class="m-tabs" role="group" :aria-label="t('common.status')">
            <button
              v-for="item in mobileTabs"
              :key="item.value"
              type="button"
              class="m-tab"
              :class="{ 'm-tab--active': mobileTab === item.value }"
              :aria-pressed="mobileTab === item.value"
              @click="onMobileTabSelect(item.value)"
            >
              <span class="m-tab__label">{{ item.label }}</span>
              <span class="m-tab__badge" :class="`m-tab__badge--${item.tone}`">{{
                item.count
              }}</span>
            </button>
          </div>
        </div>
      </div>
    </article>

    <article class="showcase-card" data-showcase-control="AT05">
      <h3 class="showcase-card-title">
        圆角
        <span class="showcase-state-tag">AT05</span>
      </h3>
      <div class="showcase-radius-samples">
        <span class="showcase-radius-cell showcase-radius-pill">{{ t('common.all') }}</span>
        <span class="showcase-radius-cell showcase-radius-button">{{ t('common.search') }}</span>
        <span class="showcase-radius-cell showcase-radius-control">{{ t('common.detail') }}</span>
        <span class="showcase-radius-cell showcase-radius-content">{{ t('common.save') }}</span>
      </div>
      <div class="showcase-row">
        <span class="showcase-state-tag">StatusTag pill / radius tokens</span>
        <span class="showcase-code">
          --radius-pill / --radius-button / --radius-control / --radius-content / --m-radius-pill
        </span>
      </div>
      <div class="showcase-mobile-stage">
        <div class="mobile-layout">
          <div class="showcase-row">
            <span class="m-chip m-chip--success">{{ t('enum.approvalStatus.APPROVED') }}</span>
            <span class="m-chip m-chip--warning">{{ t('enum.approvalStatus.PENDING') }}</span>
            <span class="m-chip m-chip--danger">{{ t('enum.approvalStatus.REJECTED') }}</span>
          </div>
        </div>
      </div>
    </article>

    <article class="showcase-card" data-showcase-control="AT06">
      <h3 class="showcase-card-title">
        分割线
        <span class="showcase-state-tag">AT06</span>
      </h3>
      <div data-probe="divider">
        <LiveMonitorBar
          :live="true"
          :title="t('liveStatus.live')"
          :subtitle="t('common.refresh')"
          :last-label="t('common.detail')"
          last-value="09:30"
        />
      </div>
      <div class="section-divider">
        <p class="section-divider__title">{{ t('common.detail') }}</p>
        <div class="subview-leading">
          <span class="showcase-muted">{{ t('common.all') }}</span>
          <span class="subview-leading__sep" aria-hidden="true" />
          <span class="showcase-muted">{{ t('common.search') }}</span>
        </div>
      </div>
      <div class="showcase-divider-samples">
        <span v-for="sample in dividerSamples" :key="sample.label" class="showcase-divider-item">
          <span class="showcase-divider-sample">
            <span
              class="toolbar-divider toolbar-divider--inline"
              :class="{ 'toolbar-divider--strong': sample.strong }"
              :style="{ height: `${sample.height}px` }"
              aria-hidden="true"
            />
          </span>
          {{ sample.label }}
        </span>
      </div>
    </article>

    <article class="showcase-card" data-showcase-control="TABLE_TEXT_CELL">
      <h3 class="showcase-card-title">
        表格长文本与结构化展示（TableTextCell）
        <span class="showcase-state-tag">6 种形态 · 有界浮层</span>
      </h3>
      <el-table :data="tableTextSamples" size="small" border class="console-table">
        <el-table-column prop="scene" label="形态" width="148" />
        <el-table-column label="单元格展示（点击溢出或摘要打开结构化浮层）" min-width="260">
          <template #default="{ row }">
            <TableTextCell :text="row.text" :mode="row.mode" :title="row.scene" />
          </template>
        </el-table-column>
      </el-table>
    </article>
  </section>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw } from '@lucide/vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import TableTextCell, { type TableTextCellMode } from '@/components/common/TableTextCell.vue'
  import TraceIdInput from '@/components/common/TraceIdInput.vue'
  import LiveMonitorBar from '@/components/table/LiveMonitorBar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import MPickerSheet, { type MobilePickerOption } from '@/layout-mobile/MPickerSheet.vue'
  import MSearchBar from '@/layout-mobile/MSearchBar.vue'

  const emit = defineEmits<{ track: [name: string] }>()
  const { t } = useI18n({ useScope: 'global' })

  function track(name: string) {
    emit('track', name)
  }

  const approvalTypeOptions = [
    { value: 'SELF_SERVICE', label: 'SELF_SERVICE' },
    { value: 'JOB_RERUN', label: 'JOB_RERUN' },
    { value: 'CONFIG_RELEASE', label: 'CONFIG_RELEASE' },
    { value: 'UNKNOWN_APPROVAL_TYPE', label: 'UNKNOWN_APPROVAL_TYPE' },
  ]
  const selectedType = ref('SELF_SERVICE')
  const selectedDisabledType = ref('JOB_RERUN')
  const selectedLoadingType = ref('')
  const selectedLongType = ref('')
  const emptyType = ref('')
  const keyword = ref('')
  const requiredKeyword = ref('')
  const disabledKeyword = ref('只读输入值')
  const longKeyword = ref('')
  const traceId = ref('trc-20261210-VERY-LONG-TRACE-IDENTIFIER-000000000000000000001')
  const sampleDate = ref('2026-12-22')
  const activePrimaryTab = ref('general')
  const activeSubTab = ref('daily')
  const mobileKeyword = ref('')
  const mobileTabs = computed(() => [
    { value: 'PENDING', label: t('enum.approvalStatus.PENDING'), count: 3, tone: 'warning' },
    { value: 'APPROVED', label: t('enum.approvalStatus.APPROVED'), count: 2, tone: 'success' },
    { value: 'REJECTED', label: t('enum.approvalStatus.REJECTED'), count: 1, tone: 'danger' },
  ])
  const mobileTab = ref('PENDING')
  const segmentValue = ref('PENDING')
  const segmentItems = computed<StatusSegmentItem[]>(() => [
    { value: 'PENDING', label: t('enum.approvalStatus.PENDING'), tone: 'warning', count: 3 },
    { value: 'APPROVED', label: t('enum.approvalStatus.APPROVED'), tone: 'success', count: 2 },
    { value: 'REJECTED', label: t('enum.approvalStatus.REJECTED'), tone: 'danger', count: 1 },
  ])
  const dividerSamples = [
    { label: '12px strong · LiveMonitorBar', height: 12, strong: true },
    { label: '14px strong · FloatingBulkBar', height: 14, strong: true },
    { label: '16px · ListPageQueryBar', height: 16, strong: false },
    { label: '18px · OpsFilterToolbar', height: 18, strong: false },
  ]
  const longOptionHint = 'CONFIG_RELEASE · LONG_OPTION_VALUE_000000000000000000000001_WITH_TITLE'
  const tableTextSamples: Array<{ scene: string; mode: TableTextCellMode; text: string }> = [
    {
      scene: 'JSON 结构化对象',
      mode: 'auto',
      text: '{"jobCode":"TB_DISPATCH_SETTLE","fileId":900719925474099312,"channelCode":"sftp_bank_core","status":"FAILED","retryMax":3,"reason":"Connection reset by peer during SFTP upload"}',
    },
    {
      scene: '分隔符键值摘要',
      mode: 'auto',
      text: 'upstream=TB_IMPORT_TXN · sla=06:30+08:00 · concurrency=4 · retryPolicy=EXPONENTIAL · owner=ops-settlement',
    },
    {
      scene: '标量 JSON 数组',
      mode: 'auto',
      text: '["TB_IMPORT_TXN","TB_PROCESS_RECONCILE","TB_EXPORT_STATEMENT","TB_DISPATCH_SETTLE"]',
    },
    {
      scene: '错误码 + 堆栈',
      mode: 'auto',
      text: '[UPSTREAM_TIMEOUT] SFTP gateway timed out after 30000ms\n  at SftpChannelGateway.deliver(SftpChannelGateway.java:142)\n  Caused by: java.net.SocketTimeoutException: Read timed out',
    },
    {
      scene: 'S3 路径中间省略',
      mode: 'auto',
      text: 's3://batch-prod-clearing/tenant-tb/2026-12-31/settlement/outbound/reconcile_statement_final_001.csv',
    },
    {
      scene: '2 行截断（clamp）',
      mode: 'clamp',
      text: '金融日终清算主链路：等待核心对账文件到达后依次执行导入校验、交易汇总加工、银企直连对账单导出及下游渠道派发；若任意核心分片失败将自动阻断放行并触发值班告警。',
    },
  ]

  const rowActionSamples = computed<RowAction[]>(() => [
    {
      key: 'detail',
      label: t('approvals.actionDetail'),
      primary: true,
      onClick: () => track('row-action:detail'),
    },
    {
      key: 'approve',
      label: t('approvals.actionApprove'),
      disabled: true,
      disabledReason: t('approvals.selfApprovalForbidden'),
      onClick: () => track('row-action:approve'),
    },
    {
      key: 'reject',
      label: t('approvals.actionReject'),
      danger: true,
      onClick: () => track('row-action:reject'),
    },
  ])

  const pickerOpen = ref(false)
  const selectedMobileType = ref('SELF_SERVICE')
  const mobilePickerOptions = computed<MobilePickerOption[]>(() => [
    {
      value: 'SELF_SERVICE',
      label: t('enum.approvalType.SELF_SERVICE'),
      description: 'SELF_SERVICE',
    },
    {
      value: 'JOB_RERUN',
      label: t('enum.approvalType.JOB_RERUN'),
      description: 'JOB_RERUN',
    },
    {
      value: 'CONFIG_RELEASE',
      label: t('enum.approvalType.CONFIG_RELEASE'),
      description: 'LONG_OPTION_VALUE_WITH_DESCRIPTION_FOR_ELLIPSIS_0000001',
    },
  ])
  const selectedMobileTypeLabel = computed(() => {
    const hit = mobilePickerOptions.value.find((item) => item.value === selectedMobileType.value)
    return hit?.label ?? selectedMobileType.value
  })

  function onSelectChange() {
    track('select:change')
  }
  function onMobilePickerSelect(value: string) {
    selectedMobileType.value = value
    track(`picker:select:${value}`)
  }
  function onMobilePickerSearch(keyword: string) {
    track(`picker:search:${keyword}`)
  }
  function onMobileSearch(keyword: string) {
    track(`mobile-search:${keyword}`)
  }
  function onPrimaryTabChange() {
    track('tabs:primary:change')
  }
  function onSubTabChange() {
    track('tabs:sub:change')
  }
  function onSegmentChange(value: string) {
    track(`segment:${value}`)
  }
  function onMobileTabSelect(value: string) {
    mobileTab.value = value
    track(`tabs:mobile:${value}`)
  }
</script>
