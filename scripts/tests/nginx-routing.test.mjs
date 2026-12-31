import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, mkdir, readFile, writeFile, chmod, rm, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('../../', import.meta.url))
const portInContainer = 8080
const upstreamPort = 18081
const sseUpstreamPort = 18082
const spaMarker = 'WDI_ROUTING_SPA'
const docsMarker = 'WDI_ROUTING_DOCS'

const REGISTERED_SSE_ROUTES = [
  '/api/console/ops/summary/events',
  '/api/console/ai/chat/stream',
  '/api/console/stream/job-instances/events',
  '/api/console/stream/outbox-deliveries/events',
  '/api/console/stream/outbox-retries/events',
  '/api/console/stream/pipeline-progress/events',
  '/api/console/workflow-definitions/events',
  '/api/console/workers/events',
  '/api/console/alerts/events',
  '/api/console/workflow-runs/events',
  '/api/console/pipeline-progress/events',
  '/api/console/job-instances/42/execution-progress/events',
  '/api/console/workflow-runs/99/execution-progress/events',
  '/api/console/dashboard/daily-progress/events',
]

async function docker(args) {
  const { stdout } = await exec('docker', args, { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 })
  return stdout.trim()
}

async function removeOwnedContainer(name, owner) {
  let registeredOwner
  try {
    registeredOwner = await docker([
      'inspect',
      '--format',
      '{{ index .Config.Labels "wdi.nginx-routing-owner" }}',
      name,
    ])
  } catch (error) {
    if (/No such (object|container)/i.test(error.stderr ?? '')) return
    throw error
  }
  assert.equal(registeredOwner, owner, '仅清理本例创建的容器')
  await docker(['rm', '-f', name])
}

