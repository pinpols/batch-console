import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  extractIndexReferences,
  extractServiceWorkerReferences,
  verifyCachePolicy,
  verifyReleaseArtifacts,
  verifyRollbackPair,
} from '../check-release-compatibility.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))

function writeArtifact(directory, { gitSha = 'a'.repeat(40), version = '1.0.0', brokenAsset = false } = {}) {
  mkdirSync(join(directory, 'assets'), { recursive: true })
  mkdirSync(join(directory, 'icons'), { recursive: true })
  writeFileSync(join(directory, 'app-bootstrap.js'), 'console.log("bootstrap")')
  writeFileSync(join(directory, 'assets/index-abc.js'), 'console.log("entry")')
  writeFileSync(join(directory, 'assets/index-abc.css'), 'body{}')
  writeFileSync(join(directory, 'icons/favicon.png'), 'PNG')
  writeFileSync(join(directory, 'push-handler.js'), 'self.addEventListener("push",()=>{})')
  writeFileSync(join(directory, 'workbox-abc123.js'), 'self.workbox=true')
  writeFileSync(join(directory, 'index.html'), [
    '<!doctype html><html><head>',
    '<link rel="icon" href="/icons/favicon.png">',
    '<script src="/app-bootstrap.js"></script>',
    '<link rel="stylesheet" href="/assets/index-abc.css">',
    '<script type="module" src="/assets/index-abc.js"></script>',
    '</head><body></body></html>',
  ].join(''))
  writeFileSync(join(directory, 'version.json'), JSON.stringify({ version, gitSha, builtAt: null }))
  writeFileSync(join(directory, 'sw.js'), [
    'define(["./workbox-abc123"],function(){',
    'importScripts("/push-handler.js"),',
    'precacheAndRoute([{url:"push-handler.js",revision:"1"},{url:"index.html",revision:"2"},',
    brokenAsset ? '{url:"assets/missing.js",revision:null}],{})' : '{url:"assets/index-abc.js",revision:null}],{})',
    '})',
  ].join(''))
}

function makeTemp() {
  return mkdtempSync(join(tmpdir(), 'release-compat-'))
}

test('解析入口与 Service Worker 引用并产出制品清单', () => {
  const directory = makeTemp()
  try {
    writeArtifact(directory)
    const html = readFileSync(join(directory, 'index.html'), 'utf8')
    assert.deepEqual(extractIndexReferences(html), [
      '/app-bootstrap.js',
      '/assets/index-abc.css',
      '/assets/index-abc.js',
      '/icons/favicon.png',
    ])
    const sw = extractServiceWorkerReferences(readFileSync(join(directory, 'sw.js'), 'utf8'))
    assert.equal(sw.precacheUrls.length, 3)
    assert.deepEqual(sw.importScripts, ['/push-handler.js'])
    assert.deepEqual(sw.workboxModules, ['./workbox-abc123'])

    const manifest = verifyReleaseArtifacts({
      distDir: directory,
      expectedVersion: '1.0.0',
      expectedGitSha: 'a'.repeat(40),
    })
    assert.equal(manifest.serviceWorker.precacheCount, 3)
    assert.equal(manifest.htmlSha256.length, 64)
    assert.equal(manifest.serviceWorker.swSha256.length, 64)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('版本错配、入口资源缺失、预缓存缺失与回滚目标错误均被拦截', () => {
  const directory = makeTemp()
  try {
    writeArtifact(directory)
    assert.throws(
      () => verifyReleaseArtifacts({ distDir: directory, expectedVersion: '2.0.0' }),
      /version 不匹配/,
    )
    assert.throws(
      () => verifyReleaseArtifacts({ distDir: directory, expectedGitSha: 'b'.repeat(40) }),
      /gitSha 不匹配/,
    )

    const missingAsset = makeTemp()
    try {
      writeArtifact(missingAsset)
      writeFileSync(
        join(missingAsset, 'index.html'),
        readFileSync(join(missingAsset, 'index.html'), 'utf8').replace(
          '/assets/index-abc.js',
          '/assets/missing-entry.js',
        ),
      )
      assert.throws(
        () => verifyReleaseArtifacts({ distDir: missingAsset }),
        /引用资源缺失/,
      )
    } finally {
      rmSync(missingAsset, { recursive: true, force: true })
    }

    const brokenPrecache = makeTemp()
    try {
      writeArtifact(brokenPrecache, { brokenAsset: true })
      assert.throws(
        () => verifyReleaseArtifacts({ distDir: brokenPrecache }),
        /预缓存资源缺失/,
      )
    } finally {
      rmSync(brokenPrecache, { recursive: true, force: true })
    }

    const previous = makeTemp()
    try {
      writeArtifact(previous, { gitSha: 'b'.repeat(40) })
      const pair = verifyRollbackPair({ currentDir: directory, previousDir: previous })
      assert.equal(pair.current.gitSha, 'a'.repeat(40))
      assert.equal(pair.previous.gitSha, 'b'.repeat(40))
      assert.throws(
        () => verifyRollbackPair({ currentDir: directory, previousDir: directory }),
        /must differ/,
      )
    } finally {
      rmSync(previous, { recursive: true, force: true })
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('Nginx 缓存策略应保护入口与版本文件，并让指纹资源长期缓存', () => {
  const template = readFileSync(join(root, 'nginx/default.conf.template'), 'utf8')
  assert.deepEqual(verifyCachePolicy(template), [])

  const badIndex = template.replace(
    'add_header Cache-Control "no-cache, no-store, must-revalidate";\n        add_header Pragma',
    'add_header Cache-Control "public, max-age=3600";\n        add_header Pragma',
  )
  assert.ok(verifyCachePolicy(badIndex).some((error) => error.includes('/index.html')))

  const badImmutable = template.replace(
    'add_header Cache-Control "public, max-age=31536000, immutable";\n        try_files $uri =404;',
    'add_header Cache-Control "public, max-age=60";\n        try_files $uri =404;',
  )
  assert.ok(verifyCachePolicy(badImmutable).some((error) => error.includes('immutable')))

  const badIcons = template.replace(
    'location ^~ /icons/ {\n        include /etc/nginx/snippets/security-headers.conf;\n        add_header Cache-Control "no-cache";',
    'location ^~ /icons/ {\n        include /etc/nginx/snippets/security-headers.conf;\n        add_header Cache-Control "public, max-age=31536000, immutable";',
  )
  assert.ok(verifyCachePolicy(badIcons).some((error) => error.includes('/icons/')))
})
