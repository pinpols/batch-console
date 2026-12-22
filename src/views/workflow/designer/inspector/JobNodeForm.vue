<script setup lang="ts">
  /**
   * JOB 节点表单。
   *  - jobCode 下拉(useJobCodeOptions,失败可手输)
   *  - maxRetries / timeoutSeconds 数字输入
   *  - skipExpression 文本(粗校验:非空字符串)
   * 表单不立即保存,失焦写回 store(走 updateNode → 入 undo 栈)。
   */
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ChevronDown, ChevronRight } from '@lucide/vue'
  import { useDesignerStore, type InspectorDraftField } from '../store/useDesignerStore'
  import { useJobCodeOptions } from '@/composables/useJobCodeOptions'
  import { useJobDefinitionDependencies } from '@/composables/useJobDefinitionDependencies'
  import { useMetaWindowsQuery } from '@/composables/queries/useConsoleMeta'
  import { edgeTypeOf } from '../canvas/edgePresentation'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import type { DesignerNode } from '../types'
  import { useInspectorTextDraft } from './useInspectorTextDraft'
  import { createInspectorDraftFlush } from './inspectorDraftFlush'

  const props = defineProps<{ node: DesignerNode; readonly: boolean }>()
  const { t } = useI18n()
  const store = useDesignerStore()
  const { loading, options, load } = useJobCodeOptions()
  const jobDependencies = useJobDefinitionDependencies()
  const { data: windowOptions } = useMetaWindowsQuery()

  interface JobAttrs {
    jobCode?: string
    windowCode?: string
    maxRetries?: number
    timeoutSeconds?: number
    skipExpression?: string
  }

  function readAttrs(n: DesignerNode): JobAttrs {
    const a = (n.attrs ?? {}) as Record<string, unknown>
    return {
      jobCode: typeof a.jobCode === 'string' ? a.jobCode : '',
      windowCode: typeof a.windowCode === 'string' ? a.windowCode : '',
      maxRetries: typeof a.maxRetries === 'number' ? a.maxRetries : undefined,
      timeoutSeconds: typeof a.timeoutSeconds === 'number' ? a.timeoutSeconds : undefined,
      skipExpression: typeof a.skipExpression === 'string' ? a.skipExpression : '',
    }
  }

  const local = ref<JobAttrs>(readAttrs(props.node))
  const {
    value: localName,
    update: updateName,
    captureInput: captureName,
    isCurrent,
    scope,
    id,
  } = useInspectorTextDraft(
    'nodeName',
    () => props.node.id,
    () => props.node.nodeName,
    () => props.readonly,
  )
  const {
    value: localSkip,
    update: updateSkip,
    captureInput: captureSkip,
  } = useInspectorTextDraft(
    'nodeSkipExpression',
    () => props.node.id,
    () => readAttrs(props.node).skipExpression ?? '',
    () => props.readonly,
  )
  const linkedJobCode = computed(() => {
    const rawJobCode = String(props.node.attrs?.jobCode ?? '')
    return rawJobCode.trim()
  })
  const hasJobBinding = computed(() => linkedJobCode.value.length > 0)
  const currentFlowDependencies = computed(() => {
    const nodeById = new Map(store.nodes.map((node) => [node.id, node]))
    const connectedEdges = store.edges.filter(
      (edge) => edge.source === props.node.id || edge.target === props.node.id,
    )
    const dependencyCandidates = connectedEdges.map((edge) => {
      const incoming = edge.target === props.node.id
      const relatedNode = nodeById.get(incoming ? edge.source : edge.target)
      if (!relatedNode) return null
      return {
        id: relatedNode.id,
        direction: incoming ? 'incoming' : 'outgoing',
        label:
          relatedNode.nodeName === relatedNode.nodeCode
            ? relatedNode.nodeCode
            : `${relatedNode.nodeName} (${relatedNode.nodeCode})`,
        edgeType: edgeTypeOf(edge),
        enabled: edge.attrs?.enabled !== false,
      }
    })
    return dependencyCandidates.filter(
      (relation): relation is NonNullable<typeof relation> => relation !== null,
    )
  })
  const currentFlowIncoming = computed(() =>
    currentFlowDependencies.value.filter((relation) => relation.direction === 'incoming'),
  )
  const currentFlowOutgoing = computed(() =>
    currentFlowDependencies.value.filter((relation) => relation.direction === 'outgoing'),
  )
  const fieldErrors = computed(() => {
    const m = new Map<string, string>()
    for (const e of store.validationErrors) {
      if (e.nodeId === props.node.id && e.field) m.set(e.field, e.messageKey)
    }
    return m
  })

  function localizedFieldError(field: string): string | undefined {
    const messageKey = fieldErrors.value.get(field)
    return messageKey ? t(messageKey) : undefined
  }

  watch(
    () => [props.node.id, props.node.nodeName, JSON.stringify(props.node.attrs ?? {})],
    () => {
      local.value = readAttrs(props.node)
      for (const [field, key] of [
        ['nodeMaxRetries', 'maxRetries'],
        ['nodeTimeoutSeconds', 'timeoutSeconds'],
      ] as const) {
        const draft = store.getInspectorDraft(field, props.node.id)
        if (draft && /^\d+$/.test(draft.value)) local.value[key] = Number(draft.value)
      }
    },
    { immediate: true },
  )

  watch(
    () => store.meta.tenantId,
    (tenantId) => {
      if (tenantId) void load(tenantId)
    },
    { immediate: true },
  )

  watch(
    [() => store.meta.tenantId, linkedJobCode],
    ([tenantId, jobCode]) => {
      void jobDependencies.load(tenantId, jobCode)
    },
    { immediate: true },
  )

  function loadDependentPage(page: number) {
    void jobDependencies.loadDownstreamPage(store.meta.tenantId, linkedJobCode.value, page)
  }

  function retryDependencies() {
    void jobDependencies.load(
      store.meta.tenantId,
      linkedJobCode.value,
      jobDependencies.downstreamPage.value,
    )
  }

  function writeAttr(field: keyof JobAttrs, raw: unknown) {
    if (!isCurrent() || props.readonly || !store.editable) return
    // 数字字段空 → undefined(避免落 0 覆盖 default)
    let v: unknown = raw
    if (field === 'maxRetries' || field === 'timeoutSeconds') {
      v = raw === '' || raw == null ? undefined : Number(raw)
    }
    const draftField =
      field === 'maxRetries'
        ? 'nodeMaxRetries'
        : field === 'timeoutSeconds'
          ? 'nodeTimeoutSeconds'
          : null
    const draft = draftField && store.getInspectorDraft(draftField, props.node.id)
    if (draft && !store.validInspectorDraft(draft)) return
    const prevAttrs = (props.node.attrs ?? {}) as Record<string, unknown>
    if (prevAttrs[field] !== v) store.updateNode(props.node.id, { attrs: { [field]: v } })
    if (draftField) store.setInspectorDraft(draftField, props.node.id, v == null ? '' : String(v))
  }

  function captureNumber(field: InspectorDraftField, event: Event) {
    const target = event.target
    if (isCurrent() && !props.readonly && target instanceof HTMLInputElement) {
      store.setInspectorDraft(field, id, target.value, scope)
    }
  }

  function hasDraft() {
    return store.inspectorDrafts.some(
      (draft) => draft.elementId === props.node.id && draft.field !== 'edgeCondition',
    )
  }

  const flushDraft = createInspectorDraftFlush({
    isCurrent,
    readonly: () => props.readonly,
    hasDraft,
    apply: () => store.applyInspectorDrafts(props.node.id),
  })
  defineExpose({ hasDraft, flushDraft })

  const hasExecutionPolicy = computed(() =>
    Boolean(
      local.value.windowCode ||
      local.value.maxRetries !== undefined ||
      local.value.timeoutSeconds !== undefined ||
      localSkip.value.trim(),
    ),
  )
  const policyOpen = ref(hasExecutionPolicy.value)
