<template>
  <el-dialog
    v-model="open"
    class="command-palette"
    :show-close="false"
    width="var(--dialog-w-md)"
    top="var(--dialog-vh-gap)"
    append-to-body
    :close-on-click-modal="true"
    @closed="onClosed"
    @opened="onOpened"
  >
    <!-- 设计稿直出(cmdk 样张):⌘ 搜索行 + ESC 徽标 / 蓝点行 + 右侧组名 / 底部快捷键条 -->
    <template #header>
      <div class="cp-header">
        <span class="cp-header__cmd" aria-hidden="true">{{
          shortcutLabel === '⌘K' ? '⌘' : 'Ctrl'
        }}</span>
        <input
          ref="inputRef"
          v-model="q"
          class="cp-header__input"
          role="combobox"
          :aria-label="t('palette.placeholder')"
          aria-autocomplete="list"
          aria-controls="command-palette-results"
          :aria-expanded="open"
          :aria-activedescendant="
            flatItems.length ? `command-palette-option-${activeIndex}` : undefined
          "
          :placeholder="t('palette.placeholder')"
          @keydown="onInputKeydown"
        />
        <span v-if="entityLoading" class="cp-kbd cp-kbd--loading">{{
          t('palette.searching')
        }}</span>
        <button
          type="button"
          class="cp-filter"
          :class="{ 'is-active': hiddenOnly }"
          :aria-label="t('palette.sidebarHiddenOnly')"
          :title="t('palette.sidebarHiddenOnly')"
          :aria-pressed="hiddenOnly"
          @click="hiddenOnly = !hiddenOnly"
        >
          <el-icon aria-hidden="true"><EyeOff /></el-icon>
        </button>
        <button
          type="button"
          class="cp-kbd cp-kbd--close"
          :aria-label="t('palette.footClose')"
          @click="open = false"
        >
          ESC
        </button>
      </div>
    </template>

    <div id="command-palette-results" ref="resultsRef" class="cp-body" role="listbox">
      <div v-if="!flatItems.length" class="cp-empty" role="status" aria-live="polite">
        {{ t('palette.empty') }}
      </div>
      <div v-for="section in sections" :key="section.key" role="group" :aria-label="section.title">
        <div class="cp-section">{{ section.title }}</div>
        <button
          v-for="it in section.items"
          :id="`command-palette-option-${it.globalIndex}`"
          :key="it.key"
          type="button"
          class="cp-item"
          :class="{ 'is-active': activeIndex === it.globalIndex }"
          role="option"
          tabindex="-1"
          :aria-selected="activeIndex === it.globalIndex"
          @mousemove="activeIndex = it.globalIndex"
          @click="go(it)"
        >
          <span class="cp-item__dot" aria-hidden="true" />
          <span class="cp-item__title">{{ it.title }}</span>
          <span
            v-if="it.sidebarHidden"
            class="cp-item__hidden"
            role="img"
            :aria-label="t('palette.sidebarHidden')"
            :title="t('palette.sidebarHidden')"
            ><el-icon aria-hidden="true"><EyeOff /></el-icon
          ></span>
          <span class="cp-item__meta">{{ it.subtitle || it.meta }}</span>
          <kbd v-if="it.shortcut" class="cp-item__kbd">{{ it.shortcut }}</kbd>
        </button>
      </div>
    </div>

    <template #footer>
      <div class="cp-foot">
        <span>↵ {{ t('palette.footOpen') }}</span>
        <span>{{ shortcutLabel }} {{ t('palette.footToggle') }}</span>
        <span>ESC {{ t('palette.footClose') }}</span>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import type { Component } from 'vue'
  import { EyeOff } from '@lucide/vue'
  import {
    navigationGroups,
    navigationItemTitleKey,
    type NavigationGroup,
  } from '@/constants/navigation'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import type { PageTab } from '@/stores/tabs'
  import { pageTitleKey } from '@/constants/pageMeta'
  import { instanceApi } from '@/api/instance'
  import { workflowApi } from '@/api/workflow'
  import { fileApi } from '@/api/file'
  import { useTenantStore } from '@/stores/tenant'
  import { formatShortcutLabel } from '@/composables/useKeyboardShortcuts'
  import { useShellKeyboardActions } from '@/composables/useShellKeyboardActions'
  import { getKeyboardAction } from '@/constants/keyboardActions'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { canonicalMenuPath, collectCanonicalMenuPaths } from '@/utils/menuPaths'
  import { useAuthStore } from '@/stores/auth'
  import { useAiAssistantStore } from '@/stores/aiAssistant'
  import { COMMAND_SUB_ENTRIES } from '@/constants/commandSubEntries'
  import { parseCommandPaletteJump } from './commandPaletteJumps'
  import {
    matchEasterEggCommand,
    triggerEasterEggCommand,
    type EasterEggCommandKind,
  } from '@/composables/useEasterEggs'
  import type {
    ConsoleFileRecordResponse,
    ConsoleJobInstanceResponse,
    ConsoleWorkflowDefinitionResponse,
  } from '@/types/console-api'

  const { t, te } = useI18n({ useScope: 'global' })

  function statusLabel(category: 'instanceStatus' | 'fileStatus', value?: string | null): string {
    if (!value) return '—'
    const key = `enum.${category}.${value}`
    return te(key) ? t(key) : value
  }

  function resolvePageTitle(path: string, fallback: string): string {
    const key = pageTitleKey(path)
    return te(key) ? t(key) : fallback
  }

  const sidebarHiddenPaths = collectCanonicalMenuPaths(
    navigationGroups,
    (item) => Boolean(item.hidden),
  )

  function isSidebarHiddenPath(path: string): boolean {
    const normalizedPath = displayPath(path)
    return sidebarHiddenPaths.has(normalizedPath)
  }

  function displayPath(path: string): string {
    return canonicalMenuPath(path)
  }

  type PaletteSource = 'recent' | 'menu' | 'subentry' | 'jump' | 'entity' | 'action'

  type PaletteItem = {
    key: string
    title: string
    subtitle?: string
    searchText?: string
    meta: string
    path: string
    shortcut?: string
    action?: () => void
    icon?: Component
    sidebarHidden?: boolean
    source: PaletteSource
    globalIndex: number
  }

  const props = defineProps<{
    modelValue: boolean
    groups: NavigationGroup[]
    recentTabs: PageTab[]
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', v: boolean): void
  }>()

  const router = useRouter()
  const shellActions = useShellKeyboardActions()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const shortcutLabel = formatShortcutLabel(getKeyboardAction('commandPalette').combos[0])
  const { canOpenPath, permittedPaths } = useRouteAccess(() => props.groups)

  // ─── 实体匹配(BE 服务端搜) ─────────────────────────────
  // 触发条件:term 长度 ≥ 2,不是纯数字/纯 hex(那些已走 jump 项)。
  // BE 支持 jobCode partial / workflowCode partial 过滤,我们各拉 5 条。
  const entityJobInstances = ref<ConsoleJobInstanceResponse[]>([])
  const entityWorkflowDefs = ref<ConsoleWorkflowDefinitionResponse[]>([])
  const entityFiles = ref<ConsoleFileRecordResponse[]>([])
  const entityLoading = ref(false)
  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let activeSearchGen = 0

  function shouldSearchEntity(term: string) {
    if (term.length < 2) return false
    if (parseCommandPaletteJump(term)) return false
    return true
  }

  function invalidateSearch() {
    activeSearchGen += 1
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
    entityJobInstances.value = []
    entityWorkflowDefs.value = []
    entityFiles.value = []
    entityLoading.value = false
  }

  async function searchEntities(term: string, tenantId: string, generation: number) {
    entityLoading.value = true
    try {
      const [jobs, wfs, files] = await Promise.all([
        canOpenPath(ROUTE_PATHS.jobInstances)
          ? instanceApi
              .list({ tenantId, jobCode: term, page: 1, pageSize: 5 })
              .catch(() => ({ records: [] as ConsoleJobInstanceResponse[] }))
          : Promise.resolve({ records: [] as ConsoleJobInstanceResponse[] }),
        canOpenPath('/workflow/definitions')
          ? workflowApi
              .listDefinitions({ tenantId, workflowCode: term, page: 1, pageSize: 5 })
              .catch(() => ({ records: [] as ConsoleWorkflowDefinitionResponse[] }))
          : Promise.resolve({ records: [] as ConsoleWorkflowDefinitionResponse[] }),
        canOpenPath('/files/list')
          ? fileApi
              .list({ tenantId, fileName: term, page: 1, pageSize: 5 })
              .catch(() => ({ records: [] as ConsoleFileRecordResponse[] }))
          : Promise.resolve({ records: [] as ConsoleFileRecordResponse[] }),
      ])
      if (generation !== activeSearchGen) return
      entityJobInstances.value = (jobs.records ?? []).slice(0, 5)
      entityWorkflowDefs.value = (wfs.records ?? []).slice(0, 5)
      entityFiles.value = (files.records ?? []).slice(0, 5)
    } finally {
      if (generation === activeSearchGen) entityLoading.value = false
    }
  }

  onBeforeUnmount(invalidateSearch)

  const open = computed({
    get: () => props.modelValue,
    set: (v) => emit('update:modelValue', v),
  })

  const inputRef = ref<{ focus: () => void } | null>(null)
  const resultsRef = ref<HTMLElement | null>(null)
  const q = ref('')
  // 默认全局搜索；用户显式勾选「仅看侧栏隐藏」时在空词与有词检索下均一致生效
  const hiddenOnly = ref(false)
  const activeIndex = ref(0)

  const aiAssistantStore = useAiAssistantStore()

  function isAiPathBlocked(path: string): boolean {
    return !aiAssistantStore.available && displayPath(path) === '/system/ai-chat'
  }

  // 旧独立路径到聚合页签的规范化映射：用于最近访问与子入口统一去重，避免同一维护任务出现两次
  const LEGACY_CANONICAL_PATH_MAP: Record<string, string> = {
    '/ops/batch-day-replay': '/scheduler/batch-days?tab=replay',
    '/system/triggers': '/scheduler/snapshot?tab=triggers',
    '/config/releases': '/config/management?tab=releases',
    '/system/tags': '/system/settings?tab=tags',
    '/system/parameters': '/system/settings?tab=parameters',
    '/system/maintenance': '/system/settings?tab=maintenance',
    '/system/atomic-task-types': '/system/settings?tab=atomic-task-types',
    '/ops/shard-catalog': '/system/settings?tab=shards',
  }

  function canonicalizePalettePath(rawPath: string): string {
    const base = displayPath(rawPath)
    const mapped = LEGACY_CANONICAL_PATH_MAP[base]
    if (!mapped) return rawPath
    const queryIdx = rawPath.indexOf('?')
    if (queryIdx < 0) return mapped
    const extra = new URLSearchParams(rawPath.slice(queryIdx + 1))
    const [mappedBase, mappedQuery = ''] = mapped.split('?')
    const merged = new URLSearchParams(mappedQuery)
    extra.forEach((value, key) => {
      if (key !== 'tab' || !merged.has('tab')) {
        merged.set(key, value)
      }
    })
    const serialized = merged.toString()
    return serialized ? `${mappedBase}?${serialized}` : mappedBase
  }

  function extractRecentFilterSuffix(rawPath: string): string {
    const queryIdx = rawPath.indexOf('?')
    if (queryIdx < 0) return ''
    const params = new URLSearchParams(rawPath.slice(queryIdx + 1))
    const prioritized = ['key', 'workflowCode', 'jobCode', 'id', 'name', 'workerCode', 'status']
    for (const k of prioritized) {
      const val = params.get(k)?.trim()
      if (val) return val
    }
    return ''
  }

  const recentItems = computed((): Omit<PaletteItem, 'globalIndex'>[] => {
    const sorted = props.recentTabs
      .filter(
        (tab) =>
          !isAiPathBlocked(tab.path) &&
          displayPath(tab.path) !== '/observability/alert-routings' &&
          canOpenPath(tab.path),
      )
      .sort((a, b) => (b.lastAccessAt ?? 0) - (a.lastAccessAt ?? 0))
    return sorted.slice(0, 8).map((tab) => {
      const canonical = canonicalizePalettePath(tab.path)
      const key = `recent:${tab.key}`
      const filterSuffix = extractRecentFilterSuffix(tab.path)
      const isLegacyMapped = displayPath(tab.path) in LEGACY_CANONICAL_PATH_MAP
      const baseTitle = isLegacyMapped
        ? resolvePageTitle(displayPath(tab.path), tab.title)
        : resolvePageTitle(displayPath(canonical), tab.title)
      const title = filterSuffix ? `${baseTitle} · ${filterSuffix}` : baseTitle
      return {
        key,
        title,
        subtitle: canonical,
        meta: t('palette.metaRecent'),
        path: canonical,
        sidebarHidden: isSidebarHiddenPath(tab.path),
        source: 'recent' as const,
      }
    })
  })

  // 已收敛到聚合页签的隐藏旧独立路径不再在命令面板与聚合子入口重复出现
  const SUPERSEDED_LEGACY_SEARCH_PATHS = new Set<string>([
    '/ops/batch-day-replay',
    '/system/triggers',
    '/config/releases',
    '/system/tags',
    '/system/parameters',
    '/system/maintenance',
    '/system/atomic-task-types',
    '/ops/shard-catalog',
    '/files/channels',
    '/governance/queues',
    '/governance/windows',
  ])

  const MENU_EXTRA_SEARCH_ALIASES: Record<string, string> = {
    '/ops/summary': '控制面板 首页 仪表盘 运行概览 dashboard',
    '/self-service': '自助服务 我的服务 配额申请',
    '/jobs/definitions': '作业编排 作业配置',
    '/workflow/definitions': '作业编排 定时 定时调度 计划 调度 cron schedule',
    '/scheduler/snapshot': '调度快照 调度概览 队列负载 生效配额',
    '/observability/queries': '综合查询 链路诊断 日志与链路 执行日志 trace',
    '/ops/diagnostic': '运维诊断 平台诊断 健康检查',
    '/observability/outbox': 'Outbox 事件投递 重投 补发',
    '/system/notifications': '通知投递 通知配置与投递 告警通知 Notifications & delivery',
    '/config/management': '配置发布与同步 变更与同步 Config releases & sync',
    '/config/tenant-package': '配置批量导入 配置包',
    '/files/arrival-groups': '到达组治理 到达组 File arrival groups',
    '/files/pipeline-obs': '流水线观测 文件流水线 Pipeline observability',
    '/observability/lineage': '血缘证据 Lineage evidence',
    '/observability/alert-routings': '告警路由（预留） Alert routing',
    '/system/api-keys': 'API Key API keys',
    '/system/tenants': '租户实例',
    '/governance/calendars': '队列与日历 业务日历',
    '/workers/management': '执行器 Worker 管理',
  }

  const menuItems = computed((): Omit<PaletteItem, 'globalIndex'>[] => {
    const out: Omit<PaletteItem, 'globalIndex'>[] = []
    const canAuditHistory =
      typeof auth.hasPermission === 'function' &&
      (auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.AUDITOR))
    for (const g of props.groups) {
      for (const c of g.children) {
        if (isAiPathBlocked(c.path)) continue
        if (SUPERSEDED_LEGACY_SEARCH_PATHS.has(c.path)) continue
        if (c.path === '/observability/alert-routings' && !canAuditHistory) continue
        const groupKey = `nav.group.${g.key}`
        const titleKey = navigationItemTitleKey(c)
        const extraAliases = MENU_EXTRA_SEARCH_ALIASES[c.path] ?? ''
        out.push({
          key: `menu:${c.path}`,
          title: te(titleKey) ? t(titleKey) : c.title,
          searchText: `${c.title} ${resolvePageTitle(c.path, c.title)} ${extraAliases}`.trim(),
          subtitle: te(groupKey) ? t(groupKey) : g.title,
          meta: t('palette.metaMenu'),
          path: c.path,
          icon: c.icon,
          sidebarHidden: isSidebarHiddenPath(c.path),
          source: 'menu',
        })
      }
    }
    return out
  })

  // 二级/三级页面子入口（带深链查询参数）：受父路由与角色权限双重过滤，支持中英文别名检索直达
  const subEntryItems = computed((): Omit<PaletteItem, 'globalIndex'>[] => {
    const out: Omit<PaletteItem, 'globalIndex'>[] = []
    for (const entry of COMMAND_SUB_ENTRIES) {
      if (isAiPathBlocked(entry.to) || isAiPathBlocked(entry.accessPath ?? entry.parentPath)) {
        continue
      }
      if (!canOpenPath(entry.accessPath ?? entry.parentPath)) continue
      if (
        entry.authorities &&
        entry.authorities.length > 0 &&
        typeof auth.hasPermission === 'function' &&
        !entry.authorities.some((role) => auth.hasPermission(role))
      ) {
        continue
      }
      const title = te(entry.titleKey) ? t(entry.titleKey) : entry.titleKey
      const breadcrumb = entry.breadcrumbKeys
        .map((key) => (te(key) ? t(key) : key))
        .filter(Boolean)
        .join(' › ')
      out.push({
        key: `subentry:${entry.id}`,
        title,
        subtitle: breadcrumb,
        searchText: `${title} ${breadcrumb} ${entry.keywords.join(' ')}`,
        meta: t('palette.metaSubEntry'),
        path: entry.to,
        sidebarHidden: false,
        source: 'subentry' as const,
      })
    }
    return out
  })

  const jumpItems = computed((): Omit<PaletteItem, 'globalIndex'>[] => {
    const term = q.value.trim()
    const jump = parseCommandPaletteJump(term)
    if (!jump || !canOpenPath(jump.path)) return []
    const titleKey =
      jump.kind === 'job'
        ? 'palette.jumpJobInstance'
        : jump.kind === 'file'
          ? 'palette.jumpFile'
          : 'palette.jumpTrace'
    const traceForTitle = jump.value.length > 16 ? `${jump.value.slice(0, 16)}...` : jump.value
    return [
      {
        key: `jump:${jump.kind}:${jump.value}`,
        title: t(titleKey, {
          id: jump.value,
          trace: traceForTitle,
        }),
        subtitle: jump.kind === 'trace' ? t('palette.jumpTraceSubtitle') : t('palette.jumpDetail'),
        meta: t('palette.metaJump'),
        path: jump.path,
        source: 'jump' as const,
      },
    ]
  })

  const entityItems = computed((): Omit<PaletteItem, 'globalIndex'>[] => {
    const out: Omit<PaletteItem, 'globalIndex'>[] = []
    for (const inst of entityJobInstances.value) {
      out.push({
        key: `entity:job:${inst.id}`,
        title: inst.instanceNo,
        subtitle: `${inst.jobCode} · ${inst.bizDate || ''} · ${statusLabel('instanceStatus', inst.instanceStatus)}`,
        meta: t('palette.metaJob'),
        path: `/monitor/job-instances/${inst.id}`,
        source: 'entity' as const,
      })
    }
    for (const wf of entityWorkflowDefs.value) {
      out.push({
        key: `entity:wf:${wf.id}`,
        title: wf.workflowCode,
        subtitle: `${wf.workflowName || ''} · v${wf.version} · ${wf.enabled ? t('common.enabled') : t('common.disabled')}`,
        meta: t('palette.metaWorkflow'),
        path: `/workflow/definitions?workflowCode=${encodeURIComponent(wf.workflowCode)}`,
        source: 'entity' as const,
      })
    }
    for (const file of entityFiles.value) {
      out.push({
        key: `entity:file:${file.id}`,
        title: file.fileName || String(file.id),
        subtitle: `${file.bizType || '—'} · ${statusLabel('fileStatus', file.fileStatus)} · #${file.id}`,
        meta: t('palette.metaFile'),
        path: `/files/list?fileId=${file.id}`,
        source: 'entity' as const,
      })
    }
    return out
  })

  const actionItems = computed((): Omit<PaletteItem, 'globalIndex'>[] => [
    {
      key: 'action:shortcuts',
      title: t('palette.actionShortcuts'),
      searchText: '快捷键 keyboard shortcut help 帮助 ?',
      meta: t('palette.metaAction'),
      path: '__action:shortcuts',
      shortcut: formatShortcutLabel(getKeyboardAction('openCheatSheet').combos[0]),
      source: 'action',
      action: () => {
        shellActions.openCheatSheet()
      },
    },
    {
      key: 'action:theme',
      title: t('palette.actionToggleTheme'),
      subtitle: t('palette.actionToggleThemeHint'),
      searchText: '主题 浅色 深色 暗黑 theme dark light system mode',
      meta: t('palette.metaAction'),
      path: '__action:theme',
      shortcut: formatShortcutLabel(getKeyboardAction('toggleTheme').combos[0]),
      source: 'action',
      action: () => {
        shellActions.toggleThemeWithFeedback()
      },
    },
    {
      key: 'action:locale',
      title: t('palette.actionToggleLocale'),
      subtitle: t('palette.actionToggleLocaleHint'),
      searchText: '语言 中文 英文 language locale zh en english',
      meta: t('palette.metaAction'),
      path: '__action:locale',
      shortcut: formatShortcutLabel(getKeyboardAction('toggleLanguage').combos[0]),
      source: 'action',
      action: () => {
        shellActions.toggleLocaleWithFeedback()
      },
    },
    {
      key: 'action:sidebar',
      title: t('palette.actionToggleSidebar'),
      searchText: '侧栏 侧边栏 收缩 折叠 展开 sidebar collapse toggle',
      meta: t('palette.metaAction'),
      path: '__action:sidebar',
      shortcut: formatShortcutLabel(getKeyboardAction('toggleSidebar').combos[0]),
      source: 'action',
      action: () => {
        shellActions.toggleSidebar()
      },
    },
    {
      key: 'action:ai',
      title: t('palette.actionToggleAi'),
      searchText: 'ai 助手 抽屉 assistant copilot chat',
      meta: t('palette.metaAction'),
      path: '__action:ai',
      shortcut: formatShortcutLabel(getKeyboardAction('aiAssistant').combos[0]),
      source: 'action',
      action: () => {
        shellActions.toggleAiAssistant()
      },
    },
    {
      key: 'action:operations-toolkit',
      title: t('palette.actionOperationsToolkit'),
      subtitle: t('palette.actionOperationsToolkitHint'),
      searchText:
        '运维工具 工具箱 时区 换算 时间戳 cron 表达式 文件检查 编码 sha256 toolkit timezone file inspect',
      meta: t('palette.metaAction'),
      path: '__action:operations-toolkit',
      source: 'action',
      action: () => {
        shellActions.openOperationsToolkit()
      },
    },
    {
      key: 'action:single-char-shortcuts',
      title: t(
        shellActions.singleCharShortcutsEnabled.value
          ? 'palette.actionDisableSingleChar'
          : 'palette.actionEnableSingleChar',
      ),
      searchText: '单字符 快捷键 关闭 开启 single char shortcut toggle keyboard',
      meta: t('palette.metaAction'),
      path: '__action:single-char-shortcuts',
      source: 'action',
      action: () => {
        shellActions.toggleSingleCharShortcutsWithFeedback()
      },
    },
    {
      key: 'action:hold-peek',
      title: t(
        shellActions.holdPeekEnabled.value
          ? 'palette.actionDisableHoldPeek'
          : 'palette.actionEnableHoldPeek',
      ),
      searchText: '长按 alt 透视 提示 关闭 开启 hold peek shortcut toggle',
      meta: t('palette.metaAction'),
      path: '__action:hold-peek',
      source: 'action',
      action: () => {
        shellActions.toggleHoldPeekWithFeedback()
      },
    },
  ])

  const flatItems = computed(() => {
    const rawTerm = q.value.trim()
    const term = rawTerm.toLowerCase()
    const base: Omit<PaletteItem, 'globalIndex'>[] = []

    const isJump = Boolean(parseCommandPaletteJump(rawTerm))
    if (term && isJump) {
      base.push(...jumpItems.value, ...recentItems.value, ...menuItems.value)
    } else if (term) {
      // 有搜索词时纳入子功能直达入口与全局快捷操作，支持搜主题/语言/快捷键一键执行
      base.push(
        ...entityItems.value,
        ...recentItems.value,
        ...menuItems.value,
        ...subEntryItems.value,
        ...actionItems.value,
      )
    } else {
      base.push(...entityItems.value, ...recentItems.value, ...menuItems.value)
    }

    // 历史预留告警路由不进入空词默认推荐，仅在显式搜索时对管理员/审计员可见
    const withoutArchivedEmpty = !term
      ? base.filter((it) => displayPath(it.path) !== '/observability/alert-routings')
      : base
    const scoped = hiddenOnly.value
      ? withoutArchivedEmpty.filter((it) => it.sidebarHidden)
      : withoutArchivedEmpty
    const filtered = term
      ? scoped.filter((it) => {
          if (isJump && it.source === 'jump') return true
          // 实体匹配项来自服务端搜索结果,本身就是命中,不再用 hay 二次过滤
          // (避免如 "wf-001" 因 path 不含全部字符被错杀)
          if (it.source === 'entity') return true
          const hay =
            `${it.title} ${it.subtitle ?? ''} ${it.searchText ?? ''} ${it.path}`.toLowerCase()
          return hay.includes(term)
        })
      : scoped

    const seen = new Set<string>()
    const deduped = filtered.filter((it) => {
      // 菜单项、最近访问与子入口按规范化目标地址（仅保留有效 ?tab= 子页区分，普通过滤 query 归并到基础路径）统一去重
      const normalizedPath = canonicalizePalettePath(it.path)
      let k: string
      if (it.source === 'subentry') {
        k = `page:${normalizedPath}`
      } else if (it.source === 'recent' || it.source === 'menu') {
        const [base, qs] = normalizedPath.split('?', 2)
        const hasFilterParam =
          Boolean(term) &&
          it.source === 'recent' &&
          Boolean(extractRecentFilterSuffix(normalizedPath))
        const tabParam = qs ? new URLSearchParams(qs).get('tab') : null
        k = hasFilterParam
          ? `page:${normalizedPath}`
          : tabParam
            ? `page:${base}?tab=${tabParam}`
            : `page:${base}`
      } else {
        k = `${it.source}:${it.path}`
      }
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })

    const eggKind = matchEasterEggCommand(rawTerm)
    if (eggKind) {
      const titleKeyByKind: Record<EasterEggCommandKind, string> = {
        blessing: 'easterEgg.cmdTitleBlessing',
        coffee: 'easterEgg.cmdTitleCoffee',
        konami: 'easterEgg.cmdTitleKonami',
      }
      deduped.push({
        key: `action:easter-egg:${eggKind}`,
        title: t(titleKeyByKind[eggKind]),
        subtitle: t('easterEgg.cmdSubtitle'),
        meta: t('easterEgg.cmdMeta'),
        path: `__action:easter-egg:${eggKind}`,
        source: 'action',
        action: () => {
          triggerEasterEggCommand(eggKind, t)
        },
      })
    }

    return deduped.map((it, i) => ({ ...it, globalIndex: i }) satisfies PaletteItem)
  })

  const sections = computed(() => {
    const jump = flatItems.value.filter((x) => x.source === 'jump')
    const entity = flatItems.value.filter((x) => x.source === 'entity')
    const rec = flatItems.value.filter((x) => x.source === 'recent')
    const menu = flatItems.value.filter((x) => x.source === 'menu')
    const subentry = flatItems.value.filter((x) => x.source === 'subentry')
    const actions = flatItems.value.filter((x) => x.source === 'action')
    return [
      { key: 'jump', title: t('palette.sectionJump'), items: jump },
      { key: 'entity', title: t('palette.sectionEntity'), items: entity },
      { key: 'recent', title: t('palette.sectionRecent'), items: rec },
      { key: 'menu', title: t('palette.sectionMenu'), items: menu },
      { key: 'subentry', title: t('palette.sectionSubEntries'), items: subentry },
      { key: 'action', title: t('palette.sectionActions'), items: actions },
    ].filter((s) => s.items.length)
  })

  function clamp(n: number, min: number, max: number) {
    return Math.max(min, Math.min(max, n))
  }

  function move(delta: number) {
    const len = flatItems.value.length
    if (!len) return
    activeIndex.value = clamp(activeIndex.value + delta, 0, len - 1)
  }

  function goActive() {
    const it = flatItems.value[activeIndex.value]
    if (it) go(it)
  }

  function onInputKeydown(event: KeyboardEvent) {
    // 中文输入法组合选词期间放行 Enter 与方向键，避免误执行选中命令
    if (event.isComposing || event.keyCode === 229) return
    const key = event.key.toLowerCase()
    if (key === 'arrowdown' || key === 'down') {
      event.preventDefault()
      move(1)
    } else if (key === 'arrowup' || key === 'up') {
      event.preventDefault()
      move(-1)
    } else if (key === 'enter') {
      event.preventDefault()
      if (!event.repeat) goActive()
    }
  }

  function go(it: PaletteItem) {
    open.value = false
    if (it.action) {
      it.action()
      return
    }
    void router.push(it.path)
  }

  function onOpened() {
    nextTick(() => inputRef.value?.focus?.())
  }

  function onClosed() {
    if (open.value) return
    q.value = ''
    hiddenOnly.value = true
    activeIndex.value = 0
    invalidateSearch()
  }

  watch(
    [
      open,
      q,
      () => tenant.tenantId,
      () => [...permittedPaths.value].sort().join('|'),
      () => auth.userInfo,
    ],
    ([isOpen, term, tenantId]) => {
      activeIndex.value = 0
      invalidateSearch()
      if (!isOpen || !tenantId || !shouldSearchEntity(term.trim())) return
      const generation = activeSearchGen
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        void searchEntities(term.trim(), tenantId, generation)
      }, 300)
    },
    { flush: 'sync' },
  )

  watch(flatItems, (list) => {
    activeIndex.value = clamp(activeIndex.value, 0, Math.max(0, list.length - 1))
  })

  watch(activeIndex, (index) => {
    nextTick(() =>
      resultsRef.value
        ?.querySelector(`#command-palette-option-${index}`)
        ?.scrollIntoView?.({ block: 'nearest' }),
    )
  })
