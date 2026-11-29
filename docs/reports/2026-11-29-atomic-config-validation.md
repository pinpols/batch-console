# 原子节点参数预设 G07 本地复验（2026-11-29）

前端基线为 `ae80f9df3` 加本轮验收改动。后端使用 `5278a8155` 离线构建的 Console JAR，连接隔离 PostgreSQL 17.11（全新库 V1–V392）和 Valkey。Console 关闭认证绕过，所有服务绑定本机回环端口。

- `E2E_SKIP_GLOBAL_SETUP=1 npm run test:e2e:atomic-config:real`，真实认证 Chromium 1/1 通过，0 重试。
- TENANT_ADMIN 在页面保存并应用 SQL 预设，再刷新核对仍可选。Shell 参数列表和 HTTP 请求头映射保存后均可重新应用。独立 PostgreSQL 查询确认 `args` 保持为数组，`headers` 保持为对象。
- 含数字元素的 Shell 列表及模拟内联凭据在界面被拒绝。绕过页面以真实认证直接请求时，两类参数均返回 HTTP 400。独立数据库回读确认未写入。
- ADMIN 和 TENANT_ADMIN 可读写预设，AUDITOR 和 TENANT_USER 读写均返回 HTTP 403。独立回读确认本例四条有效记录均属于本例租户。精确清理删除 4 条，配置、临时租户、账号及关联夹具残留均为 0。
- 维护冻结时保存按钮的组件反例先失败。接入统一写入守卫后，冻结时禁用且无 API 调用，恢复后可用原草稿保存。此回归属于组件证据。

[脱敏验收摘要](assets/atomic-config-2026-11-29/real-evidence.json) · [配置复用截图](assets/atomic-config-2026-11-29/saved-config-applied.png)

本轮完成 G07 的结构化参数与内联凭据本地验收，覆盖 Shell 列表、HTTP 映射和代表性拒绝用例。目标环境发布与外部执行器的业务结果按各自验收范围确认。
