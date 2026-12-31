#!/usr/bin/env node
// 用途：校验前端 Dockerfile OCI 镜像标签、构建工作流透传及 Compose 容器标签规范。
// 用法：在仓库根目录执行 node scripts/check-container-governance.mjs。
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GATE_CODE = 'FE_CONTAINER_GOVERNANCE'
const GATE_NAME = '容器镜像与 Compose 标签治理'

export const REQUIRED_OCI_LABELS = {
  'org.opencontainers.image.title': 'batch-console',
  'org.opencontainers.image.source': 'https://github.com/pinpols/batch-console',
  'org.opencontainers.image.revision': '${BUILD_REVISION}',
  'org.opencontainers.image.version': '${BUILD_VERSION}',
  'org.opencontainers.image.vendor': 'pinpols',
  'org.opencontainers.image.licenses': 'Apache-2.0',
}

export const REQUIRED_COMPOSE_LABELS = {
  'io.github.pinpols.batch.project': 'batch-console',
  'io.github.pinpols.batch.stack': 'app',
  'io.github.pinpols.batch.role': 'frontend',
  'io.github.pinpols.batch.managed-by': 'compose',
}

const COMPOSE_FILES = ['docker-compose.yml', 'docker-compose.deploy.yml']

function stripQuotes(value) {
  const trimmed = value.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

/**
 * 合并 Dockerfile 中以反斜杠续行的指令行，便于统一解析。
 * @param {string} text
 * @returns {string[]}
 */
function joinDockerfileContinuations(text) {
  const result = []
  let buffer = ''
  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!buffer && (!trimmed || trimmed.startsWith('#'))) continue
    if (buffer && trimmed.startsWith('#')) continue
    if (rawLine.trimEnd().endsWith('\\')) {
      buffer += `${rawLine.trimEnd().slice(0, -1).trim()} `
      continue
    }
    buffer += rawLine.trim()
    result.push(buffer.trim())
    buffer = ''
  }
  if (buffer.trim()) result.push(buffer.trim())
  return result
}

/**
 * 线性解析 Dockerfile LABEL 指令中的 key=value 键值（避免正则回溯）。
 * @param {string} body
 * @returns {Array<[string, string]>}
 */
function parseLabelPairs(body) {
  const pairs = []
  let i = 0
  const len = body.length
  while (i < len) {
    while (i < len && /\s/.test(body[i])) i += 1
    if (i >= len) break
    const keyStart = i
    while (i < len && /[A-Za-z0-9._-]/.test(body[i])) i += 1
    const key = body.slice(keyStart, i)
    if (!key || body[i] !== '=') {
      while (i < len && !/\s/.test(body[i])) i += 1
      continue
    }
    i += 1
    const valStart = i
    const quote = body[i]
    if (quote === '"' || quote === "'") {
      i += 1
      while (i < len && body[i] !== quote) {
        if (body[i] === '\\' && i + 1 < len) i += 2
        else i += 1
      }
      if (i < len && body[i] === quote) i += 1
    } else {
      while (i < len && !/\s/.test(body[i])) i += 1
    }
    pairs.push([key, stripQuotes(body.slice(valStart, i))])
  }
  return pairs
}

/**
 * 提取 Dockerfile runtime 阶段声明的 ARG 集合与 LABEL 键值对。
 * @param {string} dockerfileText
 */
export function parseRuntimeStage(dockerfileText) {
  const instructions = joinDockerfileContinuations(dockerfileText)
  let inRuntime = false
  let foundRuntime = false
  const args = new Set()
  const labels = new Map()

  for (const line of instructions) {
    if (/^FROM\s+/i.test(line)) {
      inRuntime = /\bAS\s+runtime\b/i.test(line)
      if (inRuntime) foundRuntime = true
      continue
    }
    if (!inRuntime) continue

    const argMatch = /^ARG\s+([A-Za-z_][A-Za-z0-9_]*)(?:=.*)?$/.exec(line)
    if (argMatch) {
      args.add(argMatch[1])
      continue
    }

    if (/^LABEL\s+/i.test(line)) {
      const body = line.replace(/^LABEL\s+/i, '')
      for (const [key, value] of parseLabelPairs(body)) {
        labels.set(key, value)
      }
    }
  }

  return { foundRuntime, args, labels }
}

/**
 * 校验 Dockerfile 运行阶段的构建参数与标准 OCI LABEL。
 * @param {string} dockerfileText
 * @returns {string[]}
 */
export function validateDockerfile(dockerfileText) {
  const errors = []
  const { foundRuntime, args, labels } = parseRuntimeStage(dockerfileText)
  if (!foundRuntime) {
    return ['Dockerfile 缺少 AS runtime 运行阶段']
  }

  for (const requiredArg of ['BUILD_REVISION', 'BUILD_VERSION']) {
    if (!args.has(requiredArg)) {
      errors.push(`Dockerfile runtime 阶段缺少构建参数 ARG ${requiredArg}`)
    }
  }

  if (!labels.get('org.opencontainers.image.description')?.trim()) {
    errors.push('Dockerfile runtime 阶段缺少非空 LABEL org.opencontainers.image.description')
  }

  for (const [key, expected] of Object.entries(REQUIRED_OCI_LABELS)) {
    const actual = labels.get(key)
    if (actual !== expected) {
      errors.push(
        `Dockerfile runtime 阶段 LABEL ${key} 不符合约定（期望 "${expected}"，实际 ${actual === undefined ? '缺失' : `"${actual}"`}）`,
      )
    }
  }

  return errors
}

/**
 * 解析 Compose 文件中各 service 下的 labels 键值映射（支持映射与列表两种语法）。
 * @param {string} yamlText
 * @returns {Map<string, Map<string, string>>}
 */
