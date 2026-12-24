import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { classifyPrFiles, computeSizeLabel } from '../ci/classify-pr-labels.mjs'

describe('classify-pr-labels', () => {
  it('computes size buckets across thresholds', () => {
    assert.equal(computeSizeLabel(10), 'size/XS')
    assert.equal(computeSizeLabel(120), 'size/S')
    assert.equal(computeSizeLabel(350), 'size/M')
    assert.equal(computeSizeLabel(750), 'size/L')
    assert.equal(computeSizeLabel(1200), 'size/XL')
  })

  it('ignores lockfiles and generated API types in size calculation and detects area labels', () => {
    const result = classifyPrFiles([
      { filename: 'package-lock.json', additions: 5000, deletions: 2000 },
      { filename: 'src/types/api.generated.ts', additions: 800, deletions: 100 },
      { filename: 'src/views/reports/ReportExportHub.vue', additions: 30, deletions: 10 },
      { filename: 'src/views-mobile/MobileHome.vue', additions: 5, deletions: 2 },
      { filename: '.github/workflows/pr-gate.yml', additions: 10, deletions: 5 },
      { filename: 'docs/runbook/ci.md', additions: 8, deletions: 2 },
    ])
    assert.equal(result.effectiveLines, 72)
    assert.equal(result.sizeLabel, 'size/S')
    assert.equal(result.oversized, false)
    assert.deepEqual(result.areaLabels, [
      'area/api',
      'area/ci',
      'area/desktop',
      'area/docs',
      'area/mobile',
    ])
  })
})
