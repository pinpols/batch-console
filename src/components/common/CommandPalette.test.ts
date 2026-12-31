// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import CommandPalette from './CommandPalette.vue'
import {
  holdPeekEnabled,
  setHoldPeekEnabled,
  setSingleCharShortcutsEnabled,
  singleCharShortcutsEnabled,
} from '@/composables/keyboardPreferences'
import { operationsToolkitOpenSeq } from '@/composables/useKeyboardShortcuts'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: '' },
  permissions: ['ROLE_ADMIN'] as string[],
  jobs: vi.fn(),
  workflows: vi.fn(),
  files: vi.fn(),
  push: vi.fn(),
  toggleTheme: vi.fn(),
  toggleSidebar: vi.fn(),
  translations: {} as Record<string, string>,
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => mocks.translations[key] ?? key,
    te: (key: string) => key in mocks.translations,
  }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({ toggleTheme: mocks.toggleTheme, toggleSidebar: mocks.toggleSidebar }),
}))
vi.mock('@/composables/useLocale', () => ({
  useLocale: () => ({
    current: ref('zh-CN'),
    setLocale: vi.fn(),
    toggleLocale: vi.fn(() => 'en-US'),
  }),
}))
vi.mock('@/stores/tabs', () => ({ useTabsStore: () => ({ recentHistory: [] }) }))
vi.mock('@/stores/aiAssistant', () => ({ useAiAssistantStore: () => ({ available: true }) }))
vi.mock('@/stores/permission', () => ({
  usePermissionStore: () => ({ canAccessRole: () => true, canAccessPermissions: () => true }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    hasCapability: () => true,
    hasPermission: (role: string) => mocks.permissions.includes(role),
  }),
}))
vi.mock('@/api/instance', () => ({ instanceApi: { list: mocks.jobs } }))
vi.mock('@/api/workflow', () => ({ workflowApi: { listDefinitions: mocks.workflows } }))
vi.mock('@/api/file', () => ({ fileApi: { list: mocks.files } }))
vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: mocks.push,
    resolve: (raw: string) => {
      const path = raw.split('?')[0]
      const activeMenu = path.startsWith('/monitor/job-instances')
        ? '/monitor/job-instances'
        : path === '/files/channels'
          ? '/files/templates'
          : path === '/jobs/definitions/new'
            ? '/jobs/definitions'
            : path
      return { path, matched: [{}], meta: { activeMenu } }
    },
  }),
}))

const groups = [
  {
    key: 'monitor',
    title: 'Monitor',
    icon: { render: () => null },
    children: [{ path: '/monitor/job-instances', title: 'Jobs' }],
  },
]
function render(
  recentTabs: { key: string; path: string; title: string; lastAccessAt: number }[] = [],
) {
  return mount(CommandPalette, {
    props: { modelValue: true, groups, recentTabs },
    global: {
      stubs: {
        ElDialog: { template: '<div><slot name="header"/><slot/><slot name="footer"/></div>' },
      },
    },
  })
}

