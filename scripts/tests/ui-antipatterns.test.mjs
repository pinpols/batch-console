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

test('拦截后代 :deep(.el-card__body) 清零内边距或覆写共享卡片基元，放行直接子代与显式豁免', () => {
  const blockedZeroPadding = inspectUiAntipatternsInFile({
    file: 'src/components/ops/DemoBoard.vue',
    text: `<template><div /></template>\n<style scoped>\n  .demo-card :deep(.el-card__body) {\n    padding: 0;\n  }\n</style>`,
  })
  assert.equal(
    blockedZeroPadding.some((f) => f.rule === 'deep-card-body-padding-descendant'),
    true,
  )

  const blockedSharedCard = inspectUiAntipatternsInFile({
    file: 'src/components/common/SectionCard.vue',
    text: `<template><el-card /></template>\n<style scoped>\n  .section-card :deep(.el-card__body) {\n    display: flex;\n  }\n</style>`,
  })
  assert.equal(
    blockedSharedCard.some((f) => f.rule === 'deep-card-body-padding-descendant'),
    true,
  )

  const blockedCssFile = inspectUiAntipatternsInFile({
    file: 'src/views/ops/DemoCard.css',
    text: `.demo-card :deep(.el-card__body) {\n  padding: 0 !important;\n}\n`,
  })
  assert.equal(
    blockedCssFile.some((f) => f.rule === 'deep-card-body-padding-descendant'),
    true,
  )

  const allowedDirectChildAndExempt = inspectUiAntipatternsInFile({
    file: 'src/components/ops/DemoBoard.vue',
    text: `<template><div /></template>\n<style scoped>\n  .demo-card :deep(> .el-card__body) {\n    padding: 0;\n  }\n  /* card-body-padding-ok: 非直接容器且无嵌套卡片 */\n  .legacy-wrap :deep(.el-card__body) {\n    padding: 0;\n  }\n</style>`,
  })
  assert.equal(allowedDirectChildAndExempt.length, 0)
})

test('拦截桌面视图/组件硬编码固定 height: calc(100vh|100dvh - ...)，放行 flex、min/max-height 与显式豁免', () => {
  const blockedCss = inspectUiAntipatternsInFile({
    file: 'src/views/system/components/DemoSync.css',
    text: `.sync {\n  height: max(420px, calc(100dvh - 160px));\n}\n`,
  })
  assert.equal(
    blockedCss.some((f) => f.rule === 'hardcoded-viewport-height-calc'),
    true,
  )

  const blockedVue = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoRole.vue',
    text: `<template><div /></template>\n<style scoped>\n  .panel {\n    height: calc(100vh - 200px);\n  }\n</style>`,
  })
  assert.equal(
    blockedVue.some((f) => f.rule === 'hardcoded-viewport-height-calc'),
    true,
  )

  const allowedFlexAndExempt = inspectUiAntipatternsInFile({
    file: 'src/views/system/components/DemoSync.css',
    text: `.sync {\n  height: 100%;\n  min-height: calc(100vh - 120px);\n  max-height: calc(100dvh - 140px);\n  --cell-h: calc((100dvh - 20rem) / 6);\n}\n.canvas {\n  /* viewport-calc-ok: 虚拟画布需要显式像素高度 */\n  height: clamp(320px, calc(100dvh - 200px), 760px);\n}\n`,
  })
  assert.equal(allowedFlexAndExempt.length, 0)
})

test('拦截视图层裸用 TanStack Query isPending，放行叠加租户/enabled 守卫与非查询本地同名函数', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/job/DemoList.vue',
    text: `<template>
  <ListPageQueryBar :disabled="isPending" />
  <div v-loading="isPending" />
</template>
<script setup lang="ts">
  const { isPending, isFetching } = useJobDefinitionsPaged()
  const blocking = computed(() => isPending.value || isFetching.value)
</script>`,
  })
  assert.equal(blocked.filter((f) => f.rule === 'vue-query-raw-is-pending').length, 3)

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/job/DemoList.vue',
    text: `<template>
  <ListPageQueryBar :disabled="!tenant.tenantId || workerIsPending" />
  <ProTable :loading="isInitialLoading" />
</template>
<script setup lang="ts">
  const { isPending: workerIsPending, isFetching } = useWorkers()
  const isInitialLoading = computed(
    () => hasTenant.value && !tenant.tenantSwitching && workerIsPending.value,
  )
  const blocking = computed(() => isInitialLoading.value || isFetching.value)
</script>`,
  })
  assert.equal(allowed.length, 0)

  const allowedLocalHelper = inspectUiAntipatternsInFile({
    file: 'src/views/approvals/DemoApprovals.vue',
    text: `<template><div :disabled="isPending(row)" /></template>
<script setup lang="ts">
  function isPending(row: { status: string }) {
    return row.status === 'PENDING'
  }
</script>`,
  })
  assert.equal(allowedLocalHelper.length, 0)
})

