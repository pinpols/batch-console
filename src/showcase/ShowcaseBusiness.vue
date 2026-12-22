<template>
  <section class="showcase-section" id="business" data-testid="showcase-business">
    <h2>业务组合场景</h2>
    <p class="showcase-hint">
      场景标识与 ⑥
      视觉回归一致；固定夹具、无真实写请求、无真实业务数据。点击“重试”等操作仅演示交互与事件计数。
    </p>
    <div class="showcase-scenario-grid">
      <article
        class="showcase-card"
        data-scenario="approval-actions"
        data-testid="scenario-approval-actions"
      >
        <h3 class="showcase-card-title">
          审批操作列
          <span class="showcase-state-tag">approval-actions</span>
        </h3>
        <div class="showcase-table-wrap">
          <table class="showcase-table">
            <thead>
              <tr>
                <th>审批单</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in approvalRows"
                :key="row.no"
                :data-row-state="row.state"
                :data-testid="`approval-row-${row.state}`"
              >
                <td class="showcase-code">{{ row.no }}</td>
                <td>
                  <StatusTag :value="row.status" category="approval" />
                </td>
                <td>
                  <RowActions :actions="row.actions" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <span class="showcase-disabled-note">
          本人待审「通过」禁用并带原因；只读行禁用通过/拒绝，仅保留查看详情。
        </span>
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          :title="t('approvals.batchApprovePartialTitle')"
        >
          <div class="showcase-stack">
            <span>{{ t('approvals.batchApprovePartialSummary', { ok: 2, fail: 1 }) }}</span>
            <span class="showcase-code">APR-OTHER-0002 · HTTP 503（固定失败样例）</span>
            <div class="showcase-row">
              <el-button
                size="small"
                plain
                type="primary"
                data-testid="approval-retry"
                @click="retryPartial('approval', 'approval:retry-partial')"
              >
                {{ t('common.retry') }}
              </el-button>
              <span v-if="retryCounts.approval" class="showcase-muted">
                已触发 {{ retryCounts.approval }} 次（仅演示）
              </span>
            </div>
          </div>
        </el-alert>
      </article>

      <article
        class="showcase-card"
        data-scenario="approval-query-bar"
        data-testid="scenario-approval-query-bar"
      >
        <h3 class="showcase-card-title">
          审批查询栏
          <span class="showcase-state-tag">approval-query-bar</span>
        </h3>
        <ListPageQueryBar
          :filter-busy="queryBusy"
          :refresh-busy="queryRefreshBusy"
          @search="onQuerySearch"
          @reset="onQueryReset"
          @refresh="onQueryRefresh"
        >
          <el-form-item :label="t('approvals.statusLabel')">
            <StatusSegment
              v-model="queryStatus"
              :items="statusItems"
              :aria-label="t('approvals.statusLabel')"
              role-mode="tablist"
              @update:model-value="onQueryStatusChange"
            />
          </el-form-item>
          <el-form-item :label="t('approvals.typeLabel')">
            <MetaSelect
              v-model="queryType"
              enum-key="approvalType"
              :options="approvalTypeOptions"
              clearable
              filterable
              :placeholder="t('approvals.typePlaceholder')"
              @change="track('query:type:change')"
            />
          </el-form-item>
          <el-form-item :label="t('approvals.keywordLabel')">
            <el-input
              v-model="queryKeyword"
              clearable
              :placeholder="t('approvals.keywordPlaceholder')"
              @input="track('query:keyword:input')"
            />
          </el-form-item>
        </ListPageQueryBar>
        <div class="showcase-row">
          <el-button size="small" data-testid="query-busy-toggle" @click="toggleQueryBusy">
            {{ queryBusy ? 'loading: on' : 'loading: off' }}
          </el-button>
          <span class="showcase-muted" data-testid="query-state">
            {{ t('approvals.statusLabel') }}={{ queryStatus || 'ALL' }} ·
            {{ t('approvals.typeLabel') }}={{ queryType || '—' }} ·
            {{ t('approvals.keywordLabel') }}={{ queryKeyword || '—' }}
          </span>
        </div>
      </article>

      <article
        class="showcase-card"
        data-scenario="job-progress-bars"
        data-testid="scenario-job-progress-bars"
      >
        <h3 class="showcase-card-title">
          作业进度条
          <span class="showcase-state-tag">job-progress-bars</span>
        </h3>
        <div class="showcase-stack">
          <div data-testid="progress-partition">
            <span>
              {{ t('jobProgress.PARTITION') }} ·
              {{ t('jobProgress.counts', { closed: 2, total: 4, success: 1, created: 4 }) }}
            </span>
            <el-progress :percentage="50" :aria-label="t('jobProgress.PARTITION')" />
            <span class="showcase-muted">
              {{
                t('jobProgress.stateCount', { status: t('enum.instanceStatus.SUCCESS'), count: 1 })
              }}
              ·
              {{
                t('jobProgress.stateCount', { status: t('enum.instanceStatus.FAILED'), count: 1 })
              }}
              ·
              {{
                t('jobProgress.stateCount', { status: t('enum.instanceStatus.RUNNING'), count: 1 })
              }}
              ·
              {{
                t('jobProgress.stateCount', { status: t('enum.instanceStatus.WAITING'), count: 1 })
              }}
            </span>
          </div>
          <div data-testid="progress-task">
            <span>
              {{ t('jobProgress.TASK') }} ·
              {{ t('jobProgress.counts', { closed: 2, total: 3, success: 2, created: 3 }) }}
            </span>
            <el-progress :percentage="67" :aria-label="t('jobProgress.TASK')" />
            <span class="showcase-muted">
              {{
                t('jobProgress.stateCount', { status: t('enum.instanceStatus.SUCCESS'), count: 2 })
              }}
              ·
              {{
                t('jobProgress.stateCount', { status: t('enum.instanceStatus.RUNNING'), count: 1 })
              }}
            </span>
          </div>
          <LiveStatusBadge status="live" :last-refreshed-at="refreshTime" />
        </div>
        <el-alert
          type="warning"
          :closable="false"
          show-icon
          :title="t('workflowProgress.unavailable')"
        >
          <div class="showcase-row">
            <el-button
              size="small"
              plain
              type="primary"
              data-testid="progress-retry"
              @click="retryPartial('progress', 'progress:retry')"
            >
              {{ t('common.retry') }}
            </el-button>
            <span v-if="retryCounts.progress" class="showcase-muted">
              已触发 {{ retryCounts.progress }} 次（仅演示）
            </span>
          </div>
        </el-alert>
      </article>

      <article
        class="showcase-card"
        data-scenario="danger-confirm-revoke-api-key"
        data-testid="scenario-danger-confirm"
      >
        <h3 class="showcase-card-title">
          危险确认
          <span class="showcase-state-tag">danger-confirm-revoke-api-key</span>
        </h3>
        <p class="showcase-hint">
          {{ t('apiKeyList.revokeConsequence') }}
        </p>
        <div class="showcase-row">
          <el-button type="danger" plain data-testid="danger-open" @click="openDangerConfirm">
            {{ t('apiKeyList.actionRevoke') }} ops-service-key-1
          </el-button>
          <span class="showcase-muted">仅打开确认框并计数，不调用吊销接口</span>
        </div>
        <span class="showcase-muted" data-testid="danger-result">{{ dangerResult }}</span>
      </article>

      <article
        class="showcase-card"
        data-scenario="mobile-approvals-wallet-stack"
        data-testid="scenario-mobile-wallet"
      >
        <h3 class="showcase-card-title">
          手机审批叠卡
          <span class="showcase-state-tag">mobile-approvals-wallet-stack</span>
        </h3>
        <div class="showcase-mobile-stage">
          <div class="mobile-layout">
            <ShowcaseMobileWallet @track="track" />
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed, reactive, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import ShowcaseMobileWallet from './ShowcaseMobileWallet.vue'

  const emit = defineEmits<{ track: [name: string] }>()
  const { t } = useI18n({ useScope: 'global' })
  const refreshTime = Date.now() - 3000

  function track(name: string) {
    emit('track', name)
  }

  const approvalTypeOptions = [
    { value: 'SELF_SERVICE', label: 'SELF_SERVICE' },
    { value: 'CONFIG_RELEASE', label: 'CONFIG_RELEASE' },
    { value: 'JOB_RERUN', label: 'JOB_RERUN' },
  ]
  const queryStatus = ref('PENDING')
  const queryType = ref('SELF_SERVICE')
  const queryKeyword = ref('APR-2026')
  const queryBusy = ref(false)
  const queryRefreshBusy = ref(false)
  const statusItems = computed<StatusSegmentItem[]>(() => [
    { value: 'PENDING', label: t('enum.approvalStatus.PENDING'), tone: 'warning', count: 3 },
    { value: 'APPROVED', label: t('enum.approvalStatus.APPROVED'), tone: 'success', count: 2 },
    { value: 'REJECTED', label: t('enum.approvalStatus.REJECTED'), tone: 'danger', count: 1 },
  ])
  const retryCounts = reactive({ approval: 0, progress: 0 })
  const dangerResult = ref('尚未打开确认框')

  function actionRowActions(state: string): RowAction[] {
    const isPending = state === 'self-pending' || state === 'other-pending'
    const readonly = state === 'readonly'
    return [
      {
        key: 'detail',
        label: t('approvals.actionDetail'),
        primary: true,
        onClick: () => track(`approval-action:${state}:detail`),
      },
      {
        key: 'approve',
        label: t('approvals.actionApprove'),
        disabled: !isPending || state === 'self-pending' || readonly,
        disabledReason: state === 'self-pending' ? t('approvals.selfApprovalForbidden') : undefined,
        onClick: () => track(`approval-action:${state}:approve`),
      },
      {
        key: 'reject',
        label: t('approvals.actionReject'),
        danger: true,
        divided: true,
        disabled: !isPending || readonly,
        onClick: () => track(`approval-action:${state}:reject`),
      },
    ]
  }

  const approvalRows = computed(() => [
    {
      no: 'APR-SELF-0001',
      state: 'self-pending',
      status: 'PENDING',
      actions: actionRowActions('self-pending'),
    },
    {
      no: 'APR-OTHER-0002',
      state: 'other-pending',
      status: 'PENDING',
      actions: actionRowActions('other-pending'),
    },
    {
      no: 'APR-OTHER-0003',
      state: 'approved',
      status: 'APPROVED',
      actions: actionRowActions('approved'),
    },
    {
      no: 'APR-RO-0004',
      state: 'readonly',
      status: 'PENDING',
      actions: actionRowActions('readonly'),
    },
  ])

  function onQuerySearch() {
    track('query:search')
  }
  function onQueryReset() {
    queryStatus.value = ''
    queryType.value = ''
    queryKeyword.value = ''
    track('query:reset')
  }
  function onQueryRefresh() {
    track('query:refresh')
  }
  function onQueryStatusChange(value: string) {
    track(`query:status:${value}`)
  }
  function toggleQueryBusy() {
    // 一次切换同时演示筛选遮罩与刷新按钮 loading，避免 refresh-busy 绑定永远为 false。
    queryBusy.value = !queryBusy.value
    queryRefreshBusy.value = queryBusy.value
    track(`query:busy:${queryBusy.value ? 'on' : 'off'}`)
  }
  function retryPartial(target: 'approval' | 'progress', eventName: string) {
    retryCounts[target] += 1
    track(eventName)
  }

  async function openDangerConfirm() {
    track('danger:open')
    dangerResult.value = '确认框已打开（等待选择）'
    try {
      await confirmDanger({
        verb: t('apiKeyList.actionRevoke'),
        target: t('apiKeyList.revokeTarget', { name: 'ops-service-key-1' }),
        consequence: t('apiKeyList.revokeConsequence'),
        irreversible: true,
      })
      dangerResult.value = '演示确认：未发送任何写请求'
      track('danger:confirmed')
    } catch {
      dangerResult.value = '演示取消：未发送任何写请求'
      track('danger:cancel')
    }
  }
</script>
