/** 全局与页面快捷键的单一动作声明：执行注册、速查弹窗与长按透视均读取此表。 */

export type KeyboardActionGroup = 'global' | 'pages' | 'designer' | 'ai'

export interface KeyboardActionContext {
  isStandaloneOfflineStatus: boolean
  isDesignerPage: boolean
  isAiChatPage: boolean
  focusMode: boolean
  paletteOpen: boolean
  shortcutModalOpen: boolean
  hasBlockingOverlay: boolean
  singleCharShortcutsEnabled: boolean
  holdPeekEnabled: boolean
}

export interface KeyboardActionDefinition {
  id: string
  group: KeyboardActionGroup
  combos: string[]
  labelKey: string
  toggle?: boolean
  allowInInput?: boolean
  /** 不含修饰键的单字符快捷键，可由用户偏好关闭 */
  singleChar?: boolean
  /** 黑名单式可用性；未声明时默认仅依赖离线态 */
  when?: (ctx: KeyboardActionContext) => boolean
}

const base = (ctx: KeyboardActionContext) => !ctx.isStandaloneOfflineStatus

const pageReady = (ctx: KeyboardActionContext) =>
  base(ctx) && !ctx.isDesignerPage && !ctx.paletteOpen && !ctx.hasBlockingOverlay

const rowReady = (ctx: KeyboardActionContext) =>
  pageReady(ctx) && !ctx.shortcutModalOpen

const overlayFree = (ctx: KeyboardActionContext) => base(ctx) && !ctx.paletteOpen && !ctx.hasBlockingOverlay

