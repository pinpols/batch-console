// 用途：验证桌面表格列宽治理门禁（check-table-widths.mjs）的全部 7 条正反例规则。
// 用法：node --test scripts/tests/table-widths.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { checkTableWidthsInSource } from '../check-table-widths.mjs'

const COL_MAP = new Map([
  ['DATETIME', 168],
  ['BIZ_DATE', 118],
  ['STATUS', 120],
  ['BOOL', 96],
  ['ID', 88],
])

function check(templateBody) {
  return checkTableWidthsInSource('src/views/demo/DemoTable.vue', `<template>${templateBody}</template>`, COL_MAP)
}

test('合法列宽配置全部放行', () => {
  const res = check(`
    <ProTable :data="rows">
      <el-table-column prop="id" :width="COL_WIDTH.ID" />
      <el-table-column prop="name" min-width="220" />
      <el-table-column prop="bizDate" :width="COL_WIDTH.BIZ_DATE" />
      <el-table-column prop="enabled" :width="COL_WIDTH.BOOL">
        <template #default="{ row }"><StatusTag :status="row.enabled" /></template>
      </el-table-column>
      <el-table-column prop="status" :width="COL_WIDTH.STATUS">
        <template #default="{ row }"><StatusTag :status="row.status" /></template>
      </el-table-column>
      <DatetimeColumn prop="createdAt" :width="COL_WIDTH.DATETIME" />
      <el-table-column width="170">
        <template #default><el-button>编辑</el-button><el-button>删除</el-button></template>
      </el-table-column>
    </ProTable>
  `)
  assert.equal(res.tableCount, 1)
  assert.deepEqual(res.violations, [])
})

test('拦截过窄的时间、业务日、状态、区间、按钮与数字 ID 列', () => {
  const res = check(`
    <el-table :data="rows">
      <el-table-column prop="id" width="60" />
      <el-table-column prop="bizDate" width="100" />
      <el-table-column prop="enabled" width="70">
        <template #default><StatusTag status="YES" /></template>
      </el-table-column>
      <el-table-column prop="status" width="96">
        <template #default><StatusTag status="RUNNING" /></template>
      </el-table-column>
      <DatetimeColumn prop="updatedAt" width="140" />
      <el-table-column width="180">
        <template #default><DatetimeText :value="a" /><DatetimeText :value="b" /></template>
      </el-table-column>
      <el-table-column width="120">
        <template #default><el-button>A</el-button><el-button>B</el-button></template>
      </el-table-column>
      <el-table-column width="80">
        <template #default><el-button>查看</el-button></template>
      </el-table-column>
    </el-table>
  `)
  assert.ok(res.violations.some((v) => v.includes('数字 ID 列')))
  assert.ok(res.violations.some((v) => v.includes('业务日列')))
  assert.ok(res.violations.some((v) => v.includes('布尔状态列')))
  assert.ok(res.violations.some((v) => v.includes('状态列 [status]')))
  assert.ok(res.violations.some((v) => v.includes('DatetimeColumn')))
  assert.ok(res.violations.some((v) => v.includes('单行起止时间列')))
  assert.ok(res.violations.some((v) => v.includes('多按钮操作列')))
  assert.ok(res.violations.some((v) => v.includes('单按钮操作列')))
})

test('拦截短列在 1920px 大屏使用 min-width 导致的空白膨胀', () => {
  const res = check(`
    <ProTable :data="rows">
      <el-table-column prop="status" min-width="120" />
      <el-table-column prop="priority" min-width="100" />
    </ProTable>
  `)
  assert.ok(res.violations.some((v) => v.includes('短列 [status]') && v.includes('1920px')))
})

test('拦截表头与内容对齐不一致，对非开关列 align="center" 输出非阻断提示并放行纯开关列', () => {
  const res = check(`
    <ProTable :data="rows">
      <el-table-column prop="name" min-width="200" header-align="center" />
      <el-table-column prop="status" width="120" align="center" />
      <el-table-column prop="enabled" width="80" align="center">
        <template #default="{ row }"><el-switch :model-value="row.enabled" /></template>
      </el-table-column>
      <el-table-column type="selection" width="48" align="center" />
    </ProTable>
  `)
  assert.equal(res.violations.length, 1)
  assert.ok(res.violations[0].includes('header-align="center"'))
  assert.equal(res.warnings.length, 1)
  assert.ok(res.warnings[0].includes('[status]'))
})