export function parseComposeServiceLabels(yamlText) {
  const services = new Map()
  let inServices = false
  let currentService = null
  let inLabels = false
  let labelsIndent = 0

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const indent = rawLine.length - rawLine.trimStart().length
    if (indent === 0) {
      inServices = trimmed === 'services:'
      currentService = null
      inLabels = false
      continue
    }
    if (!inServices) continue

    if (indent === 2) {
      const svcMatch = /^([A-Za-z0-9._-]+):(?:\s*#.*)?$/.exec(trimmed)
      if (svcMatch) {
        currentService = svcMatch[1]
        services.set(currentService, new Map())
      } else {
        currentService = null
      }
      inLabels = false
      continue
    }

    if (!currentService) continue

    if (indent === 4) {
      if (/^labels:\s*(?:#.*)?$/.test(trimmed)) {
        inLabels = true
        labelsIndent = indent
      } else {
        inLabels = false
      }
      continue
    }

    if (inLabels && indent > labelsIndent) {
      const listMatch = /^-\s*(.+)$/.exec(trimmed)
      if (listMatch) {
        const entry = stripQuotes(listMatch[1])
        const eqIndex = entry.indexOf('=')
        if (eqIndex > 0) {
          services
            .get(currentService)
            .set(entry.slice(0, eqIndex).trim(), stripQuotes(entry.slice(eqIndex + 1)))
        }
        continue
      }
      const mapMatch = /^([A-Za-z0-9._-]+):\s*(.+)$/.exec(trimmed)
      if (mapMatch) {
        const rawValue = mapMatch[2].replace(/\s+#.*$/, '')
        services.get(currentService).set(mapMatch[1], stripQuotes(rawValue))
      }
    }
  }

  return services
}

/**
 * 校验单个 Compose 文件内所有服务均声明统一 io.github.pinpols.batch.* 标签。
 * @param {string} fileName
 * @param {string} yamlText
 * @returns {string[]}
 */
export function validateComposeFile(fileName, yamlText) {
  const errors = []
  const services = parseComposeServiceLabels(yamlText)
  if (services.size === 0) {
    return [`${fileName}: 未解析到任何 Compose service`]
  }

  for (const [serviceName, labels] of services) {
    for (const key of labels.keys()) {
      if (key.startsWith('com.otterflow.')) {
        errors.push(
          `${fileName} service "${serviceName}" 禁止使用旧命名空间标签 ${key}，请使用 io.github.pinpols.batch.*`,
        )
      }
    }
    for (const [key, expected] of Object.entries(REQUIRED_COMPOSE_LABELS)) {
      const actual = labels.get(key)
      if (actual !== expected) {
        errors.push(
          `${fileName} service "${serviceName}" 标签 ${key} 不符合约定（期望 "${expected}"，实际 ${actual === undefined ? '缺失' : `"${actual}"`}）`,
        )
      }
    }
  }

  return errors
}

/**
 * 校验镜像发布工作流已透传 BUILD_REVISION / BUILD_VERSION 与核心 OCI 标签。
 * @param {string} workflowText
 * @returns {string[]}
 */
export function validateBuildImageWorkflow(workflowText) {
  const errors = []
  if (!/BUILD_REVISION=/.test(workflowText)) {
    errors.push('.github/workflows/build-image.yml 缺少 build-args 中的 BUILD_REVISION 透传')
  }
  if (!/BUILD_VERSION=/.test(workflowText)) {
    errors.push('.github/workflows/build-image.yml 缺少 build-args 中的 BUILD_VERSION 透传')
  }
  if (
    !/org\.opencontainers\.image\.source=https:\/\/github\.com\/pinpols\/batch-console/.test(
      workflowText,
    )
  ) {
    errors.push('.github/workflows/build-image.yml 缺少 org.opencontainers.image.source 元数据标签')
  }
  if (!/org\.opencontainers\.image\.revision=/.test(workflowText)) {
    errors.push(
      '.github/workflows/build-image.yml 缺少 org.opencontainers.image.revision 元数据标签',
    )
  }
  return errors
}

/**
 * 执行仓库级容器标签治理校验。
 * @param {string} repoRoot
 * @returns {string[]}
 */
export function validateContainerGovernance(repoRoot = root) {
  const errors = []
  const dockerfilePath = join(repoRoot, 'Dockerfile')
  if (!existsSync(dockerfilePath)) {
    errors.push('缺少 Dockerfile')
  } else {
    errors.push(...validateDockerfile(readFileSync(dockerfilePath, 'utf8')))
  }

  for (const composeFile of COMPOSE_FILES) {
    const composePath = join(repoRoot, composeFile)
    if (!existsSync(composePath)) {
      errors.push(`缺少 ${composeFile}`)
    } else {
      errors.push(...validateComposeFile(composeFile, readFileSync(composePath, 'utf8')))
    }
  }

  const buildWorkflowPath = join(repoRoot, '.github/workflows/build-image.yml')
  if (!existsSync(buildWorkflowPath)) {
    errors.push('缺少 .github/workflows/build-image.yml')
  } else {
    errors.push(...validateBuildImageWorkflow(readFileSync(buildWorkflowPath, 'utf8')))
  }

  return errors
}

export function main() {
  const errors = validateContainerGovernance(root)
  if (errors.length > 0) {
    console.error(`❌ 不通过 | code=${GATE_CODE} | gate=${GATE_NAME} | exit_code=1`)
    for (const error of errors) console.error(`  - ${error}`)
    return 1
  }
  console.log(`✅ 通过 | code=${GATE_CODE} | gate=${GATE_NAME}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
