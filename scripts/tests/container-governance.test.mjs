// 用途：校验容器镜像 OCI 标签与 Compose io.github.pinpols.batch.* 标签治理门禁的正反例。
// 用法：在仓库根目录执行 node --test scripts/tests/container-governance.test.mjs。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  validateBuildImageWorkflow,
  validateComposeFile,
  validateContainerGovernance,
  validateDockerfile,
} from '../check-container-governance.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

test('当前仓库 Dockerfile、Compose 与 build-image workflow 通过容器标签治理校验', () => {
  assert.deepEqual(validateContainerGovernance(root), [])
})

test('Dockerfile 缺失 OCI LABEL 或 runtime 阶段构建参数时必须阻断', () => {
  const dockerfile = readFileSync(join(root, 'Dockerfile'), 'utf8')
  const missingRevisionArg = dockerfile.replace(/^ARG BUILD_REVISION=.*$/m, '')
  const argErrors = validateDockerfile(missingRevisionArg)
  assert.ok(
    argErrors.some((msg) => msg.includes('ARG BUILD_REVISION')),
    `应拦住缺失 BUILD_REVISION：${argErrors.join('; ')}`,
  )

  const missingVendorLabel = dockerfile.replace(/org\.opencontainers\.image\.vendor="pinpols"/, 'org.opencontainers.image.vendor="wrong"')
  const labelErrors = validateDockerfile(missingVendorLabel)
  assert.ok(
    labelErrors.some((msg) => msg.includes('org.opencontainers.image.vendor')),
    `应拦住错误的 vendor 标签：${labelErrors.join('; ')}`,
  )
})

test('Compose 缺失标准标签或误用旧命名空间时必须阻断', () => {
  const missingLabelCompose = `
services:
  frontend:
    image: batch-console:latest
    labels:
      io.github.pinpols.batch.project: batch-console
      io.github.pinpols.batch.stack: app
      io.github.pinpols.batch.role: frontend
`
  const missingErrors = validateComposeFile('docker-compose.yml', missingLabelCompose)
  assert.ok(
    missingErrors.some((msg) => msg.includes('io.github.pinpols.batch.managed-by')),
    `应拦住缺失 managed-by 标签：${missingErrors.join('; ')}`,
  )

  const legacyNamespaceCompose = `
services:
  frontend:
    image: batch-console:latest
    labels:
      com.otterflow.project: batch-console
      io.github.pinpols.batch.project: batch-console
      io.github.pinpols.batch.stack: app
      io.github.pinpols.batch.role: frontend
      io.github.pinpols.batch.managed-by: compose
`
  const legacyErrors = validateComposeFile('docker-compose.yml', legacyNamespaceCompose)
  assert.ok(
    legacyErrors.some((msg) => msg.includes('com.otterflow.project')),
    `应拦住旧命名空间 com.otterflow.*：${legacyErrors.join('; ')}`,
  )
})

test('Compose 列表语法标签有效，build-image workflow 缺少 BUILD_VERSION 透传时阻断', () => {
  const listStyleCompose = `
services:
  frontend:
    image: batch-console:latest
    labels:
      - 'io.github.pinpols.batch.project=batch-console'
      - 'io.github.pinpols.batch.stack=app'
      - 'io.github.pinpols.batch.role=frontend'
      - 'io.github.pinpols.batch.managed-by=compose'
`
  assert.deepEqual(validateComposeFile('docker-compose.yml', listStyleCompose), [])

  const workflow = readFileSync(join(root, '.github/workflows/build-image.yml'), 'utf8')
  const brokenWorkflow = workflow.replace(/BUILD_VERSION=.*\n/, '')
  const wfErrors = validateBuildImageWorkflow(brokenWorkflow)
  assert.ok(
    wfErrors.some((msg) => msg.includes('BUILD_VERSION')),
    `应拦住缺失 BUILD_VERSION 透传：${wfErrors.join('; ')}`,
  )
})
