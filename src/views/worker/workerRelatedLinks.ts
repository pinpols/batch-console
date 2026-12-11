import { ROUTE_PATHS } from '@/constants/routes'
/** Worker 管理页跳转到相邻监控/容量页面的固定入口，由页面按权限过滤。 */
export const WORKER_RELATED_LINKS = [
  {
    path: ROUTE_PATHS.jobInstances,
    labelKey: 'workerManagement.goJobInstances',
    query: { fromPath: '/workers/management' },
  },
  {
    path: '/observability/usage',
    labelKey: 'workerManagement.goCapacityProfile',
    query: { tab: 'capacity', fromPath: '/workers/management' },
  },
] as const

/** 仅 Worker 主 Tab 展示相邻入口，并按当前用户可访问性过滤。 */
export function visibleWorkerLinks(activeTab: string, canOpen: (path: string) => boolean) {
  return activeTab === 'workers' ? WORKER_RELATED_LINKS.filter((link) => canOpen(link.path)) : []
}
