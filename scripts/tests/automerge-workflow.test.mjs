// 用途：验证前端自动合并工作流使用 GitHub App 安装令牌、主干红灯止损与显式 Ubuntu runner 版本。
// 用法：node --test scripts/tests/automerge-workflow.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

test('frontend label-automerge uses GitHub App token and main health stop-loss', () => {
  const text = readFileSync(join(repoRoot, '.github/workflows/label-automerge.yml'), 'utf8')
  assert.match(text, /runs-on:\s*ubuntu-26\.04/)
  assert.match(text, /uses:\s*actions\/create-github-app-token@[0-9a-f]{40}/)
  assert.match(text, /client-id:\s*\$\{\{\s*vars\.AUTOMERGE_APP_CLIENT_ID\s*\}\}/)
  assert.match(text, /private-key:\s*\$\{\{\s*secrets\.AUTOMERGE_APP_PRIVATE_KEY\s*\}\}/)
  assert.match(text, /GH_TOKEN:\s*\$\{\{\s*steps\.merge-token\.outputs\.token\s*\}\}/)
  assert.doesNotMatch(text, /GH_TOKEN:\s*\$\{\{\s*secrets\.GITHUB_TOKEN\s*\}\}/)
  assert.match(text, /check-main-full-gate-health\.mjs/)
  assert.match(text, /allow_automerge\s*==\s*'true'/)
})
