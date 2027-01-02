/**
 * Workflow 设计器内置模板（遵循 WF-END-0102 单入口、单出口与显式分叉汇聚规范）。
 *
 * 6 个内置模板均使用大写 START / END，非 CONDITION 边不携带 label/conditionExpr：
 * - linear3: 串行直连 START → JOB A → JOB B → JOB C → END
 * - fanOut: START → FORK(GATEWAY) → 3 路 JOB → JOIN(GATEWAY, ALL) → END
 * - fanIn: START → FORK(GATEWAY) → 2 路 JOB → JOIN(GATEWAY, ALL) → END
 * - conditionalBranch: START → ROUTER(GATEWAY) → CONDITION 双路 → JOIN(GATEWAY, ANY) → END
 * - failureCompensation: 失败补偿 START → MAIN_JOB →（成功直连 / 失败经 FALLBACK_JOB 成功后）→ JOIN(ANY) → END
 *   注：主作业失败且补偿成功时，WorkflowRun 终态仍保持 FAILED。
 * - nOfJoin: START → FORK → 3 路 JOB → JOIN(GATEWAY, N_OF 2/3) → SUMMARY_JOB → END
 *
 * 节点 x/y 坐标已预排,用户拉入后无需再点"自动布局"。
 */
import type { WorkflowDefinitionJson } from '../types'

export interface DesignerTemplate {
  key: 'linear3' | 'fanOut' | 'fanIn' | 'conditionalBranch' | 'failureCompensation' | 'nOfJoin'
  labelKey: string
  descKey: string
  definition: WorkflowDefinitionJson
}

const linear3: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 80 },
    { nodeCode: 'job_a', nodeName: 'JOB A', nodeType: 'JOB', x: 260, y: 80 },
    { nodeCode: 'job_b', nodeName: 'JOB B', nodeType: 'JOB', x: 440, y: 80 },
    { nodeCode: 'job_c', nodeName: 'JOB C', nodeType: 'JOB', x: 620, y: 80 },
    { nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 800, y: 80 },
  ],
  edges: [
    { sourceNodeCode: 'START', targetNodeCode: 'job_a', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_a', targetNodeCode: 'job_b', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_b', targetNodeCode: 'job_c', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_c', targetNodeCode: 'END', edgeType: 'SUCCESS' },
  ],
}

const fanOut: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'fork', nodeName: '并行分发', nodeType: 'GATEWAY', x: 260, y: 200 },
    { nodeCode: 'job_a', nodeName: 'JOB A', nodeType: 'JOB', x: 480, y: 80 },
    { nodeCode: 'job_b', nodeName: 'JOB B', nodeType: 'JOB', x: 480, y: 200 },
    { nodeCode: 'job_c', nodeName: 'JOB C', nodeType: 'JOB', x: 480, y: 320 },
    {
      nodeCode: 'join',
      nodeName: '汇聚网关',
      nodeType: 'GATEWAY',
      joinMode: 'ALL',
      x: 740,
      y: 200,
    },
    { nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 960, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'START', targetNodeCode: 'fork', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'job_a', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'job_b', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'job_c', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_a', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_b', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_c', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'join', targetNodeCode: 'END', edgeType: 'SUCCESS' },
  ],
}

const fanIn: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'fork', nodeName: '并行分发', nodeType: 'GATEWAY', x: 260, y: 200 },
    { nodeCode: 'job_a', nodeName: 'JOB A', nodeType: 'JOB', x: 480, y: 120 },
    { nodeCode: 'job_b', nodeName: 'JOB B', nodeType: 'JOB', x: 480, y: 280 },
    {
      nodeCode: 'join',
      nodeName: '汇聚网关',
      nodeType: 'GATEWAY',
      joinMode: 'ALL',
      x: 740,
      y: 200,
    },
    { nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 960, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'START', targetNodeCode: 'fork', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'job_a', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'job_b', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_a', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'job_b', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'join', targetNodeCode: 'END', edgeType: 'SUCCESS' },
  ],
}

