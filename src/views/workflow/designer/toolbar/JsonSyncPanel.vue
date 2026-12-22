<script setup lang="ts">
  /**
   * JSON 同步面板 — designer 底部可折叠 textarea(workflowDesignerJson namespace)。
   *
   * 双向绑定:
   * - 画布 → JSON:watch store.snapshot deep,经 graphToDefinition + JSON.stringify 注入 textarea
   *   用 `syncingFromStore` flag 防触发"JSON → 画布"路径
   * - JSON → 画布:textarea blur 或 input 防抖 500ms → JSON.parse + definitionToGraph
   *   用 `manualEdit` flag 标识"用户手改中",此期间忽略 store 推回避免双循环
   *
   * parse 失败:错误信息红色显示,不破坏画布(不调 store.reset)。
   * 应用成功清除撤销历史，但保留保存基线以正确提示未保存修改。
   *
   * 折叠态由父组件通过 v-model:collapsed 控制;面板渲染始终存在以保留 watch 链路。
   */
  import { computed, nextTick, ref, watch, onBeforeUnmount } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { Check, Copy, X } from '@lucide/vue'
  import { useDesignerStore } from '../store/useDesignerStore'
  import { writeClipboardText } from '@/utils/clipboard'
  import { graphToDefinition } from '../codec/graphToDefinition'
  import { definitionToGraph } from '../codec/definitionToGraph'
  import { exportMermaid } from '../codec/mermaidExporter'
  import type { WorkflowDefinitionJson } from '../types'
  import { parseJsonSafe } from '@/utils/safeJson'

  const props = withDefaults(
    defineProps<{
      collapsed?: boolean
      readonly?: boolean
    }>(),
    { collapsed: true, readonly: false },
  )
  const emit = defineEmits<{
    (e: 'update:collapsed', v: boolean): void
  }>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const scope = store.inspectorScope
  const isCurrent = () => store.inspectorScope === scope

  const jsonText = ref('')
  const parseError = ref<string | null>(null)
  // 防双向循环:store → JSON 推送时置 true;JSON 应用回 store 时置 true
  const syncingFromStore = ref(false)
  const applyingToStore = ref(false)
  // 标记 textarea 正在被用户手改(input 触发),抑制 store → JSON 覆盖
  const manualEdit = ref(false)
  const composing = ref(false)
  const inputRevision = ref(0)
  const draftBaseline = ref<string | null>(null)
  let compositionGeneration = 0
  const hasConflict = computed(() => {
    if (!manualEdit.value || draftBaseline.value === null) return false
    return (
      store.inspectorDrafts.length > 0 || JSON.stringify(store.snapshot) !== draftBaseline.value
    )
  })

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  const DEBOUNCE_MS = 500

  function formatJson(def: WorkflowDefinitionJson): string {
    return JSON.stringify(def, null, 2)
  }

  // 初始化 + 画布变更 → JSON
  watch(
    () => store.snapshot,
    (snap) => {
      if (applyingToStore.value) return
      if (manualEdit.value) return
      syncingFromStore.value = true
      try {
        const definition = graphToDefinition(snap)
        jsonText.value = formatJson(definition)
        parseError.value = null
      } finally {
        // 微任务后清 flag,避免本轮 textarea v-model 反向触发
        queueMicrotask(() => {
          syncingFromStore.value = false
        })
      }
    },
    { deep: true, immediate: true },
  )

  function tryApplyToStore(raw: string) {
    if (!isCurrent() || props.readonly || !store.editable) return false
    let parsed: unknown
    try {
      parsed = parseJsonSafe(raw)
    } catch (e) {
      parseError.value = (e as Error).message ?? 'parse error'
      return false
    }
    const parsedIsObject = Boolean(parsed) && typeof parsed === 'object'
    const parsedShape = parsed as { nodes?: unknown; edges?: unknown }
    const hasNodeArray = parsedIsObject && Array.isArray(parsedShape.nodes)
    const hasRequiredArrays = hasNodeArray && Array.isArray(parsedShape.edges)
    if (!hasRequiredArrays) {
      parseError.value = t('workflowDesignerJson.parseShapeError')
      return false
    }
    parseError.value = null
    if (JSON.stringify(parsed) === JSON.stringify(graphToDefinition(store.snapshot))) {
      manualEdit.value = false
      draftBaseline.value = null
      return true
    }
    applyingToStore.value = true
    try {
      const graph = definitionToGraph(parsed as WorkflowDefinitionJson)
      if (!store.replaceGraphFromJson(graph)) {
        parseError.value = t('workflowDesignerMvp.drafts.resolveBeforeJson')
        return false
      }
      manualEdit.value = false
      draftBaseline.value = null
      return true
    } catch (error) {
      parseError.value = (error as Error).message ?? 'unsupported workflow definition'
      return false
    } finally {
      queueMicrotask(() => {
        applyingToStore.value = false
      })
    }
  }

  function onTextInput(value: string) {
    if (!isCurrent() || syncingFromStore.value) return
    if (!manualEdit.value) draftBaseline.value = JSON.stringify(store.snapshot)
    manualEdit.value = true
    jsonText.value = value
    if (debounceTimer) clearTimeout(debounceTimer)
    if (composing.value) return
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      flushDraft()
    }, DEBOUNCE_MS)
  }

  function onBlur() {
    if (syncingFromStore.value || !manualEdit.value || composing.value) return
    if (debounceTimer) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
    flushDraft()
  }

  function flushDraft(): boolean {
    if (!isCurrent() || composing.value) return false
    if (!manualEdit.value) return true
    if (hasConflict.value) return false
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
    return tryApplyToStore(jsonText.value)
  }

  function hasDraft(): boolean {
    return manualEdit.value || composing.value
  }

  function getDraftState(): string {
    return JSON.stringify([manualEdit.value, composing.value, jsonText.value, inputRevision.value])
  }

  function onNativeInput() {
    inputRevision.value += 1
  }

  function discardDraft() {
    compositionGeneration += 1
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
    manualEdit.value = false
    draftBaseline.value = null
    composing.value = false
    parseError.value = null
  }

  function onCompositionStart() {
    if (!isCurrent()) return
    compositionGeneration += 1
    composing.value = true
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
  }

  function onCompositionEnd() {
    const generation = compositionGeneration
    // Element Plus 在 compositionend 后的 nextTick 才将最终文字同步到 model。
    void nextTick()
      .then(() => nextTick())
      .then(() => {
        if (!isCurrent() || generation !== compositionGeneration) return
        composing.value = false
        if (manualEdit.value) {
          debounceTimer = setTimeout(() => {
            debounceTimer = null
            flushDraft()
          }, DEBOUNCE_MS)
        }
      })
  }

  function keepCanvas() {
    if (composing.value) return
    discardDraft()
    jsonText.value = formatJson(graphToDefinition(store.snapshot))
  }

  async function applyJsonDespiteConflict() {
    if (!isCurrent() || composing.value || props.readonly || !store.editable) return
    if (store.inspectorDrafts.length) {
      ElMessage.warning(t('workflowDesignerMvp.drafts.resolveBeforeJson'))
      return
    }
    const confirmedSnapshot = JSON.stringify(store.snapshot)
    try {
      await ElMessageBox.confirm(t('workflowDesignerJson.confirmOverwrite'), undefined, {
        type: 'warning',
      })
    } catch {
      return
    }
    if (!isCurrent() || composing.value || props.readonly || !store.editable || !manualEdit.value)
      return
    if (JSON.stringify(store.snapshot) !== confirmedSnapshot) {
      ElMessage.warning(t('workflowDesignerJson.conflictChanged'))
      return
    }
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
    tryApplyToStore(jsonText.value)
  }

  const activeTab = ref<'json' | 'mermaid'>('json')
  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  const mermaidText = computed(() => exportMermaid(store.snapshot))

  async function copyActiveCode() {
    const content = activeTab.value === 'mermaid' ? mermaidText.value : jsonText.value
    const ok = await writeClipboardText(content)
    if (!ok) {
      ElMessage.warning(t('common.copyFailed'))
      return
    }
    copied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copied.value = false
    }, 1600)
    ElMessage.success(t('common.copied'))
  }

  defineExpose({ flushDraft, hasDraft, discardDraft, getDraftState })

  function toggle() {
    emit('update:collapsed', !props.collapsed)
  }

  const expanded = computed(() => !props.collapsed)

  onBeforeUnmount(() => {
    compositionGeneration += 1
    if (debounceTimer) clearTimeout(debounceTimer)
    if (copiedTimer) clearTimeout(copiedTimer)
  })
