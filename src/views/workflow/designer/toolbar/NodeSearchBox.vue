<template>
  <el-select
    ref="select"
    :model-value="picked"
    filterable
    clearable
    :placeholder="t('workflowDesignerSearch.placeholder')"
    :no-match-text="t('workflowDesignerSearch.noMatch')"
    :no-data-text="t('workflowDesignerSearch.noData')"
    class="node-search"
    size="default"
    @change="onChange"
    @clear="clearSelection"
  >
    <template #prefix>
      <Search :size="14" class="node-search__prefix" aria-hidden="true" />
    </template>
    <template #label>{{ options.find((n) => n.id === picked)?.title }}</template>
    <el-option
      v-for="n in options"
      :key="n.id"
      :label="n.label"
      :aria-label="n.label"
      :value="n.id"
      class="node-search__option"
    >
      <div class="node-search__row" :title="n.label" :aria-label="n.label">
        <component
          :is="icons[n.nodeType]"
          :size="15"
          class="node-search__icon"
          aria-hidden="true"
        />
        <span class="node-search__text">
          <span class="node-search__label">{{ n.title }}</span>
          <span v-if="n.detail" class="node-search__detail">{{ n.detail }}</span>
        </span>
      </div>
    </el-option>
  </el-select>
</template>

<script setup lang="ts">
  import { computed, inject, ref } from 'vue'
  import { Play, Square, Cpu, GitBranch, Search } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import { designerJobNames, linkedJobCode, nodeDisplayName } from '../nodeDisplay'
  import { useDesignerStore } from '../store/useDesignerStore'

  const { t } = useI18n({ useScope: 'global' })
  const store = useDesignerStore()
  const select = ref<{ focus(): void }>()
  defineExpose({ focus: () => select.value?.focus() })
  const icons = { START: Play, END: Square, JOB: Cpu, GATEWAY: GitBranch }
  const jobNames = inject(designerJobNames, undefined)
  const picked = computed(() => {
    const selected = Array.from(store.selectedIds)
    return selected.length === 1 && store.nodes.some((node) => node.id === selected[0])
      ? selected[0]
      : ''
  })

  const emit = defineEmits<{ (e: 'focus', nodeId: string): void }>()

  const options = computed(() => {
    const counts = new Map<string, number>()
    for (const node of store.nodes) {
      const title = nodeDisplayName(node)
      counts.set(title, (counts.get(title) ?? 0) + 1)
    }
    return store.nodes
      .map((n, index) => ({ n, index }))
      .sort((a, b) => {
        const endRank = (type: string) => (type === 'END' ? 1 : 0)
        return endRank(a.n.nodeType) - endRank(b.n.nodeType) || a.index - b.index
      })
      .map(({ n }) => {
        const jobCode = linkedJobCode(n)
        const title = nodeDisplayName(n)
        const identifiers = [
          ...new Set([jobNames?.value?.get(jobCode), n.nodeName, n.nodeCode]),
        ].filter((value) => value && value !== title)
        const detail = (counts.get(title) ?? 0) > 1 ? n.nodeCode : ''
        return {
          id: n.id,
          nodeType: n.nodeType,
          title,
          detail,
          label: [title, ...identifiers].join(' · '),
        }
      })
  })

  function onChange(id: string | null) {
    if (id) emit('focus', id)
  }

  function clearSelection() {
    store.setSelection([])
  }
</script>

<style scoped>
  .node-search {
    width: 100%;
  }
  .node-search__prefix {
    color: var(--color-text-secondary);
  }
  .node-search__option {
    height: auto;
    min-height: 34px;
    padding-block: 6px;
    line-height: 1.45;
  }
  .node-search__icon {
    color: var(--color-primary);
    flex: none;
  }
  .node-search__row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .node-search__detail,
  .node-search__label {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .node-search__detail {
    font-family: var(--font-mono);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }
  .node-search__label {
    color: var(--color-text-primary);
  }
  .node-search__text {
    min-width: 0;
  }
</style>
