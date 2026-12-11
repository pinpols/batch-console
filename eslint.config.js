import vue from 'eslint-plugin-vue'
import tseslint from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'
import vueParser from 'vue-eslint-parser'
import prettier from 'eslint-config-prettier'
import globals from 'globals'
import { readFileSync } from 'node:fs'

// 从 unplugin-auto-import 生成的 dts 解析自动注入的全局名,
// 让 no-undef 不误报 computed / ref / onMounted 等(它们在 SFC 里看似未声明)。
// CI 上 `npm ci` 后 auto-imports.d.ts 还没生成(只有 vite dev/build 才生成),
// fallback 给硬编码的 vue/vue-router/pinia 常用 auto-import 列表,跟 vite.config.ts
// AutoImport({imports: ['vue', 'vue-router', 'pinia']}) 配置对齐。
const AUTO_IMPORT_FALLBACK = [
  // Vue 自动导入
  'computed', 'ref', 'reactive', 'readonly', 'shallowRef', 'shallowReactive',
  'watch', 'watchEffect', 'watchPostEffect', 'watchSyncEffect', 'nextTick',
  'onMounted', 'onUnmounted', 'onBeforeMount', 'onBeforeUnmount', 'onUpdated',
  'onBeforeUpdate', 'onActivated', 'onDeactivated', 'onErrorCaptured',
  'onRenderTracked', 'onRenderTriggered', 'onServerPrefetch',
  'provide', 'inject', 'defineComponent', 'defineAsyncComponent', 'defineCustomElement',
  'h', 'createApp', 'getCurrentInstance', 'useAttrs', 'useSlots', 'useCssModule',
  'toRef', 'toRefs', 'toRaw', 'markRaw', 'isRef', 'isReactive', 'isReadonly', 'isProxy',
  'unref', 'customRef', 'triggerRef', 'effectScope', 'getCurrentScope', 'onScopeDispose',
  // Vue Router 自动导入
  'useRouter', 'useRoute', 'useLink', 'onBeforeRouteUpdate', 'onBeforeRouteLeave',
  // Pinia 自动导入
  'defineStore', 'storeToRefs', 'createPinia', 'setActivePinia', 'getActivePinia',
  'acceptHMRUpdate', 'mapStores', 'mapState', 'mapWritableState', 'mapActions',
]
function parseAutoImports() {
  try {
    const txt = readFileSync('./src/types/auto-imports.d.ts', 'utf8')
    return Object.fromEntries(
      [...txt.matchAll(/^\s*const\s+(\w+):/gm)].map((m) => [m[1], 'readonly']),
    )
  } catch {
    // dts 缺(CI npm ci 后 vite 还没跑过):用硬编码 fallback,跟 vite.config.ts 对齐
    return Object.fromEntries(AUTO_IMPORT_FALLBACK.map((n) => [n, 'readonly']))
  }
}
const autoImportGlobals = parseAutoImports()

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'src/types/auto-imports.d.ts',
      'src/types/components.d.ts',
      'tools/docs-bridge/**/.vitepress/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx,vue}'],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tsParser,
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
      globals: {
        ...globals.browser,
        ...globals.es2024,
        ...autoImportGlobals,
        __APP_VERSION__: 'readonly',
      },
    },
    plugins: {
      vue,
      '@typescript-eslint': tseslint,
    },
    rules: {
      ...vue.configs['flat/recommended'].rules,
      ...prettier.rules,
      'vue/multi-word-component-names': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-expect-error': 'allow-with-description',
          minimumDescriptionLength: 6,
        },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      // 禁用原生 v-html：统一走 v-safe-html（内部用 DOMPurify 过滤）
      'vue/no-v-html': 'error',
    },
  },
  {
    // .vue 兜底:vue-tsc 在 <script setup> 漏检未声明引用
    // (例:ProTable :error="loadError" + loadError.value = null 但忘 const loadError = ref())
    // plain tsc 能抓但 vue-tsc 漏过的场景由 no-undef 兜住,避免再翻车成运行时 ReferenceError
    files: ['**/*.vue'],
    rules: {
      'no-undef': 'error',
    },
  },
  {
    // 生产代码禁非空断言 (!.)、裸 axios 与未净化 DOM HTML 写入，把 AGENTS.md 安全与类型红线固化为硬门禁
    files: ['src/**/*.{ts,tsx,vue}'],
    ignores: ['**/*.test.ts', '**/*.spec.ts', 'src/types/api.generated.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='innerHTML']:not([right.type='Literal'][right.value='']):not([right.type='CallExpression'][right.callee.name='purifyHtml'])",
          message:
            '写入 innerHTML 必须先经 purifyHtml() 净化，或显式清空为空字符串 ""（AGENTS.md HTML 安全红线）。',
        },
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='outerHTML']",
          message: '禁止直接写入 outerHTML，请使用 Vue 模板或 v-safe-html。',
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: '禁止直接调用 insertAdjacentHTML，请使用 Vue 模板或 v-safe-html。',
        },
        {
          selector:
            "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
          message: '禁止调用 document.write / document.writeln。',
        },
      ],
    },
  },
  {
    // AGENTS.md 红线：除 src/api/** 外禁止运行时导入裸 axios（允许 import type）；
    // 认证由 HttpOnly Cookie 处理，禁止在业务代码中自行构造 Authorization 请求头。
    files: ['src/**/*.{ts,tsx,vue}'],
    ignores: ['**/*.test.ts', '**/*.spec.ts', 'src/api/**', 'src/locales/**', 'src/types/api.generated.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'axios',
              allowTypeImports: true,
              message:
                '除 src/api/* 外禁止运行时导入 axios，请改用领域 API 与统一 client.ts（允许 import type）。',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='innerHTML']:not([right.type='Literal'][right.value='']):not([right.type='CallExpression'][right.callee.name='purifyHtml'])",
          message:
            '写入 innerHTML 必须先经 purifyHtml() 净化，或显式清空为空字符串 ""（AGENTS.md HTML 安全红线）。',
        },
        {
          selector:
            "AssignmentExpression[left.type='MemberExpression'][left.property.name='outerHTML']",
          message: '禁止直接写入 outerHTML，请使用 Vue 模板或 v-safe-html。',
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: '禁止直接调用 insertAdjacentHTML，请使用 Vue 模板或 v-safe-html。',
        },
        {
          selector:
            "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
          message: '禁止调用 document.write / document.writeln。',
        },
        {
          selector:
            "Property[key.name='Authorization'], Property[key.value='Authorization'], MemberExpression[property.name='Authorization'], MemberExpression[property.value='Authorization']",
          message:
            '认证由后端 HttpOnly Cookie 处理，前端禁止自行构造或读取 Authorization 请求头（AGENTS.md 认证红线）。',
        },
      ],
    },
  },
]