</script>

<style scoped>
  /* 设计稿直出(cmdk 样张) */
  .cp-header {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .cp-header__cmd {
    font-size: 17px;
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .cp-header__input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    /* focus-ring-override: 命令面板弹窗独占键盘焦点，当前选中项高亮承载焦点指示 */
    outline: none;
    font-size: 15px;
    color: var(--color-text-primary);
    font-family: inherit;
  }

  .cp-header__input::placeholder {
    color: var(--color-text-tertiary);
  }

  .cp-filter {
    display: inline-flex;
    width: var(--control-height-sm);
    height: var(--control-height-sm);
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 16px;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .cp-filter:hover {
    border-color: var(--color-border-strong);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .cp-filter.is-active {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
  }

  .cp-filter:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .cp-kbd {
    flex-shrink: 0;
    padding: 4px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-button);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .cp-kbd--close {
    background: transparent;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .cp-kbd--close:hover {
    border-color: var(--color-border-strong);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .cp-kbd--loading {
    max-width: 30%;
    overflow: hidden;
    color: var(--color-primary-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 420px) {
    .cp-header {
      gap: 8px;
    }
  }

  .cp-body {
    max-height: min(430px, 56dvh);
    overflow-y: auto;
    padding: var(--space-xs) var(--space-sm);
  }

  .cp-section {
    padding: var(--space-sm) var(--space-md) var(--space-xs);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .cp-empty {
    padding: var(--space-xl) 0;
    text-align: center;
    color: var(--color-text-tertiary);
    font-size: var(--ui-font-base);
  }

  .cp-item {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    width: 100%;
    min-height: clamp(36px, 4.8dvh, 48px);
    padding: 0 var(--space-md);
    border: none;
    border-radius: var(--radius-control);
    background: transparent;
    cursor: pointer;
    text-align: left;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .cp-item__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .cp-item__title {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cp-item__hidden {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    color: var(--color-text-secondary);
    font-size: 15px;
  }

  .cp-item__meta {
    max-width: 44%;
    min-width: 0;
    flex-shrink: 0;
    font-size: 13px;
    color: var(--color-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cp-item__kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 5px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
    flex-shrink: 0;
  }

  .cp-item:hover,
  .cp-item.is-active {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  .cp-item.is-active .cp-item__title {
    color: var(--color-primary-text);
  }

  .cp-foot {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }
</style>

<style>
  .command-palette.el-dialog {
    max-width: calc(100vw - 2 * var(--overlay-pad-x));
    padding: 0;
    border-radius: var(--radius-content);
    overflow: hidden;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    box-shadow: var(--shadow-pop, 0 8px 24px rgba(0, 0, 0, 0.45));
  }

  .command-palette .el-dialog__header {
    margin: 0;
    padding: var(--overlay-head-py) var(--overlay-pad-x);
    background: var(--color-bg-card);
    border-bottom: 1px solid var(--color-border-light);
  }

  .command-palette .el-dialog__headerbtn {
    display: none;
  }

  .command-palette .el-dialog__body {
    padding: 0 var(--space-sm);
    overflow: hidden;
  }

  .command-palette .el-dialog__footer {
    margin: 0;
    padding: var(--overlay-foot-py) var(--overlay-pad-x);
    border-top: 1px solid var(--color-border-light);
  }
</style>
