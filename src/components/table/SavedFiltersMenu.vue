<template>
  <el-dropdown trigger="click" :hide-on-click="false" placement="bottom-start">
    <el-button :icon="Star" size="default">
      {{ t('savedFilters.menu') }}
      <el-badge
        v-if="resolvedSets.length"
        :value="resolvedSets.length"
        class="saved-filters__badge"
        type="info"
      />
    </el-button>
    <template #dropdown>
      <el-dropdown-menu class="saved-filters__menu">
        <el-dropdown-item :icon="Plus" @click="promptSave">
          {{ t('savedFilters.saveCurrent') }}
        </el-dropdown-item>
        <el-dropdown-item divided disabled class="saved-filters__section">
          {{ resolvedSets.length ? t('savedFilters.savedSection') : t('savedFilters.empty') }}
        </el-dropdown-item>
        <el-dropdown-item v-for="s in resolvedSets" :key="s.id" class="saved-filters__item">
          <div class="saved-filters__row">
            <button
              type="button"
              class="saved-filters__apply"
              :title="t('savedFilters.apply')"
              @click="apply(s)"
            >
              <el-icon><Search /></el-icon>
              <span class="saved-filters__name">{{ s.name }}</span>
            </button>
            <span class="saved-filters__actions">
              <button
                type="button"
                class="saved-filters__icon-btn"
                :title="t('savedFilters.rename')"
                :aria-label="t('savedFilters.rename')"
                @click.stop="promptRename(s)"
              >
                <el-icon aria-hidden="true"><EditPen /></el-icon>
              </button>
              <button
                type="button"
                class="saved-filters__icon-btn saved-filters__del"
                :title="t('savedFilters.delete')"
                :aria-label="t('savedFilters.delete')"
                @click.stop="confirmRemove(s)"
              >
                <el-icon aria-hidden="true"><Delete /></el-icon>
              </button>
            </span>
          </div>
        </el-dropdown-item>
        <el-dropdown-item divided :icon="Upload" @click="doExport">
          {{ t('savedFilters.export') }}
        </el-dropdown-item>
        <el-dropdown-item :icon="Download" @click="promptImport">
          {{ t('savedFilters.import') }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup lang="ts">
  import { computed, type Ref } from 'vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    Star,
    Plus,
    Search,
    PencilLine as EditPen,
    Trash2 as Delete,
    Upload,
    Download,
  } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import type { SavedFilterSet } from '@/composables/useSavedFilters'

  type SavedFilterItem = Pick<SavedFilterSet<Record<string, unknown>>, 'id' | 'name'>

  export interface SavedFiltersMenuHandle {
    readonly sets: Ref<ReadonlyArray<SavedFilterItem>>
    save: (name: string) => unknown
    applySet: (id: string) => void
    remove: (id: string) => void
    rename: (id: string, name: string) => void
    exportSets: () => string
    importSets: (json: string) => number
  }

  const props = defineProps<{
    /** 推荐：直接传入 useSavedFilters() 返回的句柄，省去 7 项样板属性。 */
    handle?: SavedFiltersMenuHandle
    sets?: ReadonlyArray<SavedFilterItem>
    onSave?: (name: string) => void
    onApply?: (id: string) => void
    onRemove?: (id: string) => void
    onRename?: (id: string, name: string) => void
    onExport?: () => string
    onImport?: (json: string) => number
  }>()

  const resolvedSets = computed<ReadonlyArray<SavedFilterItem>>(
    () => props.handle?.sets.value ?? props.sets ?? [],
  )

  const { t } = useI18n({ useScope: 'global' })

  async function promptSave() {
    try {
      const { value } = await ElMessageBox.prompt(
        t('savedFilters.savePrompt'),
        t('savedFilters.savePromptTitle'),
        {
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
          inputValidator: (v: string) => !!v?.trim() || t('savedFilters.nameRequired'),
        },
      )
      const name = value.trim()
      if (props.handle) props.handle.save(name)
      else props.onSave?.(name)
      ElMessage.success(t('savedFilters.saved', { name }))
    } catch {
      /* 取消 */
    }
  }

  function apply(s: SavedFilterItem) {
    if (props.handle) props.handle.applySet(s.id)
    else props.onApply?.(s.id)
    ElMessage.success(t('savedFilters.applied', { name: s.name }))
  }

  async function promptRename(s: SavedFilterItem) {
    try {
      const { value } = await ElMessageBox.prompt(
        t('savedFilters.renamePrompt'),
        t('savedFilters.rename'),
        {
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
          inputValue: s.name,
          inputValidator: (v: string) => !!v?.trim() || t('savedFilters.nameRequired'),
        },
      )
      const nextName = value.trim()
      if (props.handle) props.handle.rename(s.id, nextName)
      else props.onRename?.(s.id, nextName)
    } catch {
      /* 取消 */
    }
  }

  async function confirmRemove(s: SavedFilterItem) {
    try {
      await ElMessageBox.confirm(t('savedFilters.deleteConfirm', { name: s.name }), {
        type: 'warning',
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
      if (props.handle) props.handle.remove(s.id)
      else props.onRemove?.(s.id)
      ElMessage.success(t('savedFilters.deleted'))
    } catch {
      /* 取消 */
    }
  }

  function doExport() {
    const json = props.handle ? props.handle.exportSets() : (props.onExport?.() ?? '[]')
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(json)
        .then(() => ElMessage.success(t('savedFilters.exportCopied')))
        .catch(() => {
          void ElMessageBox.alert(json, t('savedFilters.export'), {
            confirmButtonText: t('common.close'),
          })
        })
    } else {
      void ElMessageBox.alert(json, t('savedFilters.export'), {
        confirmButtonText: t('common.close'),
      })
    }
  }

  async function promptImport() {
    try {
      const { value } = await ElMessageBox.prompt(
        t('savedFilters.importPrompt'),
        t('savedFilters.import'),
        {
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
          inputType: 'textarea',
        },
      )
      const n = props.handle
        ? props.handle.importSets(value ?? '')
        : (props.onImport?.(value ?? '') ?? 0)
      if (n > 0) ElMessage.success(t('savedFilters.importedN', { n }))
      else ElMessage.warning(t('savedFilters.importNone'))
    } catch {
      /* 取消 */
    }
  }
</script>

<style scoped>
  .saved-filters__badge {
    margin-left: 6px;
  }

  .saved-filters__section {
    font-size: var(--font-size-xs, 12px);
    color: var(--color-text-tertiary);
    cursor: default;
  }

  .saved-filters__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md, 12px);
    min-width: 200px;
  }

  .saved-filters__apply {
    display: flex;
    align-items: center;
    gap: var(--space-xs, 6px);
    border: none;
    background: none;
    padding: 0;
    cursor: pointer;
    color: var(--color-text-primary);
    font-size: inherit;
    min-width: 0;
  }

  .saved-filters__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 160px;
  }

  .saved-filters__actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm, 8px);
    color: var(--color-text-tertiary);
  }

  .saved-filters__icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-button);
    background: transparent;
    color: inherit;
    cursor: pointer;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .saved-filters__icon-btn:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }

  .saved-filters__icon-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .saved-filters__del:hover {
    color: var(--color-danger-text);
    background: var(--color-danger-light);
  }

  @media (prefers-reduced-motion: reduce) {
    .saved-filters__icon-btn {
      transition: none;
    }
  }
</style>