const conditionalBranch: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'router', nodeName: '条件路由', nodeType: 'GATEWAY', x: 260, y: 200 },
    { nodeCode: 'high_amount', nodeName: '大额处理', nodeType: 'JOB', x: 520, y: 110 },
    { nodeCode: 'normal_amount', nodeName: '常规处理', nodeType: 'JOB', x: 520, y: 290 },
    {
      nodeCode: 'join',
      nodeName: '汇聚网关',
      nodeType: 'GATEWAY',
      joinMode: 'ANY',
      x: 800,
      y: 200,
    },
    { nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 1040, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'START', targetNodeCode: 'router', edgeType: 'SUCCESS' },
    {
      sourceNodeCode: 'router',
      targetNodeCode: 'high_amount',
      edgeType: 'CONDITION',
      label: 'amount >= 10000',
    },
    {
      sourceNodeCode: 'router',
      targetNodeCode: 'normal_amount',
      edgeType: 'CONDITION',
      label: 'amount < 10000',
    },
    { sourceNodeCode: 'high_amount', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'normal_amount', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'join', targetNodeCode: 'END', edgeType: 'SUCCESS' },
  ],
}

/**
 * 失败补偿模板：主作业成功或补偿作业成功后均通过 SUCCESS 边汇入 JOIN(ANY) 再进入唯一 END。
 * 注意：当主作业失败且补偿作业成功时，整条 WorkflowRun 终态仍保持 FAILED（补偿只做善后，不洗白主作业失败记录）。
 */
const failureCompensation: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'main_job', nodeName: '主处理作业', nodeType: 'JOB', x: 280, y: 200 },
    { nodeCode: 'fallback_job', nodeName: '失败补偿作业', nodeType: 'JOB', x: 560, y: 310 },
    {
      nodeCode: 'join',
      nodeName: '汇聚网关',
      nodeType: 'GATEWAY',
      joinMode: 'ANY',
      x: 840,
      y: 200,
    },
    { nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 1060, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'START', targetNodeCode: 'main_job', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'main_job', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'main_job', targetNodeCode: 'fallback_job', edgeType: 'FAILURE' },
    { sourceNodeCode: 'fallback_job', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'join', targetNodeCode: 'END', edgeType: 'SUCCESS' },
  ],
}

const nOfJoin: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 220 },
    { nodeCode: 'fork', nodeName: '并行分发', nodeType: 'GATEWAY', x: 260, y: 220 },
    { nodeCode: 'branch_1', nodeName: '分支作业 1', nodeType: 'JOB', x: 520, y: 80 },
    { nodeCode: 'branch_2', nodeName: '分支作业 2', nodeType: 'JOB', x: 520, y: 220 },
    { nodeCode: 'branch_3', nodeName: '分支作业 3', nodeType: 'JOB', x: 520, y: 360 },
    {
      nodeCode: 'join',
      nodeName: '汇聚网关',
      nodeType: 'GATEWAY',
      joinMode: 'N_OF',
      joinThreshold: 2,
      x: 820,
      y: 220,
    },
    { nodeCode: 'summary', nodeName: '汇总作业', nodeType: 'JOB', x: 1080, y: 220 },
    { nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 1360, y: 220 },
  ],
  edges: [
    { sourceNodeCode: 'START', targetNodeCode: 'fork', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'branch_1', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'branch_2', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'branch_3', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'branch_1', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'branch_2', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'branch_3', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'join', targetNodeCode: 'summary', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'summary', targetNodeCode: 'END', edgeType: 'SUCCESS' },
  ],
}

export const BUILTIN_TEMPLATES: DesignerTemplate[] = [
  {
    key: 'linear3',
    labelKey: 'workflowDesignerPolish.templateLinear3',
    descKey: 'workflowDesignerPolish.templateLinear3Desc',
    definition: linear3,
  },
  {
    key: 'fanOut',
    labelKey: 'workflowDesignerPolish.templateFanOut',
    descKey: 'workflowDesignerPolish.templateFanOutDesc',
    definition: fanOut,
  },
  {
    key: 'fanIn',
    labelKey: 'workflowDesignerPolish.templateFanIn',
    descKey: 'workflowDesignerPolish.templateFanInDesc',
    definition: fanIn,
  },
  {
    key: 'conditionalBranch',
    labelKey: 'workflowDesignerPolish.templateConditionalBranch',
    descKey: 'workflowDesignerPolish.templateConditionalBranchDesc',
    definition: conditionalBranch,
  },
  {
    key: 'failureCompensation',
    labelKey: 'workflowDesignerPolish.templateFailureCompensation',
    descKey: 'workflowDesignerPolish.templateFailureCompensationDesc',
    definition: failureCompensation,
  },
  {
    key: 'nOfJoin',
    labelKey: 'workflowDesignerPolish.templateNOfJoin',
    descKey: 'workflowDesignerPolish.templateNOfJoinDesc',
    definition: nOfJoin,
  },
]

export function findTemplate(key: string): DesignerTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.key === key)
}