test('真实Nginx保留前端路由，并按静态制品存在性返回状态', { timeout: 180_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'wdi-nginx-routing-'))
  const owner = `${process.pid}-${basename(directory)}`
  const container = `wdi-nginx-routing-${owner}`
  try {
    // 使用Dockerfile声明的不可变基础镜像和仓库配置；不启动或写入共享应用环境。
    const dockerfile = await readFile(join(root, 'Dockerfile'), 'utf8')
    const image = dockerfile.match(/^FROM (nginx:\S+@sha256:[a-f0-9]{64}) AS runtime$/m)?.[1]
    assert.ok(image, 'Dockerfile必须声明带摘要的Nginx运行镜像')
    t.diagnostic(`Nginx镜像: ${image}`)
    await chmod(directory, 0o755)
    await mkdir(join(directory, 'html/assets'), { recursive: true })
    await mkdir(join(directory, 'html/icons'), { recursive: true })
    await mkdir(join(directory, 'docs'), { recursive: true })
    await writeFile(
      join(directory, 'html/index.html'),
      `<!doctype html><title>${spaMarker}</title>`,
    )
    await writeFile(join(directory, 'html/assets/present.js'), 'export const ready = true;')
    await writeFile(join(directory, 'html/icons/present.png'), 'PNG-FIXTURE')
    await writeFile(join(directory, 'html/manifest.webmanifest'), '{"name":"WDI_ROUTING_MANIFEST"}')
    await writeFile(join(directory, 'html/sw.js'), 'self.addEventListener("fetch", () => {});')
    await writeFile(
      join(directory, 'docs/index.html'),
      `<!doctype html><title>${docsMarker}</title>`,
    )
    const template = await readFile(join(root, 'nginx/default.conf.template'), 'utf8')
    const rendered = template
      .replaceAll('${NGINX_PORT}', String(portInContainer))
      .replaceAll('${BACKEND_UPSTREAM_HOST}', `127.0.0.1:${upstreamPort}`)
    await writeFile(join(directory, 'default.conf'), rendered)
    // 鉴权替身与流式替身只支撑文档路由、反代头透传与 SSE 禁缓冲检查，不能作为真实业务验收。
    await writeFile(
      join(directory, 'sse-upstream.sh'),
      [
        '#!/bin/sh',
        'IFS= read -r req_line || exit 0',
        'while IFS= read -r hdr; do',
        '  [ "$hdr" = "" ] || [ "$hdr" = "$(printf \'\\r\')" ] && break',
        'done',
        'req_path=$(printf "%s" "$req_line" | awk \'{print $2}\')',
        'printf "HTTP/1.1 200 OK\\r\\nContent-Type: text/event-stream\\r\\nCache-Control: no-cache\\r\\nConnection: close\\r\\n\\r\\n"',
        'sleep 0.2',
        'printf "event: first\\ndata: %s\\n\\n" "$req_path"',
        'sleep 1.5',
        'printf "event: second\\ndata: %s\\n\\n" "$req_path"',
      ].join('\n') + '\n',
    )
    await chmod(join(directory, 'sse-upstream.sh'), 0o755)
    await writeFile(
      join(directory, 'backend.conf'),
      `server {
      listen 127.0.0.1:${upstreamPort};
      location = /api/console/auth/check { return 204; }
      location = /api/echo-proto { return 200 "$http_x_forwarded_proto"; }
      location ~ ^/api/console/.+/(events|stream)$ {
        proxy_pass http://127.0.0.1:${sseUpstreamPort};
        proxy_http_version 1.1;
        proxy_buffering off;
        proxy_cache off;
      }
      location / { return 404; }
    }`,
    )
    const args = [
      'run',
      '-d',
      '--name',
      container,
      '--label',
      `wdi.nginx-routing-owner=${owner}`,
      '-p',
      `127.0.0.1::${portInContainer}`,
    ]
    const mounts = [
      [join(root, 'nginx/nginx.conf'), '/etc/nginx/nginx.conf'],
      [join(root, 'nginx/snippets'), '/etc/nginx/snippets'],
      [join(directory, 'default.conf'), '/etc/nginx/conf.d/default.conf'],
      [join(directory, 'backend.conf'), '/etc/nginx/conf.d/backend.conf'],
      [join(directory, 'sse-upstream.sh'), '/usr/local/bin/sse-upstream.sh'],
      [join(directory, 'html'), '/usr/share/nginx/html'],
      [join(directory, 'docs'), '/var/www/batch-docs'],
    ]
    for (const [source, target] of mounts) {
      args.push('--mount', `type=bind,src=${source},target=${target},readonly`)
    }
    args.push(image)
    await docker(args)
    const binding = await docker(['port', container, `${portInContainer}/tcp`])
    const port = binding.match(/^127\.0\.0\.1:(\d+)$/)?.[1]
    assert.ok(port, '本例仅发布随机本机回环端口')
    const baseUrl = `http://127.0.0.1:${port}`
    const request = (path) =>
      fetch(`${baseUrl}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(3000) })
    const deadline = Date.now() + 10_000
    while (true) {
      try {
        const response = await request('/healthz')
        await response.text()
        if (response.status === 200) break
      } catch {
        // 仅等待本例新容器监听；超时后保留实际容器日志作为诊断。
      }
      if (Date.now() >= deadline) throw new Error(await docker(['logs', container]))
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    await docker(['exec', container, 'nginx', '-t'])
    const cases = [
      ['/healthz', 200, 'ok'],
      ['/workflow/example', 200, spaMarker],
      ['/assets/present.js', 200, 'export const ready'],
      ['/icons/present.png', 200, 'PNG-FIXTURE'],
      ['/assets/missing.js', 404],
      ['/fonts/missing.woff2', 404],
      ['/img/missing.png', 404],
      ['/icons/missing.png', 404],
      ['/version.json', 404],
      ['/docs/', 200, docsMarker],
      ['/docs/missing', 404],
      ['/api/missing', 404],
      ['/docs', 301],
      ['/manifest.webmanifest', 200, 'WDI_ROUTING_MANIFEST'],
      ['/manifest.webmanifest', 404],
      ['/sw.js', 200, 'addEventListener'],
      ['/sw.js', 404],
      ['/push-handler.js', 404],
      ['/app-bootstrap.js', 404],
    ]
    for (const [path, expected, marker] of cases) {
      await t.test(`${path} 返回 ${expected}`, async () => {
        if (path === '/manifest.webmanifest' && expected === 404) {
          await unlink(join(directory, 'html/manifest.webmanifest'))
        }
        if (path === '/sw.js' && expected === 404) {
          await unlink(join(directory, 'html/sw.js'))
        }
        const response = await request(path)
        const body = await response.text()
        assert.equal(response.status, expected, `${path} 的HTTP状态`)
        if (marker) assert.ok(body.includes(marker), `${path} 的制品内容`)
        if (expected === 404) {
          assert.ok(!body.includes(spaMarker), '缺失制品不能返回SPA入口')
          assert.ok(
            !response.headers.get('cache-control')?.includes('immutable'),
            '错误响应不能按不可变资源缓存',
          )
        }
        if (path === '/docs') assert.equal(response.headers.get('location'), '/docs/')
        if (path === '/sw.js' && expected === 200) {
          assert.ok(
            response.headers.get('cache-control')?.includes('no-store'),
            '/sw.js 必须禁止缓存（no-store）',
          )
        }
        if (
          path === '/icons/present.png' ||
          (path === '/manifest.webmanifest' && expected === 200)
        ) {
          assert.ok(
            response.headers.get('cache-control')?.includes('no-cache'),
            '固定名称资源保留更新校验',
          )
        }
      })
    }
    await t.test('外层反代 X-Forwarded-Proto 透传与默认值回落', async () => {
      const httpsRes = await fetch(`${baseUrl}/api/echo-proto`, {
        headers: { 'X-Forwarded-Proto': 'https' },
        signal: AbortSignal.timeout(3000),
      })
      assert.equal(httpsRes.status, 200)
      assert.equal(await httpsRes.text(), 'https')

      const defaultRes = await fetch(`${baseUrl}/api/echo-proto`, {
        signal: AbortSignal.timeout(3000),
      })
      assert.equal(defaultRes.status, 200)
      assert.equal(await defaultRes.text(), 'http')
    })
    await t.test('全部已注册 SSE 路由关闭缓冲并立即送达首事件', async () => {
      await docker([
        'exec',
        '-d',
        container,
        'nc',
        '-lk',
        '-s',
        '127.0.0.1',
        '-p',
        String(sseUpstreamPort),
        '-e',
        '/usr/local/bin/sse-upstream.sh',
      ])
      const readSseTimings = async (path) => {
        const startedAt = Date.now()
        const response = await fetch(`${baseUrl}${path}`, {
          headers: { Accept: 'text/event-stream' },
          signal: AbortSignal.timeout(10_000),
        })
        const headersAt = Date.now() - startedAt
        assert.equal(response.status, 200, `${path} 应返回 200`)
        assert.ok(
          response.headers.get('content-type')?.includes('text/event-stream'),
          `${path} 应保留 text/event-stream Content-Type`,
        )
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let firstAt = null
        let secondAt = null
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          if (firstAt === null && buffer.includes(`event: first\ndata: ${path}\n\n`)) {
            firstAt = Date.now() - startedAt
          }
          if (secondAt === null && buffer.includes(`event: second\ndata: ${path}\n\n`)) {
            secondAt = Date.now() - startedAt
          }
        }
        assert.ok(firstAt !== null, `${path} 应收到首事件`)
        assert.ok(secondAt !== null, `${path} 应收到第二事件`)
        return { path, headersAt, firstAt, secondAt }
      }

      // 校验模板中所有已注册 SSE 路由均命中 api-proxy-sse.conf，且常规 REST 事件接口不误入 SSE 路由
      const sseSnippet = await readFile(join(root, 'nginx/snippets/api-proxy-sse.conf'), 'utf8')
      assert.match(sseSnippet, /proxy_buffering\s+off;/, 'api-proxy-sse.conf 必须关闭 proxy_buffering')
      assert.match(sseSnippet, /gzip\s+off;/, 'api-proxy-sse.conf 必须关闭 gzip')
      assert.match(sseSnippet, /proxy_read_timeout\s+3600s;/, 'api-proxy-sse.conf 必须配置长连接读超时')

      const sseLocationRegexes = [
        ...template.matchAll(
          /location\s+~\s+(\S+)\s*\{[^}]*include\s+\/etc\/nginx\/snippets\/api-proxy-sse\.conf;/g,
        ),
      ].map((m) => new RegExp(m[1]))
      assert.ok(sseLocationRegexes.length >= 4, 'default.conf.template 应声明完整的 SSE location 规则')
      for (const path of REGISTERED_SSE_ROUTES) {
        assert.ok(
          sseLocationRegexes.some((re) => re.test(path)),
          `${path} 必须命中 api-proxy-sse.conf 对应的 location 规则`,
        )
      }
      for (const nonSsePath of [
        '/api/console/telemetry/events',
        '/api/console/ai/chat/stream/req-1/cancel',
        '/api/console/auth/stream/ticket',
      ]) {
        assert.ok(
          !sseLocationRegexes.some((re) => re.test(nonSsePath)),
          `${nonSsePath} 不应误入 api-proxy-sse.conf`,
        )
      }

      const results = await Promise.all(REGISTERED_SSE_ROUTES.map(readSseTimings))
      for (const { path, headersAt, firstAt, secondAt } of results) {
        assert.ok(
          firstAt - headersAt < 800,
          `${path} 首事件应在响应头返回后立即到达（headers=${headersAt}ms, first=${firstAt}ms）`,
        )
        assert.ok(
          secondAt - firstAt >= 1000,
          `${path} 首事件应在流结束前送达而非缓冲至第二事件（first=${firstAt}ms, second=${secondAt}ms）`,
        )
      }
    })
  } finally {
    // 清理先核对本例标签；失败时保留临时挂载来源，便于诊断和后续精确清理。
    await removeOwnedContainer(container, owner)
    await rm(directory, { recursive: true, force: true })
  }
})