test('拦截桌面视图给 .el-tabs__content 额外套框/内边距与收缩 .workspace-card 高度', () => {
  const blockedTabs = inspectUiAntipatternsInFile({
    file: 'src/views/observability/DemoHub.vue',
    text: `<template><el-tabs class="pill-tabs" /></template>
<style scoped>
  .demo-tabs :deep(.el-tabs__content) {
    padding: 16px;
    border: 1px solid var(--color-border-light);
  }
</style>`,
  })
  assert.equal(
    blockedTabs.some((f) => f.rule === 'tabs-content-extra-chrome'),
    true,
  )

  const allowedTabs = inspectUiAntipatternsInFile({
    file: 'src/views/observability/DemoHub.vue',
    text: `<template><el-tabs class="pill-tabs" /></template>
<style scoped>
  .demo-tabs :deep(.el-tabs__content) {
    overflow: visible;
    padding: 0;
    border: none;
  }
</style>`,
  })
  assert.equal(allowedTabs.length, 0)

  const blockedShrink = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoSettings.vue',
    text: `<template><div class="workspace-card" /></template>
<style scoped>
  .workspace-card.demo-short {
    flex: 0 0 auto;
  }
</style>`,
  })
  assert.equal(
    blockedShrink.some((f) => f.rule === 'workspace-card-auto-height-shrink'),
    true,
  )
})

test('拦截模板直接裸渲染原始后端时间戳字段并放行格式化展示', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoDetail.vue',
    text: `<template>
  <div>{{ detail.updatedAt || '—' }}</div>
  <span :title="String(row.heartbeatAt ?? '')">{{ relTime(row.heartbeatAt) }}</span>
  <el-table-column prop="createdAt" label="Created" />
</template>`,
  })
  const rawDtFindings = blocked.filter((f) => f.rule === 'raw-datetime-in-template')
  assert.equal(rawDtFindings.length, 3)

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoDetail.vue',
    text: `<template>
  <DatetimeText :value="detail.updatedAt" />
  <div>{{ row.finishedAt ? fmtDatetime(row.finishedAt) : '—' }}</div>
  <span :title="fmtDatetime(row.heartbeatAt)">{{ relTime(row.heartbeatAt) }}</span>
  <DatetimeColumn prop="createdAt" :label="t('common.createdAt')" />
  <div>{{ t('demo.updatedAt', { time: fmtDatetime(detail.updatedAt) }) }}</div>
  <!-- raw-datetime-ok: 调试日志明确展示原始字段 -->
  <div>{{ rawLog.createdAt }}</div>
</template>`,
  })
  assert.equal(
    allowed.filter((f) => f.rule === 'raw-datetime-in-template').length,
    0,
  )
})

test('拦截查询栏覆盖非标准下边距，放行 var(--page-block-gap)、归零与显式豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/governance/components/DemoFilterBar.vue',
    text: `<template><ListPageQueryBar class="demo-query" /></template>
<style scoped>
  .demo-query {
    margin-bottom: 12px;
  }
  .wrap :deep(.query-form) {
    margin: 0 0 14px;
  }
</style>`,
  })
  assert.equal(
    blocked.filter((f) => f.rule === 'custom-query-bar-margin-bottom').length,
    2,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/governance/components/DemoFilterBar.vue',
    text: `<template><ListPageQueryBar class="demo-query" /></template>
<style scoped>
  .demo-query {
    margin-bottom: var(--page-block-gap);
  }
  .wrap :deep(.query-form) {
    margin-bottom: 0;
  }
  /* query-gap-ok: 特殊两栏工作台需要额外留白 */
  .special-query {
    margin-bottom: 16px;
  }
</style>`,
  })
  assert.equal(
    allowed.filter((f) => f.rule === 'custom-query-bar-margin-bottom').length,
    0,
  )
})

test('拦截移动端页面平铺非 mobile-pill 的 AiTroubleshootButton，放行详情页 mobile-pill 与显式豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MAlerts.vue',
    text: `<template>
  <div class="m-page">
    <AiTroubleshootButton variant="mobile-btn" object-type="ALERT" object-id="1" />
  </div>
</template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'mobile-card-inline-ai-btn'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views-mobile/MJobInstanceDetail.vue',
    text: `<template>
  <div class="m-page">
    <AiTroubleshootButton variant="mobile-pill" object-type="JOB_INSTANCE" object-id="1" />
    <!-- mobile-ai-btn-ok: 独立全屏诊断工具页 -->
    <AiTroubleshootButton variant="mobile-btn" object-type="JOB_INSTANCE" object-id="2" />
  </div>
</template>`,
  })
  assert.equal(
    allowed.filter((f) => f.rule === 'mobile-card-inline-ai-btn').length,
    0,
  )
})

test('拦截桌面浮层 #footer 按钮混用 size="small" 与浮层正文内套 .form-panel，放行合规用法与显式豁免', () => {
  const blocked = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoOverlay.vue',
    text: `<template>
  <DetailDrawer v-model:visible="open" title="Demo" size="md">
    <div class="form-panel">content</div>
    <template #footer>
      <el-button size="small" @click="open = false">关闭</el-button>
    </template>
  </DetailDrawer>
</template>`,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'overlay-footer-small-button'),
    true,
  )
  assert.equal(
    blocked.some((f) => f.rule === 'overlay-body-form-panel'),
    true,
  )

  const allowed = inspectUiAntipatternsInFile({
    file: 'src/views/system/DemoOverlayOk.vue',
    text: `<template>
  <DetailDrawer v-model:visible="open" title="Demo" size="md" fill-body>
    <!-- overlay-form-panel-ok: 历史多步骤对比区 -->
    <div class="form-panel">content</div>
    <template #footer>
      <el-button @click="open = false">关闭</el-button>
      <!-- overlay-footer-size-ok: 紧凑调试工具栏 -->
      <el-button size="small">调试</el-button>
    </template>
  </DetailDrawer>
</template>`,
  })
  assert.equal(
    allowed.filter(
      (f) => f.rule === 'overlay-footer-small-button' || f.rule === 'overlay-body-form-panel',
    ).length,
    0,
  )
})
