import vue from 'eslint-plugin-vue'
import tseslint from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'
import vueParser from 'vue-eslint-parser'
import prettier from 'eslint-config-prettier'
import globals from 'globals'
// 使用与 vite.config.ts AutoImport({ imports: ['vue', 'vue-router', 'pinia'] }) 严格对齐的确定性列表，
// 不再读取本地 vite dev 生成的 src/types/auto-imports.d.ts（该文件会混入 ElementPlusResolver 的 ElMessage 等，
// 导致本地 lint 通过但干净 CI 报 no-undef）。
const AUTO_IMPORT_GLOBALS = [
  // Vue 自动导入
  'computed',
  'ref',
  'reactive',
  'readonly',
  'shallowRef',
  'shallowReactive',
  'watch',
  'watchEffect',
  'watchPostEffect',
  'watchSyncEffect',
  'nextTick',
  'onMounted',
  'onUnmounted',
  'onBeforeMount',
  'onBeforeUnmount',
  'onUpdated',
  'onBeforeUpdate',
  'onActivated',
  'onDeactivated',
  'onErrorCaptured',
  'onRenderTracked',
  'onRenderTriggered',
  'onServerPrefetch',
  'provide',
  'inject',
  'defineComponent',
  'defineAsyncComponent',
  'defineCustomElement',
  'h',
  'createApp',
  'getCurrentInstance',
  'useAttrs',
  'useSlots',
  'useCssModule',
  'toRef',
  'toRefs',
  'toRaw',
  'markRaw',
  'isRef',
  'isReactive',
  'isReadonly',
  'isProxy',
  'unref',
  'customRef',
  'triggerRef',
  'effectScope',
  'getCurrentScope',
  'onScopeDispose',
  // Vue Router 自动导入
  'useRouter',
  'useRoute',
  'useLink',
  'onBeforeRouteUpdate',
  'onBeforeRouteLeave',
  // Pinia 自动导入
  'defineStore',
  'storeToRefs',
  'createPinia',
  'setActivePinia',
  'getActivePinia',
  'acceptHMRUpdate',
  'mapStores',
  'mapState',
  'mapWritableState',
  'mapActions',
]
const autoImportGlobals = Object.fromEntries(AUTO_IMPORT_GLOBALS.map((n) => [n, 'readonly']))

// AGENTS.md 生产代码 HTML 安全与持久化键红线（共用一份定义，避免不同规则块覆盖漂移）
const PROD_SECURITY_RESTRICTED_SYNTAX = [
  {
    selector:
      "AssignmentExpression[left.type='MemberExpression'][left.property.name='innerHTML']:not([right.type='Literal'][right.value='']):not([right.type='CallExpression'][right.callee.name='purifyHtml'])",
    message:
      '写入 innerHTML 必须先经 purifyHtml() 净化，或显式清空为空字符串 ""（AGENTS.md HTML 安全红线）。',
  },
  {
    selector: "AssignmentExpression[left.type='MemberExpression'][left.property.name='outerHTML']",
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
      "CallExpression[callee.object.name=/^(localStorage|sessionStorage)$/][callee.property.name=/^(getItem|setItem|removeItem)$/][arguments.0.type='Literal']",
    message:
      '禁止在生产代码硬写 localStorage/sessionStorage 字符串键名，请统一从 @/constants/storageKeys（STORAGE_KEYS）引用。',
  },
  {
    selector:
      "CallExpression[callee.object.name=/^(localStorage|sessionStorage)$/][callee.property.name=/^(getItem|setItem|removeItem)$/][arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0]",
    message:
      '禁止在生产代码使用模板字符串硬写 localStorage/sessionStorage 键名，请统一从 @/constants/storageKeys（STORAGE_KEYS）引用。',
  },
  {
    selector:
      "CallExpression[callee.object.name=/^(localStorage|sessionStorage)$/][callee.property.name=/^(getItem|setItem|removeItem)$/][arguments.0.type='TemplateLiteral'][arguments.0.quasis.0.value.raw!='']",
    message:
      '禁止在生产代码硬写 localStorage/sessionStorage 键名前缀，请统一从 @/constants/storageKeys（STORAGE_KEYS）引用。',
  },
  {
    selector:
      "Property[key.name=/^authorization$/i], Property[key.value=/^authorization$/i], MemberExpression[property.name=/^authorization$/i], MemberExpression[property.value=/^authorization$/i], CallExpression[callee.property.name=/^(set|append|has|get|delete)$/][arguments.0.type='Literal'][arguments.0.value=/^authorization$/i]",
    message:
      '认证由后端 HttpOnly Cookie 处理，前端禁止自行构造或读取 Authorization 请求头（AGENTS.md 认证红线）。',
  },
]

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
    // 生产代码禁非空断言 (!.)、裸 axios、硬写存储键与未净化 DOM HTML 写入，把 AGENTS.md 安全与类型红线固化为硬门禁
    files: ['src/**/*.{ts,tsx,vue}'],
    ignores: ['**/*.test.ts', '**/*.spec.ts', 'src/types/api.generated.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'error',
      'no-restricted-syntax': ['error', ...PROD_SECURITY_RESTRICTED_SYNTAX],
    },
  },
  {
    // AGENTS.md 红线：除 src/api/** 外禁止运行时导入裸 axios（允许 import type）。
    // Authorization 请求头红线已上移至 PROD_SECURITY_RESTRICTED_SYNTAX，覆盖包含 src/api/** 在内的全部生产源码。
    files: ['src/**/*.{ts,tsx,vue}'],
    ignores: [
      '**/*.test.ts',
      '**/*.spec.ts',
      'src/api/**',
      'src/locales/**',
      'src/types/api.generated.ts',
    ],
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
    },
  },
]
