import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectUiAntipatternsInFile } from '../lib/ui-antipatterns-guard.mjs'

test('拦截静态 show-overflow-tooltip 列内嵌 CopyableText，放行动态互斥与自闭合前序列', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template>
  <el-table-column prop="code" show-overflow-tooltip>
    <template #default="{ row }"><CopyableText :text="row.code" /></template>
  </el-table-column>
</template>`,
  })
  assert.equal(blocked.length, 1)
  assert.equal(blocked[0].rule, 'copyable-inside-overflow-tooltip')

  const allowedSelfClosingAndDynamic = inspectUiAntipatternsInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template>
  <el-table-column prop="name" show-overflow-tooltip />
  <el-table-column prop="code">
    <template #default="{ row }"><CopyableText :text="row.code" /></template>
  </el-table-column>
  <el-table-column :show-overflow-tooltip="!col.inspect">
    <template #default="{ row }"><CopyableText v-if="col.inspect" :text="row.id" /></template>
  </el-table-column>
</template>`,
  })
  assert.equal(allowedSelfClosingAndDynamic.length, 0)
})

test('拦截业务视图裸 el-pagination，放行共享 TablePagerBar 与公共组件目录', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoList.vue',
    text: `<template><el-pagination :total="10" /></template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'bare-el-pagination'),
    true,
  )

  const allowedCommon = inspectUiAntipatternsInFile({
    file: 'src/components/table/TablePagerBar.vue',
    text: `<template><el-pagination :total="10" /></template>`,
  })
  assert.equal(allowedCommon.length, 0)
})

test('拦截移动端原生 select、桌面 DAG 嵌入与缺失 inert 的叠卡折叠体，放行合规实现', () => {
  const blockedSelect = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MJobs.vue',
    text: `<template><select><option>A</option></select></template>`,
  })
  assert.equal(
    blockedSelect.some((f) => f.rule === 'mobile-native-select'),
    true,
  )

  const blockedDag = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MWorkflow.vue',
    text: `<script setup>\nimport DagCanvas from '@/views/workflow/designer/canvas/DagCanvas.vue'\n</script>`,
  })
  assert.equal(
    blockedDag.some((f) => f.rule === 'mobile-desktop-dag-embed'),
    true,
  )

  const blockedWallet = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MJobs.vue',
    text: `<template><div class="m-wallet-card__collapse"><div /></div></template>`,
  })
  assert.equal(
    blockedWallet.some((f) => f.rule === 'mobile-wallet-missing-inert'),
    true,
  )

  const allowedWallet = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MJobs.vue',
    text: `<template><div class="m-wallet-card__collapse" :aria-hidden="!open" :inert="!open"><div class="m-wallet-card__collapse-inner" /></div></template>`,
  })
  assert.equal(allowedWallet.length, 0)
})

test('全量拦截 el-tooltip 包裹按钮漏 trigger-keys（不依赖增量行范围），放行已配置 :trigger-keys="[]"', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template>\n  <el-tooltip content="刷新">\n    <el-button>刷新</el-button>\n  </el-tooltip>\n</template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'tooltip-button-missing-trigger-keys'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template>\n  <el-tooltip :content="t('common.refresh')" :trigger-keys="[]">\n    <el-button>{{ t('common.refresh') }}</el-button>\n  </el-tooltip>\n</template>`,
  })
  assert.equal(allowed.length, 0)
})

test('全量拦截业务视图使用原生 JSON.parse（不依赖增量行范围），放行显式豁免注释', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/system/Demo.vue',
    text: `<template><div /></template>\n<script setup lang="ts">\nconst obj = JSON.parse(raw)\n</script>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'raw-json-parse-in-view'),
    true,
  )

  const exempt = inspectUiAntipatternsInFile({
    file: 'src/views/system/Demo.vue',
    text: `<template><div /></template>\n<script setup lang="ts">\n/* json-parse-safe: 仅解析本地布局布尔配置，不含长整型 ID */\nconst obj = JSON.parse(raw)\n</script>`,
  })
  assert.equal(exempt.length, 0)
})

test('拦截业务模板中裸写中文文案，放行 t() 与语言切换单字中', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div>直接写死中文</div></template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'raw-chinese-in-template'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div>{{ t('ops.title') }}<span>中</span></div></template>`,
  })
  assert.equal(allowed.length, 0)
})

