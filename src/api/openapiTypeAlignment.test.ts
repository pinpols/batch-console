import { describe, expect, it } from 'vitest'
import generatedSource from '@/types/api.generated.ts?raw'

const apiSources = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

// ARCH-20261113-02 前端守卫：仅允许少量已登记的历史局部覆盖，禁止在 src/api/*.ts 中新增与 OpenAPI 生成 schema 同名的手写 interface。
const LEGACY_HANDWRITTEN_SCHEMA_ALLOWLIST = new Set([
  'tenants.ts:TenantConfigBatchInitResponse',
  'workflowDesigner.ts:WorkflowDefinitionFullUpdateRequest',
])

describe('OpenAPI generated type alignment (ARCH-20261113-02)', () => {
  it('prevents new handwritten interfaces in src/api that collide with generated OpenAPI schemas', () => {
    const schemaBlock = generatedSource.split('schemas: {')[1]?.split('responses:')[0] ?? ''
    const generatedSchemas = new Set<string>()
    for (const match of schemaBlock.matchAll(/^\s{4}([A-Z][A-Za-z0-9_]+):/gm)) {
      if (match[1]) generatedSchemas.add(match[1])
    }
    expect(generatedSchemas.size).toBeGreaterThan(100)

    const unexpectedCollisions: string[] = []
    for (const [relPath, content] of Object.entries(apiSources)) {
      const file = relPath.replace(/^\.\//, '')
      for (const match of content.matchAll(/^export\s+interface\s+([A-Z][A-Za-z0-9_]+)/gm)) {
        const name = match[1]
        if (!name || !generatedSchemas.has(name)) continue
        const key = `${file}:${name}`
        if (!LEGACY_HANDWRITTEN_SCHEMA_ALLOWLIST.has(key)) {
          unexpectedCollisions.push(key)
        }
      }
    }

    expect(unexpectedCollisions).toEqual([])
  })
})