</script>

<template>
  <el-form class="job-inspector" label-position="top" size="small">
    <el-form-item
      :label="t('workflowDesignerMvp.field.nodeName')"
      :error="
        Array.from(localName).length > 256
          ? t('workflowDesignerMvp.validation.nodeNameTooLong')
          : undefined
      "
      @input.capture="captureName"
    >
      <el-input
        :model-value="localName"
        :readonly="props.readonly"
        @update:model-value="updateName"
        @blur="flushDraft"
      />
    </el-form-item>
    <el-form-item
      :label="t('workflowDesignerMvp.field.jobCode')"
      :error="localizedFieldError('jobCode')"
      required
    >
      <el-select
        v-model="local.jobCode"
        filterable
        allow-create
        default-first-option
        :loading="loading"
        :disabled="props.readonly"
        :placeholder="t('workflowDesignerMvp.field.jobCodePlaceholder')"
        @change="writeAttr('jobCode', $event)"
      >
        <el-option v-for="c in options" :key="c" :label="c" :value="c" />
      </el-select>
    </el-form-item>

    <!-- 低频执行策略折叠区：批次窗口、重试/超时（两列并排）、跳过条件 -->
    <section class="job-inspector__section">
      <button
        type="button"
        class="job-inspector__section-toggle"
        :aria-expanded="policyOpen"
        @click="policyOpen = !policyOpen"
      >
        <span class="job-inspector__section-title">
          <ChevronDown v-if="policyOpen" :size="14" aria-hidden="true" />
          <ChevronRight v-else :size="14" aria-hidden="true" />
          <span>{{ t('workflowDesignerMvp.sectionExecutionPolicy') }}</span>
        </span>
        <span v-if="hasExecutionPolicy" class="job-inspector__section-dot" aria-hidden="true" />
      </button>
      <div v-show="policyOpen" class="job-inspector__section-body">
        <el-form-item :label="t('workflowDesignerMvp.field.windowCode')">
          <el-select
            v-model="local.windowCode"
            clearable
            filterable
            :disabled="props.readonly"
            :placeholder="t('workflowDesignerMvp.field.windowCodePlaceholder')"
            @change="writeAttr('windowCode', $event)"
          >
            <el-option
              v-for="window in windowOptions ?? []"
              :key="window.value"
              :label="window.label ?? window.value"
              :value="window.value"
            />
          </el-select>
        </el-form-item>
        <div class="job-inspector__two-col">
          <el-form-item
            :label="t('workflowDesignerMvp.field.maxRetries')"
            @input.capture="captureNumber('nodeMaxRetries', $event)"
          >
            <el-input-number
              v-model="local.maxRetries"
              :min="0"
              :max="10"
              :disabled="props.readonly"
              controls-position="right"
              class="job-inspector__num"
              @change="writeAttr('maxRetries', $event)"
            />
          </el-form-item>
          <el-form-item
            :label="t('workflowDesignerMvp.field.timeoutSeconds')"
            @input.capture="captureNumber('nodeTimeoutSeconds', $event)"
          >
            <el-input-number
              v-model="local.timeoutSeconds"
              :min="0"
              :disabled="props.readonly"
              controls-position="right"
              class="job-inspector__num"
              @change="writeAttr('timeoutSeconds', $event)"
            />
          </el-form-item>
        </div>
        <el-form-item
          :label="t('workflowDesignerMvp.field.skipExpression')"
          @input.capture="captureSkip"
        >
          <el-input
            :model-value="localSkip"
            :readonly="props.readonly"
            :placeholder="t('workflowDesignerMvp.field.skipExpressionPlaceholder')"
            @update:model-value="updateSkip"
            @blur="flushDraft"
          />
        </el-form-item>
      </div>
    </section>

    <section class="job-dependencies" :aria-label="t('workflowDesignerMvp.jobDependencies.title')">
      <h4>{{ t('workflowDesignerMvp.jobDependencies.title') }}</h4>
      <div class="job-dependencies__group">
        <div class="job-dependencies__heading">
          {{ t('workflowDesignerMvp.jobDependencies.workflowTitle') }}
        </div>
        <div class="job-dependencies__columns">
          <div>
            <span class="job-dependencies__label">
              {{ t('workflowDesignerMvp.jobDependencies.workflowUpstream') }}
            </span>
            <div v-if="currentFlowIncoming.length" class="job-dependencies__items">
              <div
                v-for="relation in currentFlowIncoming"
                :key="relation.id"
                class="job-dependencies__item"
              >
                <span>{{ relation.label }}</span>
                <el-tag size="small" :type="relation.enabled ? 'success' : 'info'">
                  {{ t(`enum.edgeType.${relation.edgeType}`) }}
                </el-tag>
              </div>
            </div>
            <span v-else class="job-dependencies__empty">
              {{ t('workflowDesignerMvp.jobDependencies.noWorkflowUpstream') }}
            </span>
          </div>
          <div>
            <span class="job-dependencies__label">
              {{ t('workflowDesignerMvp.jobDependencies.workflowDownstream') }}
            </span>
            <div v-if="currentFlowOutgoing.length" class="job-dependencies__items">
              <div
                v-for="relation in currentFlowOutgoing"
                :key="relation.id"
                class="job-dependencies__item"
              >
                <span>{{ relation.label }}</span>
                <el-tag size="small" :type="relation.enabled ? 'success' : 'info'">
                  {{ t(`enum.edgeType.${relation.edgeType}`) }}
                </el-tag>
              </div>
            </div>
            <span v-else class="job-dependencies__empty">
              {{ t('workflowDesignerMvp.jobDependencies.noWorkflowDownstream') }}
            </span>
          </div>
        </div>
      </div>

      <div class="job-dependencies__group">
        <div class="job-dependencies__heading">
          {{ t('workflowDesignerMvp.jobDependencies.definitionTitle') }}
          <el-tag size="small" type="info">{{ t('workflowDesignerMvp.readonlyTag') }}</el-tag>
        </div>
        <el-skeleton v-if="jobDependencies.loading.value" :rows="2" animated />
        <span v-else-if="!hasJobBinding" class="job-dependencies__empty">
          {{ t('workflowDesignerMvp.jobDependencies.selectJob') }}
        </span>
        <template v-else-if="!jobDependencies.loading.value">
          <div v-if="jobDependencies.hasError.value" class="job-dependencies__error">
            <el-alert
              :title="t('workflowDesignerMvp.jobDependencies.loadError')"
              type="warning"
              :closable="false"
              show-icon
            />
            <el-button text type="primary" @click="retryDependencies">
              {{ t('common.retry') }}
            </el-button>
          </div>
          <el-alert
            v-if="!jobDependencies.definition.value && !jobDependencies.hasError.value"
            :title="t('workflowDesignerMvp.jobDependencies.definitionMissing')"
            type="info"
            :closable="false"
            show-icon
          />
          <div class="job-dependencies__label">
            {{ t('workflowDesignerMvp.jobDependencies.definitionUpstream') }}
          </div>
          <div class="job-dependencies__definition-row">
            <template v-if="jobDependencies.definition.value?.dependsOnJobCode">
              <span class="job-dependencies__code">
                {{
                  jobDependencies.upstream.value?.jobName ||
                  jobDependencies.definition.value.dependsOnJobCode
                }}
              </span>
              <span class="job-dependencies__code-detail">
                {{ jobDependencies.definition.value.dependsOnJobCode }}
              </span>
            </template>
            <span v-else-if="jobDependencies.definition.value" class="job-dependencies__empty">
              {{ t('workflowDesignerMvp.jobDependencies.noDefinitionUpstream') }}
            </span>
            <span v-else class="job-dependencies__empty">{{ linkedJobCode }}</span>
          </div>
          <div class="job-dependencies__label">
            {{
              t('workflowDesignerMvp.jobDependencies.definitionDownstream', {
                count: jobDependencies.downstreamTotal.value,
              })
            }}
          </div>
          <div
            v-if="jobDependencies.downstream.value.length"
            v-loading="jobDependencies.downstreamLoading.value"
            class="job-dependencies__items"
          >
            <div
              v-for="dependent in jobDependencies.downstream.value"
              :key="dependent.id"
              class="job-dependencies__item"
            >
              <span>{{ dependent.jobName || dependent.jobCode }}</span>
              <span class="job-dependencies__code-detail">{{ dependent.jobCode }}</span>
              <el-tag size="small" :type="dependent.enabled ? 'success' : 'info'">
                {{ dependent.enabled ? t('common.enabled') : t('common.disabled') }}
              </el-tag>
            </div>
            <TablePagerBar
              v-if="jobDependencies.downstreamTotal.value > jobDependencies.pageSize"
              layout="prev, pager, next"
              :page="jobDependencies.downstreamPage.value"
              :page-size="jobDependencies.pageSize"
              :page-sizes="[jobDependencies.pageSize]"
              :total="jobDependencies.downstreamTotal.value"
              :disabled="jobDependencies.downstreamLoading.value"
              @update:page="loadDependentPage"
            />
          </div>
          <span v-else-if="!jobDependencies.hasError.value" class="job-dependencies__empty">
            {{ t('workflowDesignerMvp.jobDependencies.noDefinitionDownstream') }}
          </span>
        </template>
      </div>
    </section>
  </el-form>
