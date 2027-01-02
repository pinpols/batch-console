import { get } from '@/api/client'

/**
 * Pipeline 元信息 API:后端维护的 stages 字典。
 * 为Job配置与Pipeline运行展示提供系统固定阶段目录。
 *
 * BE 路径:`/api/console/meta/pipeline-stages`。
 */

export type PipelineType = 'IMPORT' | 'EXPORT' | 'PROCESS' | 'DISPATCH'

/** key 是 pipelineType,value 是该类型允许的 stage code 数组 */
export type PipelineStagesMap = Record<string, string[]>

export async function fetchPipelineStages(): Promise<PipelineStagesMap> {
  return get<PipelineStagesMap>('/api/console/meta/pipeline-stages')
}
