import assert from 'node:assert/strict'
import test from 'node:test'
import { collectDeclaredCssVars, inspectCssTokensInFile } from '../lib/css-tokens-guard.mjs'

const baseGlobalVars = new Set(['--color-primary', '--color-bg-card', '--space-sm'])

test('拦截未定义且无回退的项目 CSS Token，放行已声明或带回退值的 Token', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div /></template>\n<style scoped>\n.demo { color: var(--color-nonexistent); }\n</style>`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(blocked.length, 1)
  assert.equal(blocked[0].rule, 'undefined-project-token')

  const allowed = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div /></template>\n<style scoped>\n.demo { --color-local: var(--color-bg-card); color: var(--color-primary); background: var(--color-local); border-color: var(--color-future, var(--color-primary)); }\n</style>`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowed.length, 0)
})

test('拦截深色 .pill-tabs 后代选择器泄漏，放行直接子级限定', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/styles/app.css',
    text: `html.dark .pill-tabs .el-tabs__nav-wrap { background: var(--color-bg-card); }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'dark-pill-tabs-descendant'),
    true,
  )

  const allowed = inspectCssTokensInFile({
    file: 'src/styles/app.css',
    text: `html.dark .pill-tabs > .el-tabs__header > .el-tabs__nav-wrap { background: var(--color-bg-card); }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowed.length, 0)
})

test('拦截 --el-fill-color-light 塌陷为卡片纯白，放行带层次混合值', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/styles/element-override.css',
    text: `:root { --el-fill-color-light: var(--color-bg-card); }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'fill-light-card-collapse'),
    true,
  )

  const allowed = inspectCssTokensInFile({
    file: 'src/styles/element-override.css',
    text: `:root { --el-fill-color-light: color-mix(in srgb, var(--color-bg-card) 80%, transparent); }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowed.length, 0)
})

