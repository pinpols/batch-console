<script lang="ts" setup>
import { onMounted, ref } from 'vue'

interface NavLinkItem {
  text: string
  link: string
}

interface NavGroup {
  text: string
  items: NavLinkItem[]
}

const props = withDefaults(
  defineProps<{
    label: string
    checkUrl?: string
    checkPath?: string
    navUrl?: string
    base?: string
    screenMenu?: boolean
  }>(),
  {
    checkUrl: '/api/console/auth/check',
    checkPath: '/docs/internal/',
    navUrl: '/docs/internal/internal-nav.json',
    base: '/docs/internal/',
    screenMenu: false,
  },
)

const visible = ref(false)
const groups = ref<NavGroup[]>([])
const open = ref(false)
const screenOpen = ref(false)

function isNavGroups(value: unknown): value is NavGroup[] {
  return (
    Array.isArray(value) &&
    value.every(
      (group) =>
        typeof group === 'object' &&
        group !== null &&
        typeof (group as { text?: unknown }).text === 'string' &&
        Array.isArray((group as { items?: unknown }).items) &&
        (group as { items: unknown[] }).items.every(
          (item) =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as { text?: unknown }).text === 'string' &&
            typeof (item as { link?: unknown }).link === 'string' &&
            (item as { link: string }).link.startsWith('/'),
        ),
    )
  )
}

function resolveHref(link: string): string {
  const base = props.base.endsWith('/') ? props.base : `${props.base}/`
  return `${base}${link.replace(/^\/+/, '')}`
}

async function loadPlatformNav(): Promise<void> {
  try {
    const check = await fetch(props.checkUrl, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'X-Original-URI': props.checkPath },
    })
    if (check.status !== 204) return
    const response = await fetch(props.navUrl, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    })
    if (!response.ok) return
    const data: unknown = await response.json()
    if (!isNavGroups(data)) return
    groups.value = data
    visible.value = true
  } catch {
    visible.value = false
  }
}

onMounted(() => {
  void loadPlatformNav()
})
</script>

<template>
  <div
    v-if="visible && !screenMenu"
    class="docs-platform-nav"
    @mouseenter="open = true"
    @mouseleave="open = false"
  >
    <button
      type="button"
      class="docs-platform-nav__button"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span>{{ label }}</span>
      <span class="vpi-chevron-down docs-platform-nav__chevron" />
    </button>
    <div v-show="open" class="docs-platform-nav__menu">
      <div class="docs-platform-nav__grid">
        <section v-for="group in groups" :key="group.text" class="docs-platform-nav__group">
          <div class="docs-platform-nav__group-title">{{ group.text }}</div>
          <a
            v-for="item in group.items"
            :key="item.link"
            class="docs-platform-nav__link"
            :href="resolveHref(item.link)"
            target="_self"
          >
            {{ item.text }}
          </a>
        </section>
      </div>
      <a class="docs-platform-nav__entry" :href="base" target="_self">
        进入平台内部文档首页
      </a>
    </div>
  </div>

  <div v-else-if="visible && screenMenu" class="docs-platform-nav-screen">
    <button
      type="button"
      class="docs-platform-nav-screen__button"
      :aria-expanded="screenOpen"
      @click="screenOpen = !screenOpen"
    >
      <span>{{ label }}</span>
      <span class="vpi-plus docs-platform-nav-screen__icon" :class="{ open: screenOpen }" />
    </button>
    <div v-if="screenOpen" class="docs-platform-nav-screen__items">
      <section v-for="group in groups" :key="group.text" class="docs-platform-nav-screen__group">
        <div class="docs-platform-nav-screen__group-title">{{ group.text }}</div>
        <a
          v-for="item in group.items"
          :key="item.link"
          class="docs-platform-nav-screen__link"
          :href="resolveHref(item.link)"
          target="_self"
        >
          {{ item.text }}
        </a>
      </section>
      <a class="docs-platform-nav-screen__entry" :href="base" target="_self">
        进入平台内部文档首页
      </a>
    </div>
  </div>
</template>