</script>

<template>
  <section class="json-sync-panel" :aria-expanded="expanded" @input.capture="onNativeInput">
    <header class="json-sync-panel__header">
      <div class="json-sync-panel__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="json-sync-panel__tab"
          :class="{ 'is-active': activeTab === 'json' }"
          :aria-selected="activeTab === 'json'"
          @click="activeTab = 'json'"
        >
          <span>{{ t('workflowDesignerJson.toolbarButton') }}</span>
          <span v-if="parseError" class="json-sync-panel__error-badge">!</span>
        </button>
        <button
          type="button"
          role="tab"
          class="json-sync-panel__tab"
          :class="{ 'is-active': activeTab === 'mermaid' }"
          :aria-selected="activeTab === 'mermaid'"
          @click="activeTab = 'mermaid'"
        >
          <span>{{ t('workflowDesignerJson.mermaidTab') }}</span>
        </button>
      </div>
      <div class="json-sync-panel__actions">
        <el-tooltip :content="t('common.copy')" placement="bottom" :trigger-keys="[]">
          <el-button
            text
            circle
            size="small"
            :icon="copied ? Check : Copy"
            :type="copied ? 'success' : undefined"
            :aria-label="t('common.copy')"
            @click="copyActiveCode"
          />
        </el-tooltip>
        <el-button
          text
          circle
          size="small"
          :icon="X"
          :aria-label="t('common.close')"
          @click="toggle"
        />
      </div>
    </header>
    <div v-show="expanded && activeTab === 'json'" class="json-sync-panel__body">
      <el-input
        :model-value="jsonText"
        type="textarea"
        :rows="18"
        :placeholder="t('workflowDesignerJson.placeholder')"
        spellcheck="false"
        class="json-sync-panel__textarea"
        :readonly="props.readonly"
        :aria-label="t('workflowDesignerJson.panelTitle')"
        @update:model-value="onTextInput"
        @blur="onBlur"
        @compositionstart="onCompositionStart"
        @compositionend="onCompositionEnd"
      />
      <p v-if="parseError" class="json-sync-panel__error" role="alert">
        {{ t('workflowDesignerJson.parseError', { msg: parseError }) }}
      </p>
      <div v-if="hasConflict" class="json-sync-panel__conflict" role="alert">
        <p>{{ t('workflowDesignerJson.conflict') }}</p>
        <el-button size="small" :disabled="composing" data-testid="keep-canvas" @click="keepCanvas">
          {{ t('workflowDesignerJson.keepCanvas') }}
        </el-button>
        <el-button
          size="small"
          :disabled="props.readonly || composing"
          data-testid="apply-json"
          @click="applyJsonDespiteConflict"
        >
          {{ t('workflowDesignerJson.applyJson') }}
        </el-button>
      </div>
      <p v-if="!parseError && !hasConflict" class="json-sync-panel__hint">
        {{ t('workflowDesignerJson.applyTooltip') }}
      </p>
    </div>
    <div v-show="expanded && activeTab === 'mermaid'" class="json-sync-panel__body">
      <pre
        class="json-sync-panel__mermaid"
        :aria-label="t('workflowDesignerSpike.mermaidDialogTitle')"
        >{{ mermaidText }}</pre>
      <p class="json-sync-panel__hint">
        {{ t('workflowDesignerJson.mermaidHint') }}
      </p>
    </div>
  </section>
