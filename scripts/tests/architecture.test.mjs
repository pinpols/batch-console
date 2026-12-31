// 用途：验证架构边界门禁（相对路径绕过、动态 import 绕过、静态循环依赖与合法分层）。
// 用法：node --test scripts/tests/architecture.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkArchitecture } from '../check-architecture.mjs'

function withTempRepo(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'fe-arch-guard-'))
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = join(dir, rel)
      mkdirSync(join(full, '..'), { recursive: true })
      writeFileSync(full, content, 'utf8')
    }
    return fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('拦截通过相对路径与动态 import 绕过 api/client、store 与页面层边界', () => {
  const res = withTempRepo(
    {
      'src/api/client.ts': 'export const client = {}\n',
      'src/stores/auth.ts': 'export const useAuth = () => ({})\n',
      'src/views/job/JobPage.vue': '<script setup lang="ts">\nimport { client } from "../../api/client"\n</script>\n',
      'src/utils/leakStore.ts': 'import { useAuth } from "../stores/auth"\nexport const x = useAuth\n',
      'src/composables/leakView.ts': 'export const load = () => import("../views/job/JobPage.vue")\n',
    },
    (dir) => checkArchitecture(dir),
  )
  assert.ok(res.errors.some((e) => e.includes('JobPage.vue') && e.includes('src/api/client.ts')))
  assert.ok(res.errors.some((e) => e.includes('leakStore.ts') && e.includes('src/stores/auth.ts')))
  assert.ok(res.errors.some((e) => e.includes('leakView.ts') && e.includes('src/views/job/JobPage.vue')))
})

test('拦截静态循环依赖，但允许动态 import 懒加载路由且不误报注释', () => {
  const cycleRes = withTempRepo(
    {
      'src/utils/a.ts': 'import { b } from "./b"\nexport const a = b\n',
      'src/utils/b.ts': 'import { a } from "./a"\nexport const b = a\n',
    },
    (dir) => checkArchitecture(dir),
  )
  assert.ok(cycleRes.errors.some((e) => e.includes('循环依赖')))

  const validRes = withTempRepo(
    {
      'src/api/client.ts': 'export const client = {}\n',
      'src/api/job.ts': 'import { client } from "./client"\nexport const listJobs = () => client\n',
      'src/views/job/JobPage.vue':
        '<script setup lang="ts">\n// import { client } from "../../api/client"\nimport { listJobs } from "@/api/job"\nvoid listJobs\n</script>\n',
      'src/router/index.ts': 'export const routes = [{ component: () => import("@/views/job/JobPage.vue") }]\n',
    },
    (dir) => checkArchitecture(dir),
  )
  assert.deepEqual(validRes.errors, [])
})
