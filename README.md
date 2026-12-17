# batch-console

[English](README.en.md) | **中文**

[File Batch System](https://github.com/pinpols/file-batch-system) 的自托管运维控制台。面向多租户批处理平台，提供从配置编排、运行处置到实时观测与故障诊断的统一桌面端与移动端体验。

[![PR Gate](https://github.com/pinpols/batch-console/actions/workflows/pr-gate.yml/badge.svg?branch=main)](https://github.com/pinpols/batch-console/actions/workflows/pr-gate.yml?query=branch%3Amain)
[![Full CI](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml/badge.svg?branch=main)](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml?query=branch%3Amain)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-24-339933.svg)](https://nodejs.org/)

[快速开始](#快速开始) · [产品能力](#产品能力) · [用户指南](docs/user-guide/README.md) · [文档索引](docs/README.md) · [后端仓库](https://github.com/pinpols/file-batch-system)

---

## 概览

Batch Console 是 File Batch System 的控制面前端，基于 Vue 3、TypeScript、Element Plus、Pinia 与 TanStack Query 构建。

它专注于配置管理、运行操作与问题定位，不承担调度或执行职责；所有接口契约由配对后端的 OpenAPI 统一定义与同步，确保多租户权限边界与前后端行为一致。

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

| 文档 | 说明 |
| --- | --- |
| [角色化使用指南](docs/user-guide/README.md) | 面向不同角色的产品操作手册 |
| [工程文档索引](docs/README.md) | 架构、设计规范、测试、部署与运维总入口 |
| [测试指南](docs/testing/README.md) | 单元测试、模拟 E2E 与真实后端验收说明 |
| [CI 与发布手册](docs/runbook/ci.md) | 流水线门禁与发布流程 |
| [AGENTS.md](AGENTS.md) | 编码约定、架构边界与自动化门禁说明 |

## 参与贡献与许可

提交变更前请参阅 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [AGENTS.md](AGENTS.md)。安全漏洞请通过 [SECURITY.md](SECURITY.md) 私下报告。

本项目基于 [Apache-2.0](LICENSE) 协议开源。
