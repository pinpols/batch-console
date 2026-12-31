<template>
  <component :is="embedded ? 'div' : PageContainer" :class="embedded ? 'role-page' : ''">
    <PageHeader v-if="!embedded">
      <template #actions>
        <el-button
          :icon="Refresh"
          :loading="refreshing || refreshAction.loading.value"
          @click="refreshAction.run(refreshProfile)"
        >
          {{ t('userRole.btnRefreshLogin') }}
        </el-button>
      </template>
    </PageHeader>

    <div class="role-layout">
      <!-- 顶部单行收口概览条：角色 + 账号租户 + 能力档分段指示 + 已授权标签 + 刷新按钮 -->
      <section class="role-strip" aria-labelledby="role-summary-title">
        <div class="role-strip__left">
          <span class="role-strip__badge" aria-hidden="true">
            <ShieldCheck :size="16" />
          </span>
          <div class="role-strip__identity">
            <div class="role-strip__title-row">
              <h2 id="role-summary-title">{{ formalRoleLabel }}</h2>
              <el-tag
                v-for="permissionName in visiblePermissionTags"
                :key="permissionName"
                size="small"
                effect="plain"
                type="primary"
              >
                {{ permissionName }}
              </el-tag>
              <el-tag v-if="extraPermissionCount > 0" size="small" effect="plain" type="info">
                +{{ extraPermissionCount }}
              </el-tag>
            </div>
            <div class="role-strip__meta">
              <span>{{ currentUser?.username || '—' }}</span>
              <span class="role-strip__dot" aria-hidden="true">·</span>
              <span>{{ t('userRole.fieldTenant') }}：{{ tenant.tenantId || '—' }}</span>
              <span class="role-strip__dot" aria-hidden="true">·</span>
              <span>
                {{
                  t('userRole.groupAccessCount', {
                    allowed: totalAllowedCount,
                    total: accessNodeCount,
                  })
                }}
              </span>
            </div>
          </div>
        </div>

        <div class="role-strip__right">
          <!-- 界面能力档分段指示器 + 悬停说明，消除占屏解释文字 -->
          <div class="role-tier">
            <el-tooltip :content="t('userRole.roleChainHint')" :trigger-keys="[]" placement="top">
              <span class="role-tier__label" tabindex="0">
                {{ t('userRole.fieldRoleChain') }}
                <CircleHelp :size="13" aria-hidden="true" />
              </span>
            </el-tooltip>
            <div class="role-tier__pills" role="list">
              <span
                v-for="role in roleOrder"
                :key="role"
                role="listitem"
                class="role-tier__pill"
                :class="{ 'is-active': role === currentRole }"
              >
                {{ roleLabel(role) }}
              </span>
            </div>
          </div>

          <el-button
            v-if="embedded"
            size="small"
            :icon="Refresh"
            :loading="refreshing || refreshAction.loading.value"
            @click="refreshAction.run(refreshProfile)"
          >
            {{ t('userRole.btnRefreshLogin') }}
          </el-button>
        </div>
      </section>

      <!-- 主体：成熟控制台标准 Master-Detail 左右分栏权限矩阵，一屏满格无空白 -->
      <section class="access-split" aria-labelledby="access-matrix-title">
        <!-- 左侧分组导航栏 -->
        <aside class="access-split__nav">
          <div class="access-split__search">
            <el-input
              v-model="accessFilter"
              clearable
              size="small"
              :prefix-icon="Search"
              :placeholder="t('userRole.filterAccessTree')"
              :aria-label="t('userRole.filterAccessTree')"
            />
          </div>

          <nav class="access-nav-list" :aria-label="t('userRole.sectionAccessTree')">
            <button
              type="button"
              class="access-nav-item"
              :class="{ 'is-active': selectedGroupId === ALL_GROUP_ID }"
              @click="selectedGroupId = ALL_GROUP_ID"
            >
              <span class="access-nav-item__label">{{ t('common.all') }}</span>
              <span class="access-nav-item__count">
                {{ totalAllowedCount }}/{{ accessNodeCount }}
              </span>
            </button>

            <button
              v-for="group in accessGroups"
              :key="group.id"
              type="button"
              class="access-nav-item"
              :class="{ 'is-active': selectedGroupId === group.id }"
              @click="selectedGroupId = group.id"
            >
              <span class="access-nav-item__label">{{ group.label }}</span>
              <span
                class="access-nav-item__count"
                :class="{ 'is-warn': group.allowedCount < group.children.length }"
              >
                {{ group.allowedCount }}/{{ group.children.length }}
              </span>
            </button>
          </nav>
        </aside>

        <!-- 右侧明细权限表格 -->
        <div class="access-split__detail">
          <header class="access-detail__header">
            <div class="access-detail__title">
              <h2 id="access-matrix-title">{{ activeGroupTitle }}</h2>
              <el-tag size="small" effect="plain" type="info">
                {{ t('userRole.matrixCount', { n: displayedItems.length }) }}
              </el-tag>
            </div>
            <span class="access-detail__summary">
              {{
                t('userRole.groupAccessCount', {
                  allowed: displayedAllowedCount,
                  total: displayedItems.length,
                })
              }}
            </span>
          </header>

          <div class="access-table-wrap">
            <EmptyState v-if="displayedItems.length === 0" :description="t('common.noData')" />

            <div v-else class="access-table" role="table">
              <div class="access-table__row access-table__row--head" role="row">
                <span role="columnheader">{{ t('userRole.sectionAccessTree') }}</span>
                <span role="columnheader">{{ t('userRole.fieldRoleChain') }}</span>
                <span class="access-table__col-end" role="columnheader">{{
                  t('userRole.sectionLoginStatus')
                }}</span>
              </div>

              <div
                v-for="item in displayedItems"
                :key="item.id"
                class="access-table__row"
                role="row"
              >
                <div class="access-table__main" role="cell">
                  <span class="access-table__name">{{ item.label }}</span>
                  <code class="access-table__path">{{ item.path }}</code>
                  <el-tag
                    v-if="selectedGroupId === ALL_GROUP_ID"
                    size="small"
                    effect="plain"
                    type="info"
                  >
                    {{ item.groupLabel }}
                  </el-tag>
                  <el-tag v-if="item.hidden" size="small" effect="plain" type="warning">
                    {{ t('userRole.hiddenMenu') }}
                  </el-tag>
                </div>

                <div class="access-table__req" role="cell">
                  <el-tag v-if="item.requiredRole" size="small" effect="plain" type="info">
                    {{ roleLabel(item.requiredRole) }}
                  </el-tag>
                  <span
                    v-if="item.requiredAuthorities"
                    class="access-table__auth"
                    :title="item.requiredAuthorities.join(', ')"
                  >
                    {{ item.requiredAuthorities.join(', ') }}
                  </span>
                </div>

                <div class="access-table__col-end" role="cell">
                  <span
                    class="access-status-pill"
                    :class="item.allowed ? 'is-allowed' : 'is-denied'"
                  >
                    <span class="access-status-pill__dot" aria-hidden="true" />
                    {{ item.allowed ? t('userRole.accessAllowed') : t('userRole.accessDenied') }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { CircleHelp, RefreshCw as Refresh, Search, ShieldCheck } from '@lucide/vue'
  import { useRefreshAction } from '@/composables/useRefreshAction'
  import { navigationGroups, navigationItemTitleKey } from '@/constants/navigation'
  import {
    authorityRoleLabelKeyMap,
    resolveAuthorityRole,
    roleLabelKeyMap,
    roleOrder,
  } from '@/constants/role'
  import { useAuthStore } from '@/stores/auth'
  import { usePermissionStore } from '@/stores/permission'
  import { useTenantStore } from '@/stores/tenant'
  import type { Role } from '@/types'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import EmptyState from '@/components/common/EmptyState.vue'

  interface AccessItemNode {
    id: string
    groupId: string
    groupLabel: string
    label: string
    path: string
    requiredRole?: Role
    requiredAuthorities?: string[]
    allowed: boolean
    hidden: boolean
  }

  interface AccessGroupNode {
    id: string
    label: string
    children: AccessItemNode[]
    allowedCount: number
  }

  const ALL_GROUP_ID = '__all__'

  const { t, te } = useI18n({ useScope: 'global' })
  const refreshAction = useRefreshAction()

  const auth = useAuthStore()
  const permission = usePermissionStore()
  const tenant = useTenantStore()
  const refreshing = ref(false)
  const accessFilter = ref('')
  const selectedGroupId = ref<string>(ALL_GROUP_ID)

  const currentUser = computed(() => auth.userInfo)
  const currentRole = computed<Role | undefined>(() => currentUser.value?.role ?? undefined)
  const permissionList = computed(() => currentUser.value?.permissions ?? [])
  const visiblePermissionTags = computed(() => permissionList.value.slice(0, 3))
  const extraPermissionCount = computed(() =>
    Math.max(permissionList.value.length - visiblePermissionTags.value.length, 0),
  )
  const formalRoleLabel = computed(() => {
    const role = resolveAuthorityRole(permissionList.value)
    return role ? t(authorityRoleLabelKeyMap[role]) : t('userRole.roleUnset')
  })
  const visibleAccessPaths = computed(() => {
    const paths = permission.visibleGroups.flatMap((group) =>
      group.children.map((item) => item.path),
    )
    return new Set(paths)
  })

  const accessGroups = computed<AccessGroupNode[]>(() =>
    navigationGroups.map((group) => {
      const groupLabel = t(`nav.group.${group.key}`)
      const children = group.children.map((item) => {
        const titleKey = navigationItemTitleKey(item)
        return {
          id: item.path,
          groupId: group.key,
          groupLabel,
          label: te(titleKey) ? t(titleKey) : item.title,
          path: item.path,
          requiredRole: item.minRole ?? group.minRole,
          requiredAuthorities: item.authorities,
          allowed: visibleAccessPaths.value.has(item.path),
          hidden: item.hidden === true,
        }
      })
      return {
        id: group.key,
        label: groupLabel,
        allowedCount: children.filter((child) => child.allowed).length,
        children,
      }
    }),
  )

  const accessNodeCount = computed(() =>
    accessGroups.value.reduce((total, group) => total + group.children.length, 0),
  )

  const totalAllowedCount = computed(() =>
    accessGroups.value.reduce((total, group) => total + group.allowedCount, 0),
  )

  const activeGroupTitle = computed(() => {
    if (selectedGroupId.value === ALL_GROUP_ID) return t('userRole.sectionAccessTree')
    const found = accessGroups.value.find((group) => group.id === selectedGroupId.value)
    return found ? found.label : t('userRole.sectionAccessTree')
  })

  const displayedItems = computed<AccessItemNode[]>(() => {
    const query = accessFilter.value.trim().toLocaleLowerCase()
    const baseItems =
      selectedGroupId.value === ALL_GROUP_ID
        ? accessGroups.value.flatMap((group) => group.children)
        : (accessGroups.value.find((group) => group.id === selectedGroupId.value)?.children ?? [])
    if (!query) return baseItems
    return baseItems.filter(
      (item) =>
        item.label.toLocaleLowerCase().includes(query) ||
        item.path.toLocaleLowerCase().includes(query) ||
        item.groupLabel.toLocaleLowerCase().includes(query),
    )
  })

  const displayedAllowedCount = computed(
    () => displayedItems.value.filter((item) => item.allowed).length,
  )

  function roleLabel(role?: Role) {
    return role ? t(roleLabelKeyMap[role]) : t('userRole.roleUnset')
  }

  async function refreshProfile() {
    refreshing.value = true
    try {
      await auth.fetchMe()
      ElMessage.success(t('userRole.loginRefreshedToast'))
    } finally {
      refreshing.value = false
    }
  }
</script>

<style scoped>
  .role-page {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .role-layout {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  /* 顶部单行收口概览条 */
  .role-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px 16px;
    padding: 12px 16px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: color-mix(in srgb, var(--color-bg-subtle) 55%, var(--color-bg-card));
  }

  .role-strip__left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .role-strip__badge {
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    display: inline-grid;
    place-items: center;
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
  }

  .role-strip__identity {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .role-strip__title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 8px;
  }

  .role-strip__title-row h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .role-strip__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .role-strip__dot {
    color: var(--color-text-tertiary);
  }

  .role-strip__right {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .role-tier {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .role-tier__label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--color-text-tertiary);
    cursor: help;
  }

  .role-tier__pills {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .role-tier__pill {
    padding: 3px 9px;
    border-radius: calc(var(--radius-control) - 2px);
    font-size: 11.5px;
    color: var(--color-text-tertiary);
  }

  .role-tier__pill.is-active {
    background: var(--color-bg-card);
    color: var(--color-success-text);
    font-weight: 600;
    box-shadow: var(--shadow-sm);
  }

  /* 左右分栏 Master-Detail 权限矩阵：按 flex 高度链自然贴合视口底部，避免 100vh 魔数在动态横幅下裁切 */
  .access-split {
    flex: 1 1 0%;
    display: grid;
    grid-template-columns: 224px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    min-height: 480px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .access-split__nav {
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 60%, var(--color-bg-card));
    min-height: 0;
  }

  .access-split__search {
    padding: 10px 10px 8px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .access-nav-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px;
    overflow-y: auto;
    min-height: 0;
  }

  .access-nav-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    padding: 7px 10px;
    border: none;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
  }

  .access-nav-item:hover {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .access-nav-item.is-active {
    background: color-mix(in srgb, var(--color-primary) 11%, var(--color-bg-card));
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .access-nav-item__label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .access-nav-item__count {
    flex: none;
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
  }

  .access-nav-item.is-active .access-nav-item__count {
    color: var(--color-primary-text);
  }

  .access-nav-item__count.is-warn {
    color: var(--color-danger-text);
    font-weight: 600;
  }

  /* 右侧明细表 */
  .access-split__detail {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .access-detail__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    flex-shrink: 0;
  }

  .access-detail__title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .access-detail__title h2 {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .access-detail__summary {
    font-size: 12px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .access-table-wrap {
    flex: 1 1 auto;
    overflow-y: auto;
    min-height: 0;
  }

  .access-table {
    display: flex;
    flex-direction: column;
  }

  .access-table__row {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1.65fr) 84px;
    gap: 12px;
    align-items: center;
    min-height: 38px;
    padding: 6px 16px;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 65%, transparent);
  }

  .access-table__row:hover:not(.access-table__row--head) {
    background: color-mix(in srgb, var(--color-bg-subtle) 65%, transparent);
  }

  .access-table__row--head {
    position: sticky;
    top: 0;
    z-index: 1;
    min-height: 34px;
    padding: 6px 16px;
    background: var(--color-bg-subtle);
    border-bottom: 1px solid var(--color-border-light);
    font-size: 11.5px;
    font-weight: 600;
    color: var(--color-text-tertiary);
  }

  .access-table__main {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .access-table__name {
    flex: none;
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text-primary);
    white-space: nowrap;
  }

  .access-table__path {
    min-width: 0;
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .access-table__req {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .access-table__auth {
    min-width: 0;
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .access-table__col-end {
    display: flex;
    justify-content: flex-end;
  }

  .access-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 500;
    white-space: nowrap;
  }

  .access-status-pill__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .access-status-pill.is-allowed {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
  }

  .access-status-pill.is-denied {
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 13%, transparent);
  }

  @media (max-width: 860px) {
    .access-split {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto;
      height: auto;
      max-height: none;
    }

    .access-split__nav {
      border-right: none;
      border-bottom: 1px solid var(--color-border-light);
    }

    .access-nav-list {
      flex-direction: row;
      flex-wrap: wrap;
    }

    .access-nav-item {
      width: auto;
    }

    .access-table__row {
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .access-table__req {
      display: none;
    }
  }
</style>