export const KEYBOARD_ACTION_DEFINITIONS: KeyboardActionDefinition[] = [
  {
    id: 'commandPalette',
    group: 'global',
    combos: ['mod+k'],
    labelKey: 'shortcuts.commandPalette',
    toggle: true,
    allowInInput: true,
    when: base,
  },
  {
    id: 'aiAssistant',
    group: 'global',
    combos: ['mod+i'],
    labelKey: 'shortcuts.aiAssistant',
    toggle: true,
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.focusMode,
  },
  {
    id: 'toggleSidebar',
    group: 'global',
    combos: ['mod+b'],
    labelKey: 'shortcuts.toggleSidebar',
    toggle: true,
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.focusMode,
  },
  {
    id: 'notificationCenter',
    group: 'global',
    combos: ['alt+n'],
    labelKey: 'shortcuts.notificationCenter',
    toggle: true,
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.focusMode,
  },
  {
    id: 'switchTenant',
    group: 'global',
    combos: ['alt+w'],
    labelKey: 'shortcuts.switchTenant',
    toggle: true,
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.focusMode && !ctx.paletteOpen,
  },
  {
    id: 'toggleLanguage',
    group: 'global',
    combos: ['alt+l'],
    labelKey: 'shortcuts.toggleLanguage',
    when: (ctx) => base(ctx) && !ctx.paletteOpen,
  },
  {
    id: 'toggleTheme',
    group: 'global',
    combos: ['alt+t'],
    labelKey: 'shortcuts.toggleTheme',
    when: (ctx) => base(ctx) && !ctx.paletteOpen,
  },
  {
    id: 'toggleFullscreen',
    group: 'global',
    combos: ['alt+f'],
    labelKey: 'shortcuts.toggleFullscreen',
    toggle: true,
    when: (ctx) => base(ctx) && !ctx.isDesignerPage,
  },
  {
    id: 'openCheatSheet',
    group: 'global',
    combos: ['?'],
    labelKey: 'shortcuts.openCheatSheet',
    toggle: true,
    singleChar: true,
    when: (ctx) => base(ctx) && !ctx.paletteOpen,
  },
  {
    id: 'holdPeek',
    group: 'global',
    combos: ['alt'],
    labelKey: 'shortcuts.holdPeek',
    when: (ctx) => base(ctx) && ctx.holdPeekEnabled,
  },
  {
    id: 'closeOverlay',
    group: 'global',
    combos: ['escape'],
    labelKey: 'shortcuts.closeOverlay',
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.paletteOpen && !ctx.hasBlockingOverlay,
  },
  {
    id: 'focusSearch',
    group: 'pages',
    combos: ['/'],
    labelKey: 'shortcuts.focusSearch',
    singleChar: true,
    when: pageReady,
  },
  {
    id: 'refreshPage',
    group: 'pages',
    combos: ['r'],
    labelKey: 'shortcuts.refreshPage',
    singleChar: true,
    when: pageReady,
  },
  {
    id: 'resetFilters',
    group: 'pages',
    combos: ['shift+r'],
    labelKey: 'shortcuts.resetFilters',
    singleChar: true,
    when: overlayFree,
  },
  {
    id: 'createPrimary',
    group: 'pages',
    combos: ['c'],
    labelKey: 'shortcuts.createPrimary',
    singleChar: true,
    when: pageReady,
  },
  {
    id: 'navigateTableRow',
    group: 'pages',
    combos: ['arrowup', 'arrowdown'],
    labelKey: 'shortcuts.navigateTableRow',
    when: rowReady,
  },
  {
    id: 'openTableRow',
    group: 'pages',
    combos: ['enter'],
    labelKey: 'shortcuts.openTableRow',
    when: rowReady,
  },
  {
    id: 'jumpTableEdge',
    group: 'pages',
    combos: ['home', 'end'],
    labelKey: 'shortcuts.jumpTableEdge',
    when: rowReady,
  },
  {
    id: 'toggleRowSelect',
    group: 'pages',
    combos: [' '],
    labelKey: 'shortcuts.toggleRowSelect',
    when: rowReady,
  },
  {
    id: 'copyRowId',
    group: 'pages',
    combos: ['y'],
    labelKey: 'shortcuts.copyRowId',
    singleChar: true,
    when: rowReady,
  },
  {
    id: 'copyViewUrl',
    group: 'pages',
    combos: ['shift+y'],
    labelKey: 'shortcuts.copyViewUrl',
    singleChar: true,
    when: overlayFree,
  },
  {
    id: 'goChord',
    group: 'pages',
    combos: ['g'],
    labelKey: 'shortcuts.goChord',
    singleChar: true,
    when: (ctx) => overlayFree(ctx) && !ctx.shortcutModalOpen && !ctx.isDesignerPage,
  },
  {
    id: 'paginateTable',
    group: 'pages',
    combos: ['[', ']'],
    labelKey: 'shortcuts.paginateTable',
    singleChar: true,
    when: overlayFree,
  },
  {
    id: 'switchTab',
    group: 'pages',
    combos: ['alt+1', 'alt+2', 'alt+3', 'alt+4', 'alt+5', 'alt+6', 'alt+7', 'alt+8', 'alt+9'],
    labelKey: 'shortcuts.switchTab',
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.paletteOpen && !ctx.shortcutModalOpen,
  },
  {
    id: 'submitForm',
    group: 'pages',
    combos: ['mod+enter'],
    labelKey: 'shortcuts.submitForm',
    allowInInput: true,
    when: (ctx) => base(ctx) && !ctx.paletteOpen,
  },
  {
    id: 'designerQuickAdd',
    group: 'designer',
    combos: ['mod+/'],
    labelKey: 'shortcuts.designerQuickAdd',
    toggle: true,
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'designerSave',
    group: 'designer',
    combos: ['mod+s'],
    labelKey: 'shortcuts.designerSave',
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'designerUndoRedo',
    group: 'designer',
    combos: ['mod+z', 'mod+shift+z'],
    labelKey: 'shortcuts.designerUndoRedo',
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'designerSelectDuplicate',
    group: 'designer',
    combos: ['mod+a', 'mod+d'],
    labelKey: 'shortcuts.designerSelectDuplicate',
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'designerFocusMode',
    group: 'designer',
    combos: ['f'],
    labelKey: 'shortcuts.designerFocusMode',
    toggle: true,
    singleChar: true,
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'designerAutoLayout',
    group: 'designer',
    combos: ['l'],
    labelKey: 'shortcuts.designerAutoLayout',
    singleChar: true,
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'designerFitView',
    group: 'designer',
    combos: ['mod+0'],
    labelKey: 'shortcuts.designerFitView',
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isDesignerPage,
  },
  {
    id: 'aiNewSession',
    group: 'ai',
    combos: ['mod+shift+o'],
    labelKey: 'shortcuts.aiNewSession',
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isAiChatPage,
  },
  {
    id: 'aiToggleHistory',
    group: 'ai',
    combos: ['mod+shift+s'],
    labelKey: 'shortcuts.aiToggleHistory',
    toggle: true,
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isAiChatPage,
  },
  {
    id: 'aiStopStream',
    group: 'ai',
    combos: ['escape'],
    labelKey: 'shortcuts.aiStopStream',
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isAiChatPage,
  },
  {
    id: 'aiSendNewline',
    group: 'ai',
    combos: ['enter', 'shift+enter'],
    labelKey: 'shortcuts.aiSendNewline',
    allowInInput: true,
    when: (ctx) => base(ctx) && ctx.isAiChatPage,
  },
]

const ACTION_BY_ID = new Map(KEYBOARD_ACTION_DEFINITIONS.map((action) => [action.id, action]))

export function getKeyboardAction(id: string): KeyboardActionDefinition {
  const action = ACTION_BY_ID.get(id)
  if (!action) throw new Error(`Unknown keyboard action: ${id}`)
  return action
}

export function isKeyboardActionAvailable(
  action: KeyboardActionDefinition,
  ctx: KeyboardActionContext,
): boolean {
  if (action.singleChar && !ctx.singleCharShortcutsEnabled) return false
  if (action.id === 'holdPeek' && !ctx.holdPeekEnabled) return false
  return (action.when ?? base)(ctx)
}

export function defaultKeyboardActionContext(
  overrides: Partial<KeyboardActionContext> = {},
): KeyboardActionContext {
  return {
    isStandaloneOfflineStatus: false,
    isDesignerPage: false,
    isAiChatPage: false,
    focusMode: false,
    paletteOpen: false,
    shortcutModalOpen: false,
    hasBlockingOverlay: false,
    singleCharShortcutsEnabled: true,
    holdPeekEnabled: true,
    ...overrides,
  }
}