test('拦截非行内表单固定宽度、el-input-number 漏 controls-position="right" 与 el-descriptions 私自覆写 label-width', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/system/Demo.vue',
    text: `<template>
      <el-form label-position="top">
        <el-form-item :label="t('a')">
          <el-date-picker v-model="d" class="query-w-220" />
        </el-form-item>
        <el-form-item :label="t('b')">
          <el-input-number v-model="n" :min="0" />
        </el-form-item>
      </el-form>
      <el-descriptions :column="2" :label-width="104" border />
    </template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'form-control-fixed-width-in-vertical-form'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'input-number-missing-controls-right'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'descriptions-label-width-override'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/system/Demo.vue',
    text: `<template>
      <el-form inline class="query-form">
        <el-form-item :label="t('a')">
          <el-date-picker v-model="d" class="query-w-220" />
        </el-form-item>
      </el-form>
      <el-form label-position="top">
        <el-form-item :label="t('b')">
          <el-date-picker v-model="d" class="query-w-full" />
        </el-form-item>
        <el-form-item :label="t('c')">
          <el-input-number v-model="n" :min="0" controls-position="right" />
        </el-form-item>
      </el-form>
      <el-descriptions :column="2" border size="small" />
    </template>`,
  })
  assert.equal(allowed.length, 0)
})

test('阻断移动端直接导入桌面 @/views/**/*.vue 组件或嵌入桌面重型容器，支持显式豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MDemo.vue',
    text: `<template>
      <SectionCard><el-table /><el-descriptions /></SectionCard>
    </template>
    <script setup lang="ts">
      import DesktopPanel from '@/views/system/components/DesktopPanel.vue'
    </script>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'mobile-desktop-view-vue-import'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'mobile-desktop-heavy-widget'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MDemo.vue',
    text: `<template>
      <div class="m-card" />
    </template>
    <script setup lang="ts">
      /* mobile-desktop-view-ok: 三屏响应式共用组件 */
      import SharedOffline from '@/views/system/components/SystemStatusOfflinePanel.vue'
    </script>`,
  })
  assert.equal(allowed.length, 0)
})

test('拦截移动端路由页多根节点、Teleport to body 与覆盖 .m-tabs 吸顶定位，支持合规写法与显式豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MDemo.vue',
    text: `<template>
      <div v-if="offline">A</div>
      <div v-else>
        <Teleport to="body"><div>modal</div></Teleport>
      </div>
    </template>
    <style scoped>
      .m-tabs { position: static; }
    </style>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'mobile-view-single-root'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'mobile-teleport-to-body'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'mobile-tabs-position-override'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MDemo.vue',
    text: `<template>
      <div class="m-page">
        <div v-if="offline">A</div>
        <div v-else>
          <!-- mobile-teleport-ok: 独立自包含样式弹层 -->
          <Teleport to="body"><div>modal</div></Teleport>
        </div>
      </div>
    </template>`,
  })
  assert.equal(allowed.length, 0)
})

test('拦截桌面主操作栏、查询条与详情顶栏混用 size="small" 按钮，放行默认尺寸与显式豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/ops/DemoList.vue',
    text: `<template>
      <PageHeader>
        <template #actions>
          <el-button size="small">{{ t('common.refresh') }}</el-button>
        </template>
      </PageHeader>
      <ListPageQueryBar>
        <template #prepend>
          <el-button size="small" type="primary">{{ t('common.create') }}</el-button>
        </template>
      </ListPageQueryBar>
      <div class="run-topbar__actions">
        <AiTroubleshootButton size="small" label="check" />
      </div>
    </template>`,
  })
  assert.equal(blocked.filter((f) => f.rule === 'desktop-primary-bar-small-button').length, 3)

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/ops/DemoList.vue',
    text: `<template>
      <PageHeader>
        <template #actions>
          <el-button>{{ t('common.refresh') }}</el-button>
        </template>
      </PageHeader>
      <ListPageQueryBar>
        <template #prepend>
          <!-- button-size-ok: 特殊紧凑场景 -->
          <el-button size="small" type="primary">{{ t('common.create') }}</el-button>
        </template>
      </ListPageQueryBar>
      <div class="table-actions">
        <el-button size="small">{{ t('common.detail') }}</el-button>
      </div>
    </template>`,
  })
  assert.equal(allowed.length, 0)
})

test('拦截属性裸中文、表格行漏 size="small"、内联 style #hex、源码 emoji 及空原因豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/ops/DemoAudit.vue',
    text: `<template>
      <el-input placeholder="请输入关键词" style="color: #ff0000" />
      <div class="table-actions">
        <!-- button-size-ok: -->
        <el-button>{{ t('common.detail') }}</el-button>
      </div>
      <!-- \u{1F3B2} 禁止 emoji -->
    </template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'raw-chinese-in-template'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'inline-style-hardcoded-color'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'desktop-table-action-non-small-button'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'emoji-in-source'),
    true,
  )
})

test('拦截 src/api 与 src/views 下 .ts 文件中的原生 JSON.parse 与源码 emoji', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/api/demoStream.ts',
    text: `// \u{1F50D} 解析流\nexport function parse(raw: string) { return JSON.parse(raw) }`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'raw-json-parse-in-view'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'emoji-in-source'),
    true,
  )
})