test('全量拦截业务样式裸 #hex（不依赖增量行范围），放行 Token 文件与显式豁免注释', () => {
  const blockedFull = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div /></template>\n<style scoped>\n.demo { color: #1677ff; }\n</style>`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blockedFull.some((f) => f.rule === 'raw-hex-color'),
    true,
  )

  const skippedOutsideIncrementalRange = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div /></template>\n<style scoped>\n.demo { color: #1677ff; }\n</style>`,
    globalDeclaredVars: baseGlobalVars,
    changedLineRanges: [[1, 1]],
  })
  assert.equal(skippedOutsideIncrementalRange.length, 0)

  const exempt = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.vue',
    text: `<template><div /></template>\n<style scoped>\n/* hex-exempt: 品牌导图固定印刷色 */\n.demo { color: #1677ff; }\n</style>`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(exempt.length, 0)

  const tokenFile = inspectCssTokensInFile({
    file: 'src/styles/tokens-handoff.css',
    text: `:root { --color-primary: #1f4fd1; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(tokenFile.length, 0)
})

test('全量拦截无替代焦点环的 outline: none（不依赖增量行范围），放行同块提供 box-shadow 或显式豁免', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/layout/components/Demo.css',
    text: `.btn:focus-visible {\n  outline: none;\n}`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'outline-none-without-ring'),
    true,
  )

  const allowedWithShadow = inspectCssTokensInFile({
    file: 'src/layout/components/Demo.css',
    text: `.btn:focus-visible {\n  outline: none;\n  box-shadow: 0 0 0 2px var(--color-primary);\n}`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowedWithShadow.length, 0)
})

test('collectDeclaredCssVars 同时识别 CSS 声明与 JS setProperty', () => {
  const vars = collectDeclaredCssVars(`
    :root { --color-primary: #1f4fd1; }
    el.style.setProperty('--layout-main-gutter', '16px')
  `)
  assert.equal(vars.has('--color-primary'), true)
  assert.equal(vars.has('--layout-main-gutter'), true)
})

test('拦截低于 11px 的字号，允许 11px、0px 与带原因豁免注释', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.micro { font-size: 10.5px; }\n.tiny { font-size: 9px; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(blocked.filter((f) => f.rule === 'font-size-below-min').length, 2)

  const allowed = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.ok { font-size: 11px; }\n.collapse { font-size: 0px; }\n/* font-size-micro-ok: 缩略图 */\n.thumb { font-size: 8.5px; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowed.length, 0)
})

test('拦截缺少 prefers-reduced-motion 退场的 infinite 循环动效', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.spin { animation: spin 1s linear infinite; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'infinite-animation-without-reduced-motion'),
    true,
  )

  const allowed = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.spin { animation: spin 1s linear infinite; }\n@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowed.length, 0)
})

test('拦截桌面业务/布局自定义实心主/成功/警告色块配反白文字，放行 color-mix 磨砂浅底、状态圆点、登录页与显式豁免', () => {
  const vars = new Set([
    ...baseGlobalVars,
    '--color-primary-text',
    '--color-on-primary',
    '--color-success',
    '--color-on-status',
    '--color-border-light',
  ])

  const blocked = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.custom-btn { background: var(--color-primary); color: var(--color-on-primary); }\n.ok-pill { background-color: var(--color-success); color: var(--color-on-status); }`,
    globalDeclaredVars: vars,
  })
  assert.equal(blocked.filter((f) => f.rule === 'solid-accent-button-block').length, 2)

  const allowedFrosted = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.custom-btn { background: color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card)); color: var(--color-primary-text); border-color: var(--color-border-light); }`,
    globalDeclaredVars: vars,
  })
  assert.equal(allowedFrosted.length, 0)

  const allowedDot = inspectCssTokensInFile({
    file: 'src/views/ops/Demo.css',
    text: `.status-dot { width: 6px; height: 6px; background: var(--color-primary); }`,
    globalDeclaredVars: vars,
  })
  assert.equal(allowedDot.length, 0)

  const allowedLogin = inspectCssTokensInFile({
    file: 'src/views/Login.vue',
    text: `<template><button /></template>\n<style scoped>\n.login-submit { background: var(--color-primary); color: var(--color-on-primary); }\n</style>`,
    globalDeclaredVars: vars,
  })
  assert.equal(allowedLogin.length, 0)

  const allowedExempt = inspectCssTokensInFile({
    file: 'src/layout/components/Demo.css',
    text: `/* solid-accent-ok: 品牌头像底色 */\n.avatar { background: var(--color-primary); color: var(--color-on-primary); }`,
    globalDeclaredVars: vars,
  })
  assert.equal(allowedExempt.length, 0)
})

test('拦截对表单控件设置固定 max-width，放行 100%、popper 与显式豁免', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/styles/element-override.css',
    text: `.el-date-editor.el-date-editor--datetime { max-width: 322px; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'form-control-fixed-max-width'),
    true,
  )

  const allowed = inspectCssTokensInFile({
    file: 'src/styles/element-override.css',
    text: `.el-date-editor { max-width: 100%; }\n.el-picker-panel.el-date-range-picker { max-width: calc(100vw - 16px); }\n/* form-width-ok: 特殊紧凑场景 */\n.compact .el-select { max-width: 240px; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(allowed.length, 0)
})

test('拦截业务/页面样式硬写 .el-button 固定高度并拒绝空原因豁免，放行 Token 变量与有效豁免', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/styles/monitor-run-detail.css',
    text: `.run-topbar__actions .el-button { height: 28px; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    blocked.some((f) => f.rule === 'el-button-fixed-height-override'),
    true,
  )

  const emptyExemptBlocked = inspectCssTokensInFile({
    file: 'src/views/Demo.css',
    text: `/* button-height-ok: */\n.demo .el-button { height: 28px; }`,
    globalDeclaredVars: baseGlobalVars,
  })
  assert.equal(
    emptyExemptBlocked.some((f) => f.rule === 'el-button-fixed-height-override'),
    true,
  )

  const allowed = inspectCssTokensInFile({
    file: 'src/styles/monitor-run-detail.css',
    text: `.run-topbar__actions .el-button { border-radius: var(--radius-control); }\n/* button-height-ok: 特殊紧凑场景 */\n.compact .el-button { height: 28px; }`,
    globalDeclaredVars: new Set([...baseGlobalVars, '--radius-control']),
  })
  assert.equal(allowed.length, 0)
})

test('拦截 :hover/:focus 声明 scrollbar-color 防 Chromium 宽度抖动，放行 Firefox @supports 回退与豁免', () => {
  const blocked = inspectCssTokensInFile({
    file: 'src/views/system/AiChat.css',
    text: `.chat-list:hover {\n  scrollbar-color: var(--color-border) transparent;\n}`,
    globalDeclaredVars: new Set([...baseGlobalVars, '--color-border']),
  })
  assert.equal(
    blocked.some((f) => f.rule === 'hover-scrollbar-color-jitter'),
    true,
  )

  const allowed = inspectCssTokensInFile({
    file: 'src/styles/app.css',
    text: `@supports not selector(::-webkit-scrollbar) {\n  .chat-list:hover {\n    scrollbar-color: var(--color-border) transparent;\n  }\n}\n/* scrollbar-color-ok: 特殊非 webkit 滚动容器 */\n.special:hover {\n  scrollbar-color: var(--color-border) transparent;\n}`,
    globalDeclaredVars: new Set([...baseGlobalVars, '--color-border']),
  })
  assert.equal(allowed.length, 0)
})
