/** 高频站内路径的唯一事实源，避免页面与组合逻辑重复硬编码。 */
export const ROUTE_PATHS = {
  opsSummary: '/ops/summary',
  jobInstances: '/monitor/job-instances',
  schedulerSnapshot: '/scheduler/snapshot',
} as const
