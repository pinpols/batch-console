# <img src="public/icons/brand-otter.png" alt="OtterFlow Console" width="32" height="32" align="absmiddle" /> OtterFlow Console (`batch-console`)

[English](README.en.md) | **中文**

**OtterFlow Console**（仓库 `batch-console`）是面向批量作业调度与文件编排场景的自托管 Web 控制台，作为 **OtterFlow Platform**（[`batch-platform`](https://github.com/pinpols/batch-platform)）的控制面前端，为多租户批处理平台提供桌面端与移动端一体化的配置编排、运行处置、实时观测与故障诊断体验。吉祥物为手持控制台平板的水獭 **Otto**。

[![PR Gate](https://github.com/pinpols/batch-console/actions/workflows/pr-gate.yml/badge.svg?event=pull_request)](https://github.com/pinpols/batch-console/actions/workflows/pr-gate.yml?query=event%3Apull_request)
[![Full CI](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml/badge.svg?branch=main)](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml?query=branch%3Amain)

[快速开始](#快速开始) · [产品能力](#产品能力) · [用户指南](docs/user-guide/README.md) · [文档索引](docs/README.md) · [配对后端](https://github.com/pinpols/file-batch-system)

---

## 概览

`batch-console` 基于 Vue 3、TypeScript、Element Plus、Pinia 与 TanStack Query 构建，聚焦批处理平台的**控制台交互层**——涵盖作业与工作流编排、批次日与运行态操作、告警与链路排障，以及多租户权限治理。

调度计算与任务执行由配对后端 [file-batch-system](https://github.com/pinpols/file-batch-system)（`batch-console-api`）承担；本仓通过后端 OpenAPI 规范自动生成强类型客户端契约，保持多租户隔离边界与前后端行为严格一致，并支持静态容器化部署（Nginx + PWA）。

## 产品能力

- **配置与编排**：管理作业、DAG 工作流、文件流水线、资源队列与租户配置包导入向导。
- **运行与处置**：支持实例触发、重试、取消、批次日重放、补跑审批与死信补偿。
- **可观测与诊断**：提供运行总览、SSE 实时进度、告警、Trace ID 排障、确定性诊断面板与 AI 运维助手。
- **多租户与治理**：按租户与角色隔离数据与操作权限，内置审计日志、中英文切换、主题切换与 `/m/*` 移动端轻量处置界面。

## 快速开始

环境要求：**Node.js 24**（见 `.node-version`），以及运行中的配对后端 `batch-console-api`（默认 `http://localhost:18080`）。

```bash
npm ci
npm run dev
```

启动后访问 `http://localhost:5173`（开发代理目标可在 `.env.development` 中通过 `VITE_DEV_PROXY_TARGET` 覆盖）。如需同时浏览前后端统一文档站，运行 `npm run dev:all` 后访问 `http://localhost:5173/docs/`。

### 常用命令

```bash
npm run gen:api        # 从配对后端 OpenAPI 同步生成 TypeScript 类型
npm run build          # 类型检查与生产构建
npm run test:unit      # 单元测试（Vitest）
npm run test:e2e       # 端到端测试（Playwright）
npm run verify:local   # 无后端本地质量门禁
npm run check:health   # 联调健康检查（后端服务探测 + OpenAPI 漂移）
```

## 目录概览

```text
src/
├── api/            # 统一 API 客户端、SSE 与查询适配
├── components/     # 通用组件、表格与诊断面板
├── composables/    # 租户重载、会话交接与复用逻辑
├── locales/        # 中英文语言包
├── router/         # 桌面端与移动端路由
├── stores/         # Pinia 状态管理
├── styles/         # Design Tokens 与主题样式
├── types/          # OpenAPI 生成类型与业务类型
├── views/          # 桌面端页面
└── views-mobile/   # 移动端页面（/m/*）
```

## 文档

| 文档                                        | 说明                                   |
| ------------------------------------------- | -------------------------------------- |
| [角色化使用指南](docs/user-guide/README.md) | 面向不同角色的产品操作手册             |
| [工程文档索引](docs/README.md)              | 架构、设计规范、测试、部署与运维总入口 |
| [测试指南](docs/testing/README.md)          | 单元测试、模拟 E2E 与真实后端验收说明  |
| [CI 与发布手册](docs/runbook/ci.md)         | 流水线门禁与发布流程                   |
| [AGENTS.md](AGENTS.md)                      | 编码约定、架构边界与自动化门禁说明     |

## 参与贡献与许可

提交变更前请参阅 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。安全漏洞请通过 [SECURITY.md](SECURITY.md) 私下报告。

本项目基于 [Apache-2.0](LICENSE) 协议开源，第三方声明见 [NOTICE](NOTICE)。
