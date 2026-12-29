<template>
  <div class="m-page m-desktop-only">
    <div class="m-card m-desktop-only__panel">
      <div class="m-desktop-only__icon" aria-hidden="true">
        <MonitorSmartphone :size="26" />
      </div>
      <h1>{{ t('mobile.desktopOnly.title') }}</h1>
      <span v-if="targetPageTitle" class="m-chip m-chip--info m-desktop-only__target">
        {{ t('mobile.desktopOnly.targetPage', { name: targetPageTitle }) }}
      </span>
      <p>{{ t('mobile.desktopOnly.description') }}</p>
      <div class="m-desktop-only__actions">
        <button type="button" class="m-btn m-btn--primary" @click="openDesktop">
          {{ t('mobile.desktopOnly.openDesktop') }}
        </button>
        <button type="button" class="m-btn m-btn--plain-primary" @click="copyDesktopLink">
          <Copy :size="15" aria-hidden="true" />
          <span>{{ t('mobile.desktopOnly.copyLink') }}</span>
        </button>
        <button type="button" class="m-btn" @click="goMobileHome">
          {{ t('mobile.desktopOnly.backHome') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import { Copy, MonitorSmartphone } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()

  const redirectRaw = computed(() => {
    const raw = route.query.redirect
    return typeof raw === 'string' && raw.startsWith('/') ? raw : '/'
  })

  /** 拆解原桌面地址的路径、查询参数与锚点，合并 desktop=1 时完整保留原有筛选条件。 */
  const desktopLocation = computed(() => {
    const raw = redirectRaw.value
    const hashIdx = raw.indexOf('#')
    const hash = hashIdx >= 0 ? raw.slice(hashIdx) : ''
    const beforeHash = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw
    const queryIdx = beforeHash.indexOf('?')
    const path = queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash
    const search = queryIdx >= 0 ? beforeHash.slice(queryIdx + 1) : ''
    const query: LocationQueryRaw = {}
    if (search) {
      const params = new URLSearchParams(search)
      for (const key of new Set(params.keys())) {
        const all = params.getAll(key)
        query[key] = all.length > 1 ? all : (all[0] ?? '')
      }
    }
    query.desktop = '1'
    return { path: path || '/', query, hash }
  })

  const targetPageTitle = computed(() => {
    const loc = desktopLocation.value
    if (loc.path === '/') return ''
    try {
      const resolved = router.resolve(loc)
      const titleKey = resolved.meta?.titleKey
      if (typeof titleKey === 'string' && titleKey && te(titleKey)) {
        return t(titleKey)
      }
      const title = resolved.meta?.title
      if (typeof title === 'string' && title.trim()) return title.trim()
    } catch {
      /* 未命中路由表时回退显示路径 */
    }
    return loc.path
  })

  function openDesktop() {
    void router.push(desktopLocation.value)
  }

  async function copyDesktopLink() {
    const href = router.resolve(desktopLocation.value).href
    const fullUrl =
      typeof window !== 'undefined' ? new URL(href, window.location.origin).toString() : href
    const ok = await copyText(fullUrl)
    if (ok) ElMessage.success(t('common.copied'))
    else ElMessage.error(t('mobile.common.copyFail'))
  }

  function goMobileHome() {
    void router.push('/m/ops/summary')
  }
</script>

<style scoped>
  .m-desktop-only {
    min-height: 100%;
    display: grid;
    place-items: center;
    padding: 32px 18px;
  }

  .m-desktop-only__panel {
    width: 100%;
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 12px;
    padding: 28px 22px;
    border-radius: 20px;
  }

  .m-desktop-only__icon {
    width: 56px;
    height: 56px;
    display: grid;
    place-items: center;
    border-radius: 16px;
    color: var(--ios-blue);
    background: color-mix(in srgb, var(--ios-blue) 12%, transparent);
  }

  .m-desktop-only h1 {
    margin: 4px 0 0;
    color: var(--ios-label-primary);
    font-size: 19px;
    font-weight: 700;
  }

  .m-desktop-only p {
    margin: 0;
    color: var(--ios-label-secondary);
    font-size: 13.5px;
    line-height: 1.6;
  }

  .m-desktop-only__actions {
    width: 100%;
    display: grid;
    gap: 10px;
    margin-top: 8px;
  }

  .m-desktop-only__actions .m-btn {
    width: 100%;
    min-height: 44px;
  }
</style>
