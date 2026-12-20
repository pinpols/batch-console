export default {
  operationalStatus: {
    normal: '服务正常',
    scheduled: '计划维护',
    readOnly: '只读维护中',
    maintenance: '系统维护中',
    adminBypass: '维护中（管理员诊断）',
    outage: '服务中断',
    degraded: '服务降级',
    unknown: '状态未知',
  },
  operationalStatusDescription: {
    normal: '所有核心服务运行正常，无维护或降级。',
    scheduled: '已发布维护公告，计划时间尚未生效。',
    readOnly: '当前处于只读维护，写操作受限。',
    maintenance: '当前处于全冻结维护，业务请求已受限。',
    adminBypass: '维护期间允许管理员诊断读取，业务写操作仍受保护。',
    outage: '检测到核心组件不可用或熔断打开，部分功能已中断。',
    degraded: '检测到组件性能降级或后端降级信号，部分功能可能受限。',
    unknown: '服务状态尚未同步、已过期或同步失败。',
  },
}
