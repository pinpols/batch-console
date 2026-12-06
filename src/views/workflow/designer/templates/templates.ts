/**
 * Workflow 设计器内置模板(Polish 阶段)。
 *
 * 3 个内置模板,纯前端 hard-code definition_json,不接 BE 模板表(后续可扩):
 * - linear3:线性 START → JOB_A → JOB_B → JOB_C → END
 * - fanOut:扇出 START → GATEWAY → 3 branches → 3 END
 * - fanIn:扇出 + 合并 START → GATEWAY → 2 JOB → 共同 END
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
    { nodeCode: 'start', nodeName: 'START', nodeType: 'START', x: 80, y: 80 },
    { nodeCode: 'job_a', nodeName: 'JOB A', nodeType: 'JOB', x: 260, y: 80 },
    { nodeCode: 'job_b', nodeName: 'JOB B', nodeType: 'JOB', x: 440, y: 80 },
    { nodeCode: 'job_c', nodeName: 'JOB C', nodeType: 'JOB', x: 620, y: 80 },
    { nodeCode: 'end', nodeName: 'END', nodeType: 'END', x: 800, y: 80 },
  ],
  edges: [
    { sourceNodeCode: 'start', targetNodeCode: 'job_a' },
    { sourceNodeCode: 'job_a', targetNodeCode: 'job_b' },
    { sourceNodeCode: 'job_b', targetNodeCode: 'job_c' },
    { sourceNodeCode: 'job_c', targetNodeCode: 'end' },
  ],
}

const fanOut: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'start', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'gateway', nodeName: 'GATEWAY', nodeType: 'GATEWAY', x: 260, y: 200 },
    { nodeCode: 'job_a', nodeName: 'JOB A', nodeType: 'JOB', x: 440, y: 80 },
    { nodeCode: 'job_b', nodeName: 'JOB B', nodeType: 'JOB', x: 440, y: 200 },
    { nodeCode: 'job_c', nodeName: 'JOB C', nodeType: 'JOB', x: 440, y: 320 },
    { nodeCode: 'end_a', nodeName: 'END A', nodeType: 'END', x: 620, y: 80 },
    { nodeCode: 'end_b', nodeName: 'END B', nodeType: 'END', x: 620, y: 200 },
    { nodeCode: 'end_c', nodeName: 'END C', nodeType: 'END', x: 620, y: 320 },
  ],
  edges: [
    { sourceNodeCode: 'start', targetNodeCode: 'gateway' },
    { sourceNodeCode: 'gateway', targetNodeCode: 'job_a', label: 'branch_a' },
    { sourceNodeCode: 'gateway', targetNodeCode: 'job_b', label: 'branch_b' },
    { sourceNodeCode: 'gateway', targetNodeCode: 'job_c', label: 'branch_c' },
    { sourceNodeCode: 'job_a', targetNodeCode: 'end_a' },
    { sourceNodeCode: 'job_b', targetNodeCode: 'end_b' },
    { sourceNodeCode: 'job_c', targetNodeCode: 'end_c' },
  ],
}

const fanIn: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'start', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'gateway', nodeName: 'GATEWAY', nodeType: 'GATEWAY', x: 260, y: 200 },
    { nodeCode: 'job_a', nodeName: 'JOB A', nodeType: 'JOB', x: 440, y: 120 },
    { nodeCode: 'job_b', nodeName: 'JOB B', nodeType: 'JOB', x: 440, y: 280 },
    { nodeCode: 'end', nodeName: 'END', nodeType: 'END', x: 620, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'start', targetNodeCode: 'gateway' },
    { sourceNodeCode: 'gateway', targetNodeCode: 'job_a', label: 'branch_a' },
    { sourceNodeCode: 'gateway', targetNodeCode: 'job_b', label: 'branch_b' },
    { sourceNodeCode: 'job_a', targetNodeCode: 'end' },
    { sourceNodeCode: 'job_b', targetNodeCode: 'end' },
  ],
}

const conditionalBranch: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'start', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'router', nodeName: '条件路由', nodeType: 'GATEWAY', x: 260, y: 200 },
    { nodeCode: 'high_amount', nodeName: '大额处理', nodeType: 'JOB', x: 520, y: 110 },
    { nodeCode: 'normal_amount', nodeName: '常规处理', nodeType: 'JOB', x: 520, y: 290 },
    { nodeCode: 'end', nodeName: 'END', nodeType: 'END', x: 820, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'start', targetNodeCode: 'router', edgeType: 'SUCCESS' },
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
    { sourceNodeCode: 'high_amount', targetNodeCode: 'end', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'normal_amount', targetNodeCode: 'end', edgeType: 'SUCCESS' },
  ],
}

const failureCompensation: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'start', nodeName: 'START', nodeType: 'START', x: 80, y: 200 },
    { nodeCode: 'main_job', nodeName: '主处理作业', nodeType: 'JOB', x: 280, y: 200 },
    { nodeCode: 'fallback_job', nodeName: '失败补偿作业', nodeType: 'JOB', x: 580, y: 310 },
    { nodeCode: 'end', nodeName: 'END', nodeType: 'END', x: 860, y: 200 },
  ],
  edges: [
    { sourceNodeCode: 'start', targetNodeCode: 'main_job', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'main_job', targetNodeCode: 'end', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'main_job', targetNodeCode: 'fallback_job', edgeType: 'FAILURE' },
    { sourceNodeCode: 'fallback_job', targetNodeCode: 'end', edgeType: 'ALWAYS' },
  ],
}

const nOfJoin: WorkflowDefinitionJson = {
  nodes: [
    { nodeCode: 'start', nodeName: 'START', nodeType: 'START', x: 80, y: 220 },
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
    { nodeCode: 'end', nodeName: 'END', nodeType: 'END', x: 1360, y: 220 },
  ],
  edges: [
    { sourceNodeCode: 'start', targetNodeCode: 'fork', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'branch_1', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'branch_2', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'fork', targetNodeCode: 'branch_3', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'branch_1', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'branch_2', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'branch_3', targetNodeCode: 'join', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'join', targetNodeCode: 'summary', edgeType: 'SUCCESS' },
    { sourceNodeCode: 'summary', targetNodeCode: 'end', edgeType: 'SUCCESS' },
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