describe('CommandPalette', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.tenant = reactive({ tenantId: 'A' })
    mocks.permissions = ['ROLE_ADMIN']
    mocks.translations = {}
    mocks.jobs.mockReset()
    mocks.workflows.mockReset()
    mocks.files.mockReset()
    mocks.push.mockReset()
    mocks.workflows.mockResolvedValue({ records: [] })
    mocks.files.mockResolvedValue({ records: [] })
  })
  afterEach(() => vi.useRealTimers())

  it('旧页面全称和新的菜单名均可搜索到同一入口', async () => {
    mocks.translations = {
      'nav.menuConfigurationImport': '配置导入',
      'page.configTenantPackage.title': '配置批量导入',
    }
    const wrapper = render()
    await wrapper.setProps({
      groups: [
        {
          key: 'definitions',
          title: '作业编排',
          icon: { render: () => null },
          children: [
            {
              path: '/config/tenant-package',
              title: '配置批量导入',
              titleKey: 'nav.menuConfigurationImport',
            },
          ],
        },
      ],
    })
    await wrapper.get('input').setValue('配置批量导入')
    expect(wrapper.text()).toContain('配置导入')
    await wrapper.get('input').setValue('配置导入')
    expect(wrapper.text()).toContain('配置导入')
    wrapper.unmount()
  })

  it('discards an in-flight result when the term and tenant change', async () => {
    let resolve!: (value: unknown) => void
    mocks.jobs.mockReturnValue(
      new Promise((done) => {
        resolve = done
      }),
    )
    const wrapper = render()
    await wrapper.get('input').setValue('old-job')
    await vi.advanceTimersByTimeAsync(300)
    expect(mocks.jobs).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'A' }))
    await wrapper.get('input').setValue('')
    mocks.tenant.tenantId = 'B'
    resolve({
      records: [{ id: 1, instanceNo: 'old-result', jobCode: 'old-job', instanceStatus: 'RUNNING' }],
    })
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()
    expect(wrapper.text()).not.toContain('old-result')
    wrapper.unmount()
  })

  it('filters stale recent paths and direct jumps, and only queries permitted entities', async () => {
    mocks.jobs.mockResolvedValue({ records: [] })
    const wrapper = render([
      { key: 'tenants', path: '/system/tenants', title: 'Private', lastAccessAt: 1 },
    ])
    expect(wrapper.text()).not.toContain('Private')
    await wrapper.get('input').setValue('file:42')
    expect(wrapper.findAll('[role="option"]')).toHaveLength(0)
    await wrapper.get('input').setValue('word')
    await vi.advanceTimersByTimeAsync(300)
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()
    expect(mocks.jobs).toHaveBeenCalledOnce()
    expect(mocks.workflows).not.toHaveBeenCalled()
    expect(mocks.files).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('deduplicates a recent page and exposes keyboard selection', async () => {
    const wrapper = render([
      { key: 'jobs', path: '/monitor/job-instances?status=FAILED', title: 'Jobs', lastAccessAt: 1 },
    ])
    expect(wrapper.findAll('[role="option"]')).toHaveLength(1)
    expect(wrapper.get('input').attributes('aria-activedescendant')).toBe(
      'command-palette-option-0',
    )
    expect(wrapper.get('[role="option"]').attributes('aria-selected')).toBe('true')
    await wrapper.get('input').trigger('keydown.enter')
    await nextTick()
    expect(mocks.push).toHaveBeenCalledWith('/monitor/job-instances?status=FAILED')
    wrapper.unmount()
  })
  it('keeps explicitly allowed routes and details with their parent menu', async () => {
    const wrapper = render([
      { key: 'me', path: '/system/me', title: 'Account', lastAccessAt: 5 },
      { key: 'users', path: '/system/users', title: 'Permissions', lastAccessAt: 4 },
      { key: 'ai', path: '/system/ai-chat', title: 'Assistant', lastAccessAt: 3 },
      { key: 'job', path: '/monitor/job-instances/77', title: 'Job detail', lastAccessAt: 2 },
      { key: 'channel', path: '/files/channels', title: 'Channel', lastAccessAt: 1 },
    ])
    await wrapper.setProps({
      groups: [
        ...groups,
        {
          key: 'files',
          title: 'Files',
          icon: { render: () => null },
          children: [{ path: '/files/templates', title: 'Templates' }],
        },
      ],
    })
    expect(wrapper.text()).toContain('Account')
    expect(wrapper.text()).toContain('Permissions')
    expect(wrapper.text()).toContain('Assistant')
    expect(wrapper.text()).toContain('Job detail')
    expect(wrapper.text()).toContain('Channel')
    wrapper.unmount()
  })

  it('动态详情页签按基础页面 key 使用当前语言', async () => {
    mocks.translations = { 'page.monitorJobInstances.title': 'Job runs' }
    const wrapper = render([
      {
        key: '/monitor/job-instances/12514',
        path: '/monitor/job-instances/12514',
        title: '作业运行',
        lastAccessAt: 1,
      },
    ])
    expect(wrapper.text()).toContain('Job runs')
    expect(wrapper.text()).not.toContain('作业运行')
    wrapper.unmount()
  })

  it('默认全局检索全部入口，开启仅看侧栏隐藏项时在空词与有词搜索下均一致生效', async () => {
    const wrapper = render([
      { key: 'private', path: '/system/tenants', title: 'Private', lastAccessAt: 2 },
      { key: 'channel', path: '/files/channels', title: 'Channel', lastAccessAt: 1 },
    ])
    await wrapper.setProps({
      groups: [
        ...groups,
        {
          key: 'files',
          title: 'Files',
          icon: { render: () => null },
          children: [
            { path: '/files/templates', title: 'Templates' },
            { path: '/files/channels', title: 'Channel', hidden: true },
          ],
        },
      ],
    })
    const filter = wrapper.get('.cp-filter')
    expect(filter.attributes('aria-label')).toBe('palette.sidebarHiddenOnly')
    expect(filter.attributes('title')).toBe('palette.sidebarHiddenOnly')
    expect(filter.element.parentElement?.classList.contains('cp-header')).toBe(true)
    expect(filter.element.nextElementSibling?.classList.contains('cp-kbd--close')).toBe(true)
    expect(wrapper.find('.cp-filters').exists()).toBe(false)
    // 默认全局搜索，不强制勾选「仅看侧栏隐藏项」
    expect(filter.attributes('aria-pressed')).toBe('false')
    expect(wrapper.text()).toContain('Templates')
    expect(wrapper.text()).toContain('Channel')

    // 手动勾选仅看侧栏隐藏项后，空词与输入搜索词均严格遵守范围
    await filter.trigger('click')
    expect(filter.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[role="img"][aria-label="palette.sidebarHidden"]').exists()).toBe(true)
    expect(wrapper.findAll('[role="option"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('Channel')
    expect(wrapper.text()).not.toContain('Templates')
    expect(wrapper.text()).not.toContain('Private')

    mocks.jobs.mockResolvedValueOnce({ records: [] })
    await wrapper.get('input').setValue('Templates')
    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.text()).not.toContain('Templates')

    // 搜索隐藏项依然可达
    await wrapper.get('input').setValue('Chan')
    await wrapper.get('input').trigger('keydown.enter')
    expect(mocks.push).toHaveBeenCalledWith('/files/channels')
    wrapper.unmount()
  })

  it('支持按别名检索二级子功能直达并按权限过滤', async () => {
    const wrapper = render([])
    await wrapper.setProps({
      groups: [
        ...groups,
        {
          key: 'system',
          title: 'System',
          icon: { render: () => null },
          children: [
            { path: '/system/notifications', title: 'Notifications' },
            { path: '/ops/diagnostic', title: 'Ops Diagnostic' },
          ],
        },
      ],
    })

    // 搜 kafka 命中事件目录 -> Kafka 主题深链
    await wrapper.get('input').setValue('kafka')
    expect(wrapper.text()).toContain('palette.sectionSubEntries')
    expect(wrapper.text()).toContain('observability.eventCatalogTabTopics')
    const kafkaOption = wrapper
      .findAll('[role="option"]')
      .find((opt) => opt.text().includes('observability.eventCatalogTabTopics'))
    expect(kafkaOption).toBeTruthy()
    await kafkaOption!.trigger('click')
    expect(mocks.push).toHaveBeenCalledWith(
      '/system/notifications?tab=eventCatalog&catalogTab=topics',
    )

    // 搜未授权路径的别名（如 /system/settings 下的分片）不应出现
    mocks.push.mockClear()
    await wrapper.get('input').setValue('分片目录')
    expect(wrapper.text()).not.toContain('shardManagementCenter.tabCatalog')
    wrapper.unmount()
  })

  it('K06 主题/语言命令展示 Alt+T/L 快捷提示并共用执行器，可切换单字符与长按提示偏好', async () => {
    mocks.toggleTheme.mockReset()
    setSingleCharShortcutsEnabled(true)
    setHoldPeekEnabled(true)
    try {
      const wrapper = render([])
      await wrapper.get('input').setValue('主题')
      const themeOption = wrapper
        .findAll('[role="option"]')
        .find((option) => option.text().includes('palette.actionToggleTheme'))
      expect(themeOption).toBeTruthy()
      expect(themeOption!.text()).toContain('Alt+T')
      await themeOption!.trigger('click')
      expect(mocks.toggleTheme).toHaveBeenCalledTimes(1)

      await wrapper.get('input').setValue('语言')
      const localeOption = wrapper
        .findAll('[role="option"]')
        .find((option) => option.text().includes('palette.actionToggleLocale'))
      expect(localeOption).toBeTruthy()
      expect(localeOption!.text()).toContain('Alt+L')

      await wrapper.get('input').setValue('单字符')
      const singleCharOption = wrapper
        .findAll('[role="option"]')
        .find((option) => option.text().includes('palette.actionDisableSingleChar'))
      expect(singleCharOption).toBeTruthy()
      await singleCharOption!.trigger('click')
      expect(singleCharShortcutsEnabled.value).toBe(false)

      await wrapper.get('input').setValue('长按')
      const holdPeekOption = wrapper
        .findAll('[role="option"]')
        .find((option) => option.text().includes('palette.actionDisableHoldPeek'))
      expect(holdPeekOption).toBeTruthy()
      await holdPeekOption!.trigger('click')
      expect(holdPeekEnabled.value).toBe(false)
      wrapper.unmount()
    } finally {
      setSingleCharShortcutsEnabled(true)
      setHoldPeekEnabled(true)
    }
  })

  it('无审计权限时不会泄漏 AI 审计入口，且权限内二级页与个人/状态页均可搜到', async () => {
    mocks.permissions = ['ROLE_TENANT_USER']
    const wrapper = render([])
    await wrapper.setProps({
      groups: [
        ...groups,
        {
          key: 'system',
          title: 'System',
          icon: { render: () => null },
          children: [{ path: '/system/ai-chat', title: 'AI' }],
        },
      ],
    })

    await wrapper.get('input').setValue('AI 审计')
    expect(wrapper.text()).not.toContain('aiChat.tabAudits')

    await wrapper.get('input').setValue('个人中心')
    expect(wrapper.text()).toContain('nav.profile')

    await wrapper.get('input').setValue('服务状态')
    expect(wrapper.text()).toContain('page.systemStatus.title')

    await wrapper.get('input').setValue('新建作业向导')
    expect(wrapper.text()).not.toContain('jobDefinitionWizard.pageTitle')
    wrapper.unmount()

    // 管理员权限下：曾因无效/重定向 accessPath 漏搜的页面均可搜到
    mocks.permissions = ['ROLE_ADMIN']
    const adminWrapper = render([])
    await adminWrapper.setProps({
      groups: [
        ...groups,
        {
          key: 'all',
          title: 'All',
          icon: { render: () => null },
          children: [
            { path: '/ops/shard-catalog', title: 'Shard' },
            { path: '/observability/job-monitoring-policies', title: 'Policies' },
            { path: '/observability/usage', title: 'Usage' },
            { path: '/jobs/definitions', title: 'JobDefs' },
          ],
        },
      ],
    })

    await adminWrapper.get('input').setValue('租户分片')
    expect(adminWrapper.text()).toContain('shardManagementCenter.tabPlacements')

    await adminWrapper.get('input').setValue('资产新鲜度')
    expect(adminWrapper.text()).toContain('alertPolicyCenter.tabFreshness')

    await adminWrapper.get('input').setValue('容量画像')
    expect(adminWrapper.text()).toContain('page.opsCapacityProfile.title')

    await adminWrapper.get('input').setValue('新建作业向导')
    expect(adminWrapper.text()).toContain('jobDefinitionWizard.pageTitle')
    adminWrapper.unmount()
  })

  it('搜索触发器与发布管理只推荐单一聚合页签入口，且保留带参数的最近访问', async () => {
    mocks.translations = {
      'page.schedulerSnapshot.title': '调度概览',
      'page.systemTriggers.title': '触发器',
      'page.configManagement.title': '配置发布与同步',
      'page.configReleases.title': '发布管理',
    }
    const wrapper = render([
      { key: 'legacy-triggers', path: '/system/triggers', title: '触发器', lastAccessAt: 10 },
      { key: 'legacy-releases', path: '/config/releases', title: '发布管理', lastAccessAt: 9 },
      {
        key: 'legacy-triggers-q',
        path: '/system/triggers?workflowCode=WF_A',
        title: '触发器',
        lastAccessAt: 8,
      },
      {
        key: 'legacy-releases-q',
        path: '/config/releases?key=KEY_A',
        title: '发布管理',
        lastAccessAt: 7,
      },
    ])
    await wrapper.setProps({
      groups: [
        {
          key: 'scheduling',
          title: '调度资源',
          icon: { render: () => null },
          children: [
            { path: '/scheduler/snapshot', title: '调度概览' },
            { path: '/system/triggers', title: '触发器', hidden: true },
          ],
        },
        {
          key: 'system',
          title: '平台管理',
          icon: { render: () => null },
          children: [
            { path: '/config/management', title: '配置发布与同步' },
            { path: '/config/releases', title: '发布管理', hidden: true },
          ],
        },
      ],
    })

    await wrapper.get('input').setValue('触发器')
    const triggerOptions = wrapper.findAll('[role="option"]')
    const plainTriggerOptions = triggerOptions.filter((el) => !el.text().includes('WF_A'))
    const paramTriggerOptions = triggerOptions.filter((el) => el.text().includes('WF_A'))
    expect(plainTriggerOptions).toHaveLength(1)
    expect(plainTriggerOptions[0].text()).toContain('触发器')
    await plainTriggerOptions[0].trigger('click')
    expect(mocks.push).toHaveBeenLastCalledWith('/scheduler/snapshot?tab=triggers')
    // 带查询参数的旧路径访问记录保留筛选条件并统一落到聚合页签
    expect(paramTriggerOptions).toHaveLength(1)
    expect(paramTriggerOptions[0].text()).toContain('触发器 · WF_A')
    await paramTriggerOptions[0].trigger('click')
    expect(mocks.push).toHaveBeenLastCalledWith(
      '/scheduler/snapshot?tab=triggers&workflowCode=WF_A',
    )

    await wrapper.get('input').setValue('发布管理')
    const releaseOptions = wrapper.findAll('[role="option"]')
    const plainReleaseOptions = releaseOptions.filter((el) => !el.text().includes('KEY_A'))
    const paramReleaseOptions = releaseOptions.filter((el) => el.text().includes('KEY_A'))
    expect(plainReleaseOptions).toHaveLength(1)
    expect(plainReleaseOptions[0].text()).toContain('发布管理')
    await plainReleaseOptions[0].trigger('click')
    expect(mocks.push).toHaveBeenLastCalledWith('/config/management?tab=releases')
    expect(paramReleaseOptions).toHaveLength(1)
    expect(paramReleaseOptions[0].text()).toContain('发布管理 · KEY_A')
    await paramReleaseOptions[0].trigger('click')
    expect(mocks.push).toHaveBeenLastCalledWith('/config/management?tab=releases&key=KEY_A')
    wrapper.unmount()
  })

  it('支持通过命令面板搜索并打开运维工具', async () => {
    const beforeSeq = operationsToolkitOpenSeq.value
    const wrapper = render()

    await wrapper.get('input').setValue('时区')
    const option = wrapper
      .findAll('[role="option"]')
      .find((el) => el.text().includes('palette.actionOperationsToolkit'))
    expect(option).toBeDefined()
    await option!.trigger('click')
    expect(operationsToolkitOpenSeq.value).toBe(beforeSeq + 1)
    wrapper.unmount()
  })
})