</template>

<style scoped>
  .json-sync-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    font-size: 12px;
  }
  .json-sync-panel__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--color-border-light);
    user-select: none;
  }
  .json-sync-panel__tabs {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 9px;
    background: var(--color-bg-subtle);
  }
  .json-sync-panel__tab {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 12px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      color 0.14s ease,
      box-shadow 0.14s ease;
  }
  .json-sync-panel__tab:hover {
    color: var(--color-text-primary);
  }
  .json-sync-panel__tab.is-active {
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    box-shadow: var(--shadow-sm);
  }
  .json-sync-panel__actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  .json-sync-panel__error-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: var(--color-danger);
    color: var(--color-on-status);
    font-size: var(--font-size-xs);
    font-weight: 700;
  }
  .json-sync-panel__body {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 12px;
    overflow-y: auto;
  }
  .json-sync-panel__textarea :deep(.el-textarea__inner) {
    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
    font-size: 12px;
    line-height: 1.55;
    border-radius: var(--radius-control, 8px);
  }
  .json-sync-panel__mermaid {
    margin: 0;
    padding: 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    color: var(--color-text-primary);
    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
    font-size: 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
    overflow-y: auto;
    flex: 1 1 auto;
  }
  .json-sync-panel__error {
    margin: 8px 0 0;
    color: var(--color-danger-text);
    font-size: 12px;
  }
  .json-sync-panel__conflict {
    margin-top: 8px;
    color: var(--color-danger-text);
  }
  .json-sync-panel__hint {
    margin: 8px 0 0;
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.5;
  }
</style>
