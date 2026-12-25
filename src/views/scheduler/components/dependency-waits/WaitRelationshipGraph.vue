<template>
  <div class="wait-graph" data-testid="wait-relationship-graph">
    <ListPageQueryBar
      :filter-busy="loading"
      :refresh-busy="loading"
      @search="load"
      @reset="resetFilters"
      @refresh="load"
    >
      <template v-if="$slots.leading" #leading>
        <slot name="leading" />
      </template>
      <el-form-item :label="t('dependencyWaits.waitType')">
        <el-select v-model="waitType" clearable class="query-w-160">
          <el-option :label="t('dependencyWaits.graph.allTypes')" value="" />
          <el-option
            v-for="kind in kinds"
            :key="kind"
            :value="kind"
            :label="t(`dependencyWaits.graph.types.${kind}`)"
          />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('dependencyWaits.status')">
        <el-select v-model="waitStatus" clearable class="query-w-140">
          <el-option :label="t('dependencyWaits.all')" value="" />
          <el-option
            v-for="status in statuses"
            :key="status"
            :value="status"
            :label="t(`dependencyWaits.states.${status}`)"
          />
        </el-select>
      </el-form-item>
      <el-form-item :label="t('dependencyWaits.fromDate')">
        <el-date-picker
          v-model="bizDateFrom"
          type="date"
          value-format="YYYY-MM-DD"
          class="query-w-150"
          :placeholder="t('dependencyWaits.fromDate')"
        />
      </el-form-item>
      <el-form-item :label="t('dependencyWaits.toDate')">
        <el-date-picker
          v-model="bizDateTo"
          type="date"
          value-format="YYYY-MM-DD"
          class="query-w-150"
          :placeholder="t('dependencyWaits.toDate')"
        />
      </el-form-item>
    </ListPageQueryBar>

    <div class="wait-graph__status-strip">
      <div class="wait-graph__status-left">
        <span role="status" class="wait-graph__count">
          {{
            loading
              ? t('dependencyWaits.graph.loading', { count: records.length })
              : t('dependencyWaits.graph.count', { count: records.length })
          }}
        </span>
        <div v-if="!loading && statusBreakdown.length" class="wait-graph__chips">
          <button
            v-for="entry in statusBreakdown"
            :key="entry.status"
            type="button"
            class="wait-graph__stat-chip"
            :class="[
              `is-${statusTagType(entry.status)}`,
              { 'is-selected': waitStatus === entry.status },
            ]"
            @click="filterByStatus(entry.status)"
          >
            <span>{{ stateLabel(entry.status) }}</span>
            <strong>{{ entry.count }}</strong>
          </button>
        </div>
      </div>
      <el-tooltip :content="t('dependencyWaits.graph.liveHint')" placement="top">
        <span class="wait-graph__live-icon" :aria-label="t('dependencyWaits.graph.liveHint')">
          <Info :size="14" aria-hidden="true" />
        </span>
      </el-tooltip>
    </div>

    <el-alert
      v-if="error"
      :title="t('dependencyWaits.graph.incomplete')"
      type="error"
      :closable="false"
      show-icon
    />

    <div
      v-if="!loading && !error && records.length && topology.tooLarge"
      class="wait-graph__oversized"
    >
      <el-alert
        :title="t('dependencyWaits.graph.topologyTooLarge')"
        type="warning"
        :closable="false"
        show-icon
      />
      <el-button
        v-if="waitStatus !== 'WAITING'"
        size="small"
        type="primary"
        plain
        @click="filterByStatus('WAITING')"
      >
        {{ t('dependencyWaits.states.WAITING') }}
      </el-button>
    </div>

    <section v-else-if="!loading && !error && records.length" class="wait-graph__card">
      <div class="wait-graph__card-head">
        <div class="wait-graph__card-title-group">
          <h3>{{ t('dependencyWaits.graph.topologyTitle') }}</h3>
          <span v-if="topology.nodes.length" class="wait-graph__badge">
            {{ topology.nodes.length }} / {{ topology.edges.length }}
          </span>
        </div>
        <el-tooltip :content="t('dependencyWaits.graph.topologyHint')" placement="top">
          <span class="wait-graph__live-icon" :aria-label="t('dependencyWaits.graph.topologyHint')">
            <Info :size="14" aria-hidden="true" />
          </span>
        </el-tooltip>
      </div>
      <div class="wait-graph__card-body">
        <el-alert
          v-if="topology.unresolved"
          class="wait-graph__inline-alert"
          :title="t('dependencyWaits.graph.topologyUnresolved', { count: topology.unresolved })"
          type="warning"
          :closable="false"
          show-icon
        />
        <WorkflowMiniDag
          v-if="topology.nodes.length"
          interactive
          auto-fit
          :mermaid-text="mermaidText"
          :max-height="460"
        />
        <p v-else class="wait-graph__summary">
          {{ t('dependencyWaits.graph.topologyUnavailable') }}
        </p>
      </div>
    </section>

    <section class="wait-graph__card wait-graph__card--details">
      <div v-if="records.length" class="wait-graph__card-head">
        <h3>{{ t('dependencyWaits.graph.detailsTitle') }}</h3>
        <span class="wait-graph__badge">{{ records.length }}</span>
      </div>
      <EmptyState
        v-if="!loading && !error && records.length === 0"
        :description="t('dependencyWaits.graph.empty')"
      />
      <ol v-else class="wait-graph__list" :aria-label="t('dependencyWaits.graph.title')">
        <li
          v-for="row in visibleRows"
          :key="`${row.item.waitType}:${row.item.id}`"
          class="wait-graph__record"
        >
          <div class="wait-graph__record-top">
            <div class="wait-graph__record-tags">
              <el-tag size="small" :type="statusTagType(row.item.waitStatus)">
                {{ stateLabel(row.item.waitStatus) }}
              </el-tag>
              <el-tag size="small" effect="plain">
                {{ t(`dependencyWaits.graph.types.${row.item.waitType}`) }}
              </el-tag>
              <span class="wait-graph__date-chip">{{ row.item.bizDate }}</span>
            </div>
            <span class="wait-graph__updated">
              {{ t('dependencyWaits.updatedAt', { time: fmtDatetime(row.item.updatedAt) }) }}
            </span>
          </div>
          <div class="wait-graph__record-main">
            <div class="wait-graph__relation">
              <div class="wait-graph__upstreams">
                <span
                  v-for="(code, index) in row.dependencies.codes"
                  :key="`${index}:${code}`"
                  class="wait-graph__node"
                  >{{ code }}</span
                >
                <span v-if="!row.dependencies.codes.length" class="wait-graph__empty-node">{{
                  row.item.waitType === 'CAPACITY_ADMISSION'
                    ? t('dependencyWaits.graph.capacity')
                    : t('dependencyWaits.graph.noDependency')
                }}</span>
              </div>
              <span
                v-if="row.dependencies.codes.length"
                class="wait-graph__arrow"
                :aria-label="t('dependencyWaits.graph.arrow')"
                >→</span
              >
              <strong class="wait-graph__subject">{{ row.item.subjectCode }}</strong>
            </div>
            <p v-if="row.item.reason" class="wait-graph__reason">
              {{ t('dependencyWaits.blockedReason') }}: <code>{{ row.item.reason }}</code>
            </p>
          </div>
          <p
            v-if="!row.item.dependencySnapshotValid || row.dependencies.unknown"
            class="wait-graph__unknown"
          >
            {{ t('dependencyWaits.graph.unknown') }}
          </p>
        </li>
      </ol>
    </section>
    <TablePagerBar
      v-model:page="page"
      v-model:page-size="pageSize"
      :total="records.length"
      @update:page-size="page = 1"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Info } from '@lucide/vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { listWaitRelationships, type WaitRelationship } from '@/api/dependencyWaits'
  import { fmtDatetime } from '@/utils/datetime'
  import WorkflowMiniDag from '@/components/workflow/WorkflowMiniDag.vue'
  import {
    buildWaitTopology,
    relationshipDependencies,
    waitTopologyMermaid,
  } from '../../waitRelationshipGraph'

  const props = defineProps<{ tenantId: string }>()
  const { t, te } = useI18n({ useScope: 'global' })
  const kinds: WaitRelationship['waitType'][] = [
    'CALENDAR',
    'JOB',
    'READINESS',
    'CAPACITY_ADMISSION',
  ]
  const waitType = ref<WaitRelationship['waitType'] | ''>('')
  const statuses = [
    'WAITING',
    'PENDING',
    'OPENED',
    'SKIPPED',
    'RELEASED',
    'CANCELLED',
    'TIMED_OUT',
    'RESUMED',
    'REJECTED',
  ] as const
  const waitStatus = ref('')
  const bizDateFrom = ref('')
  const bizDateTo = ref('')
  const records = ref<WaitRelationship[]>([])
  const page = ref(1)
  const pageSize = ref(15)
  const loading = ref(false)
  const error = ref(false)
  let controller: AbortController | undefined
  let sequence = 0

  const statusBreakdown = computed(() => {
    const counts = new Map<string, number>()
    for (const item of records.value) {
      counts.set(item.waitStatus, (counts.get(item.waitStatus) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([status, count]) => ({ status, count }))
  })

  const visibleRows = computed(() =>
    records.value
      .slice((page.value - 1) * pageSize.value, page.value * pageSize.value)
      .map((item) => ({
        item,
        dependencies: item.dependencySnapshotValid
          ? relationshipDependencies(item.waitType, item.dependencySnapshot)
          : { codes: [], unknown: true },
      })),
  )
  const topology = computed(() => buildWaitTopology(loading.value ? [] : records.value))
  const mermaidText = computed(() =>
    waitTopologyMermaid(topology.value, (node) => {
      const kind = t(`dependencyWaits.graph.types.${node.kind}`)
      const waits = node.waitCount
        ? ` · ${t('dependencyWaits.graph.nodeWaitCount', { count: node.waitCount })}`
        : ''
      const statuses = node.statuses.map(stateLabel)
      if (!node.waitCount || node.missingStatus)
        statuses.push(t('dependencyWaits.graph.statusUnavailable'))
      const state = t('dependencyWaits.graph.nodeStatuses', { statuses: statuses.join(', ') })
      return `${kind} · ${node.code} · ${node.date}${waits} · ${state}`
    }),
  )

  function stateLabel(status: string) {
    const key = `dependencyWaits.states.${status}`
    return te(key) ? t(key) : status
  }

  function statusTagType(status: string): 'warning' | 'success' | 'danger' | 'info' {
    switch (status) {
      case 'WAITING':
      case 'PENDING':
        return 'warning'
      case 'OPENED':
      case 'RELEASED':
      case 'RESUMED':
        return 'success'
      case 'TIMED_OUT':
      case 'REJECTED':
        return 'danger'
      default:
        return 'info'
    }
  }

  function filterByStatus(status: string) {
    waitStatus.value = waitStatus.value === status ? '' : status
    void load()
  }

  function resetFilters() {
    waitType.value = ''
    waitStatus.value = ''
    bizDateFrom.value = ''
    bizDateTo.value = ''
    void load()
  }

  async function load() {
    controller?.abort()
    controller = new AbortController()
    const current = ++sequence
    const tenantId = props.tenantId
    const kind = waitType.value
    const status = waitStatus.value
    const from = bizDateFrom.value
    const to = bizDateTo.value
    records.value = []
    page.value = 1
    error.value = false
    loading.value = true
    let cursorType: WaitRelationship['waitType'] | undefined
    let cursorId: string | undefined
    const seenCursors = new Set<string>()
    try {
      for (;;) {
        const result = await listWaitRelationships(
          {
            tenantId,
            waitType: kind || undefined,
            waitStatus: status || undefined,
            bizDateFrom: from || undefined,
            bizDateTo: to || undefined,
            cursorType,
            cursorId,
            pageSize: 100,
          },
          controller.signal,
        )
        if (current !== sequence) return
        records.value.push(...result.items)
        if (!result.hasMore) break
        if (
          !result.items.length ||
          !result.nextCursorType ||
          !result.nextCursorId ||
          (result.nextCursorType === cursorType && result.nextCursorId === cursorId)
        )
          throw new Error('Invalid wait relationship cursor')
        const nextCursor = JSON.stringify([result.nextCursorType, result.nextCursorId])
        if (seenCursors.has(nextCursor)) throw new Error('Repeated wait relationship cursor')
        seenCursors.add(nextCursor)
        cursorType = result.nextCursorType
        cursorId = result.nextCursorId
      }
    } catch {
      if (current === sequence) error.value = true
    } finally {
      if (current === sequence) loading.value = false
    }
  }
  watch(
    () => props.tenantId,
    () => void load(),
    { immediate: true },
  )
  onBeforeUnmount(() => {
    ++sequence
    controller?.abort()
  })
  defineExpose({ load })
</script>

<style scoped>
  .wait-graph {
    display: flex;
    flex-direction: column;
    gap: var(--page-block-gap);
  }

  .wait-graph :deep(.query-form) {
    margin-bottom: 0;
  }

  .wait-graph__toolbar {
    padding: 12px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm, 8px);
    background: var(--color-bg-subtle);
  }

  .wait-graph__form {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px 12px;
  }

  .wait-graph__form :deep(.el-form-item) {
    margin-right: 0;
    margin-bottom: 0;
  }

  .wait-graph__form :deep(.el-form-item__label) {
    padding-bottom: 4px;
    line-height: 1.2;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .wait-graph__filter {
    width: clamp(134px, 11.5vw, 164px);
    max-width: 100%;
  }

  .wait-graph__date {
    width: clamp(128px, 10.5vw, 152px);
    max-width: 100%;
  }

  .wait-graph__actions {
    margin-left: auto;
  }

  .wait-graph__actions :deep(.el-form-item__content) {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .wait-graph__status-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 2px 2px;
  }

  .wait-graph__status-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }

  .wait-graph__count {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .wait-graph__chips {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .wait-graph__stat-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.4;
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }

  .wait-graph__stat-chip strong {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .wait-graph__stat-chip:hover,
  .wait-graph__stat-chip.is-selected {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card));
    color: var(--color-primary-text);
  }

  .wait-graph__stat-chip:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .wait-graph__stat-chip.is-warning strong {
    color: var(--color-warning-text);
  }

  .wait-graph__stat-chip.is-success strong {
    color: var(--color-success-text);
  }

  .wait-graph__stat-chip.is-danger strong {
    color: var(--color-danger-text);
  }

  .wait-graph__live-note {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 440px;
    color: var(--color-text-tertiary);
    font-size: 12px;
  }

  .wait-graph__live-note-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wait-graph__card {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm, 8px);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .wait-graph__card--details {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }

  .wait-graph__card--details :deep(.empty-state) {
    flex: 1 1 auto;
    justify-content: center;
  }

  .wait-graph__card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .wait-graph__card-title-group {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .wait-graph__card-head h3 {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .wait-graph__card-hint {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .wait-graph__badge {
    display: inline-flex;
    align-items: center;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-secondary);
  }

  .wait-graph__card-body {
    padding: 12px 14px;
  }

  .wait-graph__card-body :deep(.mini-dag) {
    min-width: 0;
  }

  .wait-graph__oversized {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .wait-graph__oversized :deep(.el-alert) {
    flex: 1 1 320px;
  }

  .wait-graph__inline-alert {
    margin-bottom: 10px;
  }

  .wait-graph__summary,
  .wait-graph__unknown {
    color: var(--color-text-secondary);
    font-size: 12.5px;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .wait-graph__list {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .wait-graph__record {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 11px 14px;
    border-bottom: 1px solid var(--color-border-light);
    transition: background-color 0.14s ease;
  }

  .wait-graph__record:last-child {
    border-bottom: none;
  }

  .wait-graph__record:hover {
    background: var(--color-bg-subtle);
  }

  .wait-graph__record-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
  }

  .wait-graph__record-tags {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .wait-graph__date-chip {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .wait-graph__updated {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
  }

  .wait-graph__record-main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }

  .wait-graph__relation,
  .wait-graph__upstreams {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .wait-graph__node,
  .wait-graph__subject {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 6px;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.45;
    overflow-wrap: anywhere;
    max-width: 100%;
  }

  .wait-graph__node {
    border: 1px solid var(--color-border);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .wait-graph__subject {
    border: 1px solid color-mix(in srgb, var(--color-primary) 40%, transparent);
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card));
    color: var(--color-primary);
    font-weight: 600;
  }

  .wait-graph__empty-node {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .wait-graph__arrow {
    font-size: 13px;
    color: var(--color-text-tertiary);
  }

  .wait-graph__reason {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .wait-graph__reason code {
    padding: 1px 6px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    color: var(--color-warning);
    font-family: var(--font-mono);
    font-size: 11.5px;
  }

  .wait-graph__unknown {
    font-size: 12px;
    color: var(--color-warning);
  }

  .wait-graph__live-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-tertiary);
    cursor: help;
  }

  .wait-graph__pager {
    display: flex;
    justify-content: flex-end;
    padding: 10px 14px;
    border-top: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }
</style>
