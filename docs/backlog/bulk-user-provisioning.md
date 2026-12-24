# 批量账号开户环境验收

> **全局待办唯一入口**：前后端全部未闭环事项已统一收口至配对后端 [`file-batch-system/docs/plans/todo-master.md`](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md)；本页仅保留批量开户专题的验收细则与证据原文，不再作为独立排期表。
> 状态：功能实现、前端自动化及 **2026-12-20 本机真实 PG+Redis 并发（1×200+1×409）、过期预览（404）、一次性初始密码（`argon2id`）与审计检索验收均已通过**（`ConsoleUserBatchProvisioningIntegrationTest` 3/3 + `e2e/user-batch-provisioning.spec.ts`）；仅剩余目标环境（Staging）复核。
> 后端契约：配对仓库 `file-batch-system/docs/api/console-api.openapi.yaml` 的 `/api/console/users/batch/**`。

当前账号管理同时支持单账号维护与批量开户。批量流程使用预览、行修正和原子应用，详情见下方交付记录；本文件继续跟踪真实后端、并发和审计环境验收。

## 已交付能力与剩余验收

前端和后端业务实现、契约同步、API 单测及隔离 API 桩 Playwright 已完成。下表中的已完成项是交付记录，不应被当作正在排期的代码待办。

- [x] 账号管理页增加“批量开户”入口。页面沿用已有管理员路由，后端再次授权。
- [x] 提供 XLSX 模板下载；字段覆盖 username、displayName、role、tenantId。CSV 不在第一版范围。
- [x] 平台角色 ADMIN / AUDITOR 的租户语义由后端校验为 system。
- [x] TENANT_ADMIN / TENANT_USER 绑定 ACTIVE 业务租户；TENANT_ADMIN 编辑租户字段禁用，后端固定为当前 principal tenant。
- [x] 上传后先 Preview，不直接 Apply；展示格式错误、无效租户、角色越权、username 存量冲突、批次内重复等逐行问题。
- [x] 支持行修正后重新预检。
- [x] Apply 前展示创建数量、涉及租户数和高权限账号数；详细分布暂未做。
- [x] 展示成功行一次性凭据与 operationId。Apply 全批原子，不存在部分成功；失败须修正后重新预览。
- [x] 初始密码仅在 Apply 回包展示，弹窗关闭清除内存状态；不写浏览器存储或下载文件。
- [x] 明确 mustChangePassword 目前只是提示，不是强制改密。
- [x] 重新生成 OpenAPI TypeScript 类型，API 客户端使用生成的批量 DTO。
- [x] API 单测与隔离 API 桩的 Playwright 页面 E2E 覆盖预览、行修正、Apply、一次性凭据清除及桌面/手机布局。
- [ ] 真实后端的 PG/Redis 端到端、并发和审计检索仍待验收；模拟响应的页面 E2E 不代表生产链路通过。

## 权限与租户模型

    system
    ├── ROLE_ADMIN
    └── ROLE_AUDITOR

    tenant-a
    ├── ROLE_TENANT_ADMIN
    └── ROLE_TENANT_USER

前端只负责表达和预览，最终 tenant scope、角色授予和账号创建规则以后端为权威，不能仅依赖 UI 禁用实现安全边界。
