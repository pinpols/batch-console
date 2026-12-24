import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  detectBackendContractRisks,
  detectPrOverlaps,
  isBackendContractFile,
  isHotspotFile,
} from '../local/pr-preflight-sync.mjs'

describe('pr-preflight-sync', () => {
  it('detects file overlaps with other open PRs and highlights hotspots', () => {
    assert.equal(isHotspotFile('src/types/api.generated.ts'), true)
    assert.equal(isHotspotFile('src/locales/zh-CN.ts'), true)
    assert.equal(isHotspotFile('src/views/ops/OpsSummary.vue'), false)

    const localFiles = ['src/views/ops/OpsSummary.vue', 'src/locales/zh-CN.ts']
    const openPrs = [
      {
        number: 561,
        title: 'feat: self branch',
        headRefName: 'feature/my-branch',
        url: 'https://example.com/561',
        files: [{ path: 'src/views/ops/OpsSummary.vue' }],
      },
      {
        number: 562,
        title: 'fix: overlap locale',
        headRefName: 'fix/other',
        url: 'https://example.com/562',
        files: [{ path: 'src/locales/zh-CN.ts' }, { path: 'src/App.vue' }],
      },
      {
        number: 563,
        title: 'docs: unrelated',
        headRefName: 'docs/unrelated',
        url: 'https://example.com/563',
        files: [{ path: 'docs/README.md' }],
      },
    ]

    const overlaps = detectPrOverlaps(localFiles, openPrs, 'feature/my-branch')
    assert.equal(overlaps.length, 1)
    assert.equal(overlaps[0].number, 562)
    assert.deepEqual(overlaps[0].sharedFiles, ['src/locales/zh-CN.ts'])
    assert.deepEqual(overlaps[0].hotspotFiles, ['src/locales/zh-CN.ts'])
  })

  it('detects paired backend OpenAPI/Console API contract risks', () => {
    assert.equal(isBackendContractFile('docs/api/console-api.openapi.yaml'), true)
    assert.equal(isBackendContractFile('batch-console-api/src/Main.java'), true)
    assert.equal(isBackendContractFile('README.md'), false)

    const backendPrs = [
      {
        number: 1655,
        title: 'feat(api): add summary field',
        headRefName: 'feat/api-summary',
        url: 'https://example.com/1655',
        files: [{ path: 'docs/api/console-api.openapi.yaml' }],
      },
      {
        number: 1656,
        title: 'docs: update readme',
        headRefName: 'docs/readme',
        url: 'https://example.com/1656',
        files: [{ path: 'README.md' }],
      },
    ]

    const high = detectBackendContractRisks(['src/api/ops.ts'], backendPrs)
    assert.equal(high.localTouchesApi, true)
    assert.equal(high.risks.length, 1)
    assert.equal(high.risks[0].highRisk, true)

    const low = detectBackendContractRisks(['src/views/ops/OpsSummary.vue'], backendPrs)
    assert.equal(low.localTouchesApi, false)
    assert.equal(low.risks.length, 1)
    assert.equal(low.risks[0].highRisk, false)
  })
})