</template>

<style scoped>
  .job-inspector__section {
    margin-bottom: 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--color-bg-subtle) 72%, transparent);
    overflow: hidden;
  }
  .job-inspector__section-toggle {
    width: 100%;
    padding: 9px 12px;
    border: none;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .job-inspector__section-toggle:hover {
    background: var(--color-bg-hover);
  }
  .job-inspector__section-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .job-inspector__section-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
  }
  .job-inspector__section-body {
    padding: 10px 12px 12px;
    border-top: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 86%, transparent);
  }
  .job-inspector__two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .job-inspector__num {
    width: 100%;
  }
  .job-dependencies {
    display: grid;
    gap: 10px;
    border-top: 1px solid var(--color-border-light);
    padding-top: 12px;
  }
  .job-dependencies h4 {
    margin: 0;
    color: var(--color-text-primary);
    font-size: 13px;
  }
  .job-dependencies__group {
    display: grid;
    gap: 9px;
    padding: 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle, var(--color-bg-page));
  }
  .job-dependencies__error {
    display: grid;
    justify-items: start;
    gap: 4px;
  }
  .job-dependencies__heading,
  .job-dependencies__item,
  .job-dependencies__definition-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }
  .job-dependencies__heading {
    color: var(--color-text-primary);
    font-size: 12px;
    font-weight: 600;
  }
  .job-dependencies__columns {
    display: grid;
    gap: 10px;
  }
  .job-dependencies__label {
    display: block;
    margin-bottom: 5px;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }
  .job-dependencies__items {
    display: grid;
    gap: 6px;
  }
  .job-dependencies__item {
    color: var(--color-text-primary);
    font-size: 12px;
  }
  .job-dependencies__item > span:first-child {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    white-space: normal;
  }
  .job-dependencies__empty,
  .job-dependencies__code-detail {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
  }
  .job-dependencies__definition-row {
    justify-content: flex-start;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .job-dependencies__code {
    color: var(--color-text-primary);
    font-size: 12px;
    font-weight: 600;
  }
  .job-dependencies :deep(.el-pagination) {
    justify-content: flex-end;
    margin-top: 4px;
  }
</style>
