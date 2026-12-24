import assert from 'node:assert/strict'
import test from 'node:test'
import { checkDocsFreshness } from '../lib/docs-freshness.mjs'

function fixture(files) {
  const map = new Map(Object.entries(files))
  return {
    trackedFiles: Object.keys(files),
    readFile: (path) => (map.has(path) ? map.get(path) : null),
  }
}

function baseFiles() {
  return {
    'docs/README.md': '# 文档索引\n',
    'docs/engineering/README.md': [
      '# 工程文档',
      '- [响应式](responsive.md) — R0–R5 已落地，真实后端待验证',
      '',
    ].join('\n'),
    'docs/engineering/responsive.md': '# 响应式\n\nR0–R5 已落地，已完成这批治理。\n',
    'docs/reports/README.md': '# 报告索引\n\n- [报告](2026-12-23-sample.md) — 测试记录\n',
    'docs/reports/2026-12-23-sample.md': '# 报告\n',
    'docs/audits/ui-ux/README.md': '# UI/UX 审计\n\n- [样例](./sample-audit-2026-12-23.md)\n',
    'docs/audits/ui-ux/sample-audit-2026-12-23.md': '# 样例\n',
    'docs/audits/README.md': '# 审计\n',
  }
}

test('索引覆盖完整且状态一致时通过', () => {
  const result = checkDocsFreshness(fixture(baseFiles()))
  assert.deepEqual(result.errors, [])
  assert.equal(result.checkedIndexes, 4)
  assert.ok(result.indexedDocs > 0)
})

test('工程文档未登记到索引时失败', () => {
  const files = baseFiles()
  files['docs/engineering/orphan.md'] = '# 孤立文档\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('docs/engineering/orphan.md')))
  assert.ok(result.errors.some((error) => error.includes('docs/engineering/README.md')))
})

test('报告与审计顶层文档未登记到索引时失败', () => {
  const files = baseFiles()
  files['docs/reports/2026-12-22-missing.md'] = '# 遗漏报告\n'
  files['docs/audits/ui-ux/missing-audit-2026-12-22.md'] = '# 遗漏审计\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('2026-12-22-missing.md')))
  assert.ok(result.errors.some((error) => error.includes('missing-audit-2026-12-22.md')))
})

test('索引写待实施但链接文档已记录完成时失败', () => {
  const files = baseFiles()
  files['docs/engineering/README.md'] += '- [旧状态](old-plan.md) — 分四批整改；待实施\n'
  files['docs/engineering/old-plan.md'] = '# 旧方案\n\n批次 1–4 已合入并完成验收。\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('docs/engineering/README.md: 状态描述可能过时')))
  assert.ok(result.errors.some((error) => error.includes('docs/engineering/old-plan.md')))
})

test('已完成并带待复验限定不误报，进行中且文档仍在途不误报', () => {
  const files = baseFiles()
  files['docs/engineering/README.md'] += [
    '- [复用](reuse.md) — 已实施，待复验',
    '- [在途方案](work-in-progress.md) — 进行中，剩余目标环境验收',
    '',
  ].join('\n')
  files['docs/engineering/reuse.md'] = '# 复用\n\n已实施，待复验。\n'
  files['docs/engineering/work-in-progress.md'] = '# 在途方案\n\n已完成本地验证，待目标环境验收。\n'
  const result = checkDocsFreshness(fixture(files))
  assert.deepEqual(result.errors, [])
})

test('未跟踪文档不进入检查分母', () => {
  const files = baseFiles()
  const trackedFiles = Object.keys(files)
  const map = new Map(Object.entries(files))
  map.set('docs/engineering/ui-ux-governance.md', '# 待评审草稿\n')
  const result = checkDocsFreshness({
    trackedFiles,
    readFile: (path) => (map.has(path) ? map.get(path) : null),
  })
  assert.deepEqual(result.errors, [])
})

test('活跃一级目录缺少 README.md 索引时失败', () => {
  const files = baseFiles()
  files['docs/deploy/docker-nginx.md'] = '# Docker 部署\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('docs/deploy/README.md')))
})

test('常青目录新增带日期文档时失败', () => {
  const files = baseFiles()
  files['docs/engineering/README.md'] += '- [新方案](new-plan-2026-12-24.md)\n'
  files['docs/engineering/new-plan-2026-12-24.md'] = '# 新方案\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('常青目录禁止新增带日期文档')))
})

test('reports 目录新增非日期前缀报告时失败', () => {
  const files = baseFiles()
  files['docs/reports/README.md'] += '- [后缀报告](my-audit-2026-12-24.md)\n'
  files['docs/reports/my-audit-2026-12-24.md'] = '# 报告\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('必须使用 YYYY-MM-DD-*.md 前缀命名')))
})

test('backlog 目录新增独立待办时失败', () => {
  const files = baseFiles()
  files['docs/backlog/README.md'] = '# 专题验收台账\n'
  files['docs/backlog/new-todo.md'] = '# 新待办\n'
  const result = checkDocsFreshness(fixture(files))
  assert.ok(result.errors.some((error) => error.includes('docs/backlog/ 已冻结')))
})
