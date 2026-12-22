#!/usr/bin/env node
// 用途：校验构建制品版本、入口资源、Service Worker 预缓存、Nginx 缓存策略及回滚制品完整性。
// 用法：node scripts/check-release-compatibility.mjs [--dist dist] [--previous <old-dist>] [--expected-version x] [--expected-sha y] [--nginx nginx/default.conf.template] [--out <json>]
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function isFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function localAssetExists(distDir, reference) {
  const clean = reference.split(/[?#]/)[0]
  if (!clean || clean.startsWith('/api/')) return true
  const relativePath = clean.startsWith('/') ? clean.slice(1) : clean
  if (relativePath.split('/').includes('..')) return false
  return isFile(join(distDir, relativePath))
}

/** 提取 HTML 中所有同源 script/link 资源引用，跳过外部地址与模板占位符。 */
export function extractIndexReferences(html) {
  const references = []
  const pattern = /<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi
  for (const match of html.matchAll(pattern)) {
    const value = match[1].trim()
    if (!value || value.startsWith('#')) continue
    if (/^(?:https?:)?\/\//i.test(value) || /^(?:data|blob|mailto|tel):/i.test(value)) continue
    if (/%[A-Z_]+%/.test(value)) continue
    references.push(value)
  }
  return [...new Set(references)].sort()
}

/** 解析 Service Worker 预缓存清单、importScripts 与 Workbox 依赖模块。 */
export function extractServiceWorkerReferences(source) {
  const precacheMatch = source.match(/precacheAndRoute\(\s*\[([\s\S]*?)\]\s*(?:,[^)]*)?\)/)
  const precacheUrls = []
  if (precacheMatch) {
    const itemPattern = /\burl\s*:\s*(["'])(.*?)\1/g
    for (const item of precacheMatch[1].matchAll(itemPattern)) {
      precacheUrls.push(item[2])
    }
  }
  const importScripts = []
  for (const match of source.matchAll(/importScripts\(([^)]*)\)/g)) {
    const itemPattern = /(["'])([^"']+)\1/g
    for (const item of match[1].matchAll(itemPattern)) {
      importScripts.push(item[2])
    }
  }
  const workboxModules = []
  for (const match of source.matchAll(/["'](\.\/workbox-[a-z0-9]+(?:\.[a-z0-9]+)?)["']/gi)) {
    workboxModules.push(match[1])
  }
  return {
    precacheUrls: [...new Set(precacheUrls)],
    importScripts: [...new Set(importScripts)],
    workboxModules: [...new Set(workboxModules)],
  }
}

function readVersionManifest(distDir, errors) {
  const path = join(distDir, 'version.json')
  if (!isFile(path)) {
    errors.push('缺少 version.json')
    return { version: '', gitSha: '', builtAt: null }
  }
  let manifest
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    errors.push('version.json 不是合法 JSON')
    return { version: '', gitSha: '', builtAt: null }
  }
  const version = typeof manifest.version === 'string' ? manifest.version.trim() : ''
  const gitSha = typeof manifest.gitSha === 'string' ? manifest.gitSha.trim() : ''
  const builtAt = manifest.builtAt ?? null
  if (!version) errors.push('version.json 缺少 version')
  if (!gitSha) errors.push('version.json 缺少 gitSha')
  if (builtAt !== null && (typeof builtAt !== 'string' || Number.isNaN(Date.parse(builtAt)))) {
    errors.push('version.json builtAt 非法')
  }
  return { version, gitSha, builtAt }
}

function verifyDistAssets(distDir, errors) {
  const htmlPath = join(distDir, 'index.html')
  if (!isFile(htmlPath)) {
    errors.push('缺少 index.html')
    return { htmlSha256: '', indexRefs: [] }
  }
  const html = readFileSync(htmlPath, 'utf8')
  const indexRefs = extractIndexReferences(html)
  for (const reference of indexRefs) {
    if (!localAssetExists(distDir, reference)) {
      errors.push(`index.html 引用资源缺失: ${reference}`)
    }
  }
  if (!indexRefs.some((reference) => reference.includes('/app-bootstrap.js'))) {
    errors.push('index.html 缺少 app-bootstrap.js 启动引导')
  }
  return { htmlSha256: sha256(html), indexRefs }
}

function verifyServiceWorker(distDir, errors) {
  const swPath = join(distDir, 'sw.js')
  if (!isFile(swPath)) {
    errors.push('缺少 sw.js')
    return {
      swSha256: '',
      precacheCount: 0,
      precacheUrls: [],
      importScripts: [],
      workboxModules: [],
    }
  }
  const source = readFileSync(swPath, 'utf8')
  const references = extractServiceWorkerReferences(source)
  if (references.precacheUrls.length === 0) {
    errors.push('sw.js 缺少预缓存清单')
  }
  for (const url of references.precacheUrls) {
    if (!localAssetExists(distDir, url)) {
      errors.push(`sw.js 预缓存资源缺失: ${url}`)
    }
  }
  if (!references.precacheUrls.includes('index.html')) {
    errors.push('sw.js 预缓存清单缺少 index.html')
  }
  for (const url of references.importScripts) {
    if (!localAssetExists(distDir, url)) {
      errors.push(`sw.js importScripts 资源缺失: ${url}`)
    }
  }
  for (const moduleUrl of references.workboxModules) {
    const modulePath = /\.js$/i.test(moduleUrl) ? moduleUrl : `${moduleUrl}.js`
    if (!localAssetExists(distDir, modulePath)) {
      errors.push(`sw.js Workbox 模块缺失: ${moduleUrl}`)
    }
  }
  return {
    swSha256: sha256(source),
    precacheCount: references.precacheUrls.length,
    precacheUrls: references.precacheUrls,
    importScripts: references.importScripts,
    workboxModules: references.workboxModules,
  }
}

/** 校验单次构建制品与版本标识，返回可保存的发布/回滚核对清单。 */
export function verifyReleaseArtifacts({ distDir, expectedVersion, expectedGitSha } = {}) {
  if (!distDir) throw new Error('distDir is required')
  const absolute = resolve(distDir)
  const errors = []
  if (!existsSync(absolute) || !statSync(absolute).isDirectory()) {
    throw new Error(`dist directory not found: ${distDir}`)
  }
  const manifest = readVersionManifest(absolute, errors)
  if (expectedVersion && manifest.version && manifest.version !== expectedVersion) {
    errors.push(`version 不匹配: expected=${expectedVersion} actual=${manifest.version}`)
  }
  if (expectedGitSha && manifest.gitSha && manifest.gitSha !== expectedGitSha) {
    errors.push(`gitSha 不匹配: expected=${expectedGitSha} actual=${manifest.gitSha}`)
  }
  const html = verifyDistAssets(absolute, errors)
  const serviceWorker = verifyServiceWorker(absolute, errors)
  if (errors.length > 0) {
    throw new Error(`release compatibility failed:\n- ${errors.join('\n- ')}`)
  }
  return {
    dist: absolute,
    version: manifest.version,
    gitSha: manifest.gitSha,
    builtAt: manifest.builtAt,
    htmlSha256: html.htmlSha256,
    indexRefs: html.indexRefs,
    serviceWorker,
  }
}

/** 核对 Nginx 缓存策略：HTML/版本清单/固定名称资源不可长期缓存，指纹资源保持 immutable。 */
export function verifyCachePolicy(templateText) {
  const errors = []
  const block = (pattern, label) => {
    const match = templateText.match(pattern)
    if (!match) {
      errors.push(`缺少 Nginx 缓存区块: ${label}`)
      return ''
    }
    return match[1]
  }
  const indexBlock = block(/location\s*=\s*\/index\.html\s*\{([\s\S]*?)\}/, '/index.html')
  if (indexBlock && !indexBlock.includes('no-cache, no-store, must-revalidate')) {
    errors.push('/index.html 必须使用 no-cache, no-store, must-revalidate')
  }
  const versionBlock = block(/location\s*=\s*\/version\.json\s*\{([\s\S]*?)\}/, '/version.json')
  if (versionBlock && !versionBlock.includes('no-cache, no-store, must-revalidate')) {
    errors.push('/version.json 必须使用 no-cache, no-store, must-revalidate')
  }
  const hashedBlock = block(
    /location\s+~\*\s+\^\/\(assets\|fonts\|img\)\/[^{]*\{([\s\S]*?)\}/,
    '指纹静态资源',
  )
  if (hashedBlock && !hashedBlock.includes('immutable')) {
    errors.push('指纹静态资源必须使用 immutable 长缓存')
  }
  const iconsBlock = block(/location\s+\^~\s+\/icons\/\s*\{([\s\S]*?)\}/, '/icons/')
  if (iconsBlock && !iconsBlock.includes('no-cache')) {
    errors.push('/icons/ 必须使用 no-cache')
  }
  const manifestBlock = block(/location\s*=\s*\/manifest\.webmanifest\s*\{([\s\S]*?)\}/, '/manifest.webmanifest')
  if (manifestBlock && !manifestBlock.includes('no-cache')) {
    errors.push('/manifest.webmanifest 必须使用 no-cache')
  }
  const rootBlock = block(/location\s+\/\s*\{([\s\S]*?)\}/, 'SPA 回退与 sw.js')
  if (rootBlock && !rootBlock.includes('no-cache')) {
    errors.push('SPA 回退与 sw.js 入口必须使用 no-cache')
  }
  return errors
}

/** 同时校验当前制品与回滚目标制品，防止回滚到不完整或与当前相同的构建。 */
export function verifyRollbackPair({ currentDir, previousDir, expectedVersion, expectedGitSha } = {}) {
  if (!previousDir) throw new Error('previousDir is required for rollback verification')
  const current = verifyReleaseArtifacts({
    distDir: currentDir,
    expectedVersion,
    expectedGitSha,
  })
  const previous = verifyReleaseArtifacts({ distDir: previousDir })
  if (current.gitSha === previous.gitSha) {
    throw new Error('rollback target must differ from current gitSha')
  }
  return { current, previous }
}

function parseCli(argv) {
  const options = {
    dist: 'dist',
    previous: '',
    nginx: join(root, 'nginx/default.conf.template'),
    out: '',
    expectedVersion: '',
    expectedGitSha: '',
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    const readValue = () => {
      const value = argv[index + 1]
      if (!value) throw new Error(`${arg} requires a value`)
      index += 1
      return value
    }
    if (arg === '--dist') options.dist = readValue()
    else if (arg === '--previous') options.previous = readValue()
    else if (arg === '--nginx') options.nginx = readValue()
    else if (arg === '--out') options.out = readValue()
    else if (arg === '--expected-version') options.expectedVersion = readValue()
    else if (arg === '--expected-sha') options.expectedGitSha = readValue()
    else throw new Error(`unknown option: ${arg}`)
  }
  if (!options.expectedVersion && options.dist === 'dist') {
    options.expectedVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
  }
  if (!options.expectedGitSha) {
    options.expectedGitSha = process.env.RELEASE_EXPECTED_GIT_SHA || process.env.GITHUB_SHA || ''
  }
  return options
}

export function main(argv = process.argv.slice(2)) {
  let options
  try {
    options = parseCli(argv)
  } catch (error) {
    console.error(`[release-compat] ${error.message}`)
    return 2
  }
  try {
    const nginxPath = resolve(options.nginx)
    if (!existsSync(nginxPath)) {
      console.error(`[release-compat] nginx config not found: ${options.nginx}`)
      return 1
    }
    const cacheErrors = verifyCachePolicy(readFileSync(nginxPath, 'utf8'))
    if (cacheErrors.length > 0) {
      console.error(`[release-compat] ${cacheErrors.join('; ')}`)
      return 1
    }
    const result = options.previous
      ? verifyRollbackPair({
          currentDir: options.dist,
          previousDir: options.previous,
          expectedVersion: options.expectedVersion,
          expectedGitSha: options.expectedGitSha || undefined,
        })
      : verifyReleaseArtifacts({
          distDir: options.dist,
          expectedVersion: options.expectedVersion,
          expectedGitSha: options.expectedGitSha || undefined,
        })
    const payload = {
      checkedAt: new Date().toISOString(),
      cachePolicy: 'ok',
      ...result,
    }
    if (options.out) {
      const target = resolve(options.out)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`)
    }
    const current = payload.current ?? payload
    const label = relative(process.cwd(), current.dist) || '.'
    console.log(
      `[release-compat] ok dist=${label} version=${current.version} gitSha=${current.gitSha} precache=${current.serviceWorker.precacheCount}`,
    )
    return 0
  } catch (error) {
    console.error(`[release-compat] ${error.message}`)
    return 1
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(main())
}
