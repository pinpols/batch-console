# API Documentation

API 文档的唯一源在后端仓库：

- 协议文档：`file-batch-system/docs/api/console-api-protocol.md`
- OpenAPI 规范：`file-batch-system/docs/api/console-api.openapi.yaml`

请勿在此目录维护副本，以避免前后端文档不一致。

## 联调检查顺序

1. 后端新增或修改 Console Controller 后，先在后端仓库运行：

   ```bash
   python3 scripts/ci/check-console-openapi-paths.py
   ```

2. 后端 OpenAPI 通过后，前端再运行：

   ```bash
   npm run gen:api
   npm run gen:api:check
   ```

3. `npm run gen:api:check` 只检查 `src/types/api.generated.ts` 是否与当前 YAML 同步；它不能发现“Controller 已新增但 YAML 漏写”的问题。

## 当前重点

- 当前契约事实以配对后端的 Controller、Protocol 和 OpenAPI 为准；前端只保留生成类型、客户端适配和本地校验，不维护接口副本。
- 接口变更完成后，按上面的顺序运行后端路径检查、`npm run gen:api` 和 `npm run gen:api:check`；未完成这条链路前，不把前端类型或 mock 当作契约已同步。
- [2026-05-19 前后端文档整理与深扫报告](https://github.com/pinpols/batch-console/blob/main/docs/archive/reports/frontend-backend-document-review-2026-05-19.md)是历史扫描证据，不代表当前接口状态。
