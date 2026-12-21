import type { Ref } from 'vue'
import { hasBlockingOverlay, useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { getKeyboardAction } from '@/constants/keyboardActions'

export interface DesignerKeyboardShortcutOptions {
  quickPaletteVisible: Ref<boolean>
  templateLibraryVisible: Ref<boolean>
  errorDrawerVisible: Ref<boolean>
  scheduleVisible: Ref<boolean>
  monitoringVisible: Ref<boolean>
  focusMode: Ref<boolean>
  inspectorExpanded: Ref<boolean>
  onOpenQuickPalette: () => void
  onSave: () => void | Promise<unknown>
  onSelectAll: () => void
  onDuplicateSelection: () => void
  onFitViewport: () => void
  onToggleFocusMode: () => void
  onAutoLayout: () => void
  onCloseInspector: () => void
  onExitFocusMode: () => void
}

/** 设计器画布快捷键统一注册到全局分派，遵循已消费事件、IME、弹层阻断与 Esc 逐层退出。 */
export function useDesignerKeyboardShortcuts(options: DesignerKeyboardShortcutOptions): void {
  function hasOtherCanvasBlockingOverlay(): boolean {
    return (
      options.templateLibraryVisible.value ||
      options.errorDrawerVisible.value ||
      options.scheduleVisible.value ||
      options.monitoringVisible.value ||
      hasBlockingOverlay()
    )
  }

  function hasCanvasBlockingOverlay(): boolean {
    return options.quickPaletteVisible.value || hasOtherCanvasBlockingOverlay()
  }

  function designerCombo(actionId: string, comboIndex = 0): string {
    const action = getKeyboardAction(actionId)
    return action.combos[comboIndex] ?? action.combos[0]
  }

  function consumeEscapeLayer(): boolean {
    if (options.focusMode.value) {
      if (options.inspectorExpanded.value) {
        options.onCloseInspector()
      } else {
        options.onExitFocusMode()
      }
      return true
    }
    if (options.inspectorExpanded.value) {
      options.onCloseInspector()
      return true
    }
    return false
  }

  useKeyboardShortcuts([
    {
      combo: designerCombo('designerQuickAdd'),
      allowInInput: true,
      priority: 10,
      when: () => !hasOtherCanvasBlockingOverlay(),
      handler: () => {
        if (options.quickPaletteVisible.value) {
          options.quickPaletteVisible.value = false
        } else {
          options.onOpenQuickPalette()
        }
        return true
      },
    },
    {
      combo: designerCombo('designerSave'),
      allowInInput: true,
      priority: 10,
      when: () => !hasCanvasBlockingOverlay(),
      handler: () => {
        void options.onSave()
        return true
      },
    },
    {
      combo: designerCombo('designerSelectDuplicate', 0),
      priority: 10,
      when: () => !hasCanvasBlockingOverlay(),
      handler: () => {
        options.onSelectAll()
        return true
      },
    },
    {
      combo: designerCombo('designerSelectDuplicate', 1),
      priority: 10,
      when: () => !hasCanvasBlockingOverlay(),
      handler: () => {
        options.onDuplicateSelection()
        return true
      },
    },
    {
      combo: designerCombo('designerFitView'),
      allowInInput: true,
      priority: 10,
      when: () => !hasCanvasBlockingOverlay(),
      handler: () => {
        options.onFitViewport()
        return true
      },
    },
    {
      combo: designerCombo('designerFocusMode'),
      priority: 10,
      when: () => !hasCanvasBlockingOverlay(),
      handler: () => {
        options.onToggleFocusMode()
        return true
      },
    },
    {
      combo: designerCombo('designerAutoLayout'),
      priority: 10,
      when: () => !hasCanvasBlockingOverlay(),
      handler: () => {
        options.onAutoLayout()
        return true
      },
    },
    {
      combo: designerCombo('closeOverlay'),
      priority: 10,
      when: () =>
        !hasCanvasBlockingOverlay() &&
        (options.focusMode.value || options.inspectorExpanded.value),
      handler: () => consumeEscapeLayer(),
    },
    {
      combo: 'escape',
      priority: 10,
      allowInInput: true,
      when: () =>
        !hasOtherCanvasBlockingOverlay() &&
        options.quickPaletteVisible.value &&
        !(
          document.activeElement instanceof HTMLElement &&
          document.activeElement.closest('.quick-palette__panel')
        ),
      handler: () => {
        options.quickPaletteVisible.value = false
        return true
      },
    },
  ])
}
