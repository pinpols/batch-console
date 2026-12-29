// 用途：验证配对后端 OpenAPI 解析脚本的显式配对阻断、固定 SHA 与默认 main 回退行为。
// 用法：node --test scripts/tests/resolve-backend-openapi.test.mjs
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const script = join(repoRoot, 'scripts/ci/resolve-backend-openapi.sh')

function runBash(args, env) {
  return new Promise((resolveRun) => {
    execFile('bash', args, { env, encoding: 'utf8', timeout: 10_000 }, (error, stdout, stderr) => {
      resolveRun({
        status: error ? (typeof error.code === 'number' ? error.code : 1) : 0,
        stdout,
        stderr,
      })
    })
  })
}

async function withMockServer(routes, fn) {
  const server = createServer((req, res) => {
    const body = routes[req.url]
    if (body === undefined) {
      res.writeHead(404)
      res.end('not found')
      return
    }
    res.writeHead(200, { 'content-type': 'text/yaml' })
    res.end(body)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const { port } = server.address()
  try {
    await fn(`http://127.0.0.1:${port}`)
  } finally {
    server.closeAllConnections?.()
    await new Promise((r) => server.close(r))
  }
}

test('explicit paired backend ref fails closed on 404 without falling back to main', async () => {
  await withMockServer(
    { '/main/docs/api/console-api.openapi.yaml': 'openapi: 3.1.0\ninfo:\n  title: main\n' },
    async (baseUrl) => {
      const dir = mkdtempSync(join(tmpdir(), 'fe-openapi-'))
      try {
        const outYaml = join(dir, 'openapi.yaml')
        const ghOut = join(dir, 'gh.out')
        const res = await runBash([script, outYaml, ghOut], {
          ...process.env,
          NO_PROXY: '127.0.0.1,localhost',
          no_proxy: '127.0.0.1,localhost',
          BE_OPENAPI_RAW_BASE_URL: baseUrl,
          GITHUB_EVENT_NAME: 'pull_request',
          PR_BODY: 'Paired-Backend-Ref: feature/missing-backend',
        })
        assert.notEqual(res.status, 0)
        assert.match(res.stderr, /禁止静默回退/)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
  )
})

test('malformed explicit backend SHA or ref fails closed without falling back to main', async () => {
  await withMockServer(
    { '/main/docs/api/console-api.openapi.yaml': 'openapi: 3.1.0\ninfo:\n  title: main\n' },
    async (baseUrl) => {
      for (const body of [
        'Paired-Backend-SHA: 123bad',
        'Paired-Backend-SHA:   ',
        'Paired-Backend-Ref: bad ref with space',
      ]) {
        const dir = mkdtempSync(join(tmpdir(), 'fe-openapi-bad-'))
        try {
          const outYaml = join(dir, 'openapi.yaml')
          const ghOut = join(dir, 'gh.out')
          const res = await runBash([script, outYaml, ghOut], {
            ...process.env,
            NO_PROXY: '127.0.0.1,localhost',
            no_proxy: '127.0.0.1,localhost',
            BE_OPENAPI_RAW_BASE_URL: baseUrl,
            GITHUB_EVENT_NAME: 'pull_request',
            PR_BODY: body,
          })
          assert.notEqual(res.status, 0, `expected failure for ${body}`)
          assert.match(res.stderr, /禁止静默回退/)
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    },
  )
})

test('explicit pinned SHA succeeds and default missing branch falls back to mainxPR', async () => {
  const sha = 'a'.repeat(40)
  await withMockServer(
    {
      [`/${sha}/docs/api/console-api.openapi.yaml`]: 'openapi: 3.1.0\ninfo:\n  title: pinned\n',
      '/main/docs/api/console-api.openapi.yaml': 'openapi: 3.1.0\ninfo:\n  title: main\n',
    },
    async (baseUrl) => {
      const dir = mkdtempSync(join(tmpdir(), 'fe-openapi-'))
      try {
        const outYaml = join(dir, 'pinned.yaml')
        const ghOut = join(dir, 'pinned.out')
        const resPinned = await runBash([script, outYaml, ghOut], {
          ...process.env,
          NO_PROXY: '127.0.0.1,localhost',
          no_proxy: '127.0.0.1,localhost',
          BE_OPENAPI_RAW_BASE_URL: baseUrl,
          GITHUB_EVENT_NAME: 'pull_request',
          PR_BODY: `Paired-Backend-SHA: ${sha}`,
        })
        assert.equal(resPinned.status, 0, resPinned.stderr)
        assert.match(readFileSync(outYaml, 'utf8'), /title: pinned/)
        assert.match(readFileSync(ghOut, 'utf8'), /matrix_mode=PRxPR\(pinned-sha\)/)

        const outFallback = join(dir, 'fallback.yaml')
        const ghFallback = join(dir, 'fallback.out')
        const resFb = await runBash([script, outFallback, ghFallback], {
          ...process.env,
          NO_PROXY: '127.0.0.1,localhost',
          no_proxy: '127.0.0.1,localhost',
          BE_OPENAPI_RAW_BASE_URL: baseUrl,
          GITHUB_EVENT_NAME: 'pull_request',
          BACKEND_API_REF: 'feature/no-be-branch',
        })
        assert.equal(resFb.status, 0, resFb.stderr)
        assert.match(readFileSync(outFallback, 'utf8'), /title: main/)
        assert.match(readFileSync(ghFallback, 'utf8'), /matrix_mode=mainxPR/)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
  )
})
