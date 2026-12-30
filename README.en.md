# <img src="public/icons/brand-otter.png" alt="OtterFlow Console" width="32" height="32" align="absmiddle" /> OtterFlow Console (`batch-console`)

**English** | [中文](README.md)

**OtterFlow Console** (repository `batch-console`) is a self-hosted web operations console for batch job scheduling and file orchestration. As the control-plane frontend for **OtterFlow Platform** ([`batch-platform`](https://github.com/pinpols/batch-platform)), it unifies batch configuration, DAG orchestration, run operations, real-time observability, and fault diagnosis across desktop and mobile interfaces.

[![Full CI Gate](https://img.shields.io/github/actions/workflow/status/pinpols/batch-console/full-ci-gate.yml?branch=main&style=flat-square&logo=githubactions&logoColor=white&label=Full%20CI%20Gate)](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/pinpols/batch-console/codeql.yml?branch=main&style=flat-square&logo=github&logoColor=white&label=CodeQL)](https://github.com/pinpols/batch-console/actions/workflows/codeql.yml)
[![Container Image](https://img.shields.io/github/actions/workflow/status/pinpols/batch-console/build-image.yml?branch=main&style=flat-square&logo=docker&logoColor=white&label=Container%20Image)](https://github.com/pinpols/batch-console/actions/workflows/build-image.yml)
<br />
[![License](https://img.shields.io/badge/license-Apache--2.0-3b82f6?style=flat-square)](LICENSE)
![Node 26](https://img.shields.io/badge/Node-26-2ea44f?style=flat-square&logo=nodedotjs&logoColor=white)
![Stack](https://img.shields.io/badge/Vue%203-TypeScript-42b883?style=flat-square&logo=vuedotjs&logoColor=white)
![Deploy](https://img.shields.io/badge/deploy-Nginx%20%C2%B7%20PWA-555?style=flat-square)

[Quick start](#quick-start) · [Capabilities](#capabilities) · [User guide](docs/user-guide/README.md) · [Documentation](docs/README.md) · [Paired backend](https://github.com/pinpols/batch-platform) · [Offline toolkit OttoK](https://github.com/pinpols/batch-toolkit)

---

## Overview

Built with Vue 3, TypeScript, Element Plus, Pinia, and TanStack Query, `batch-console` serves as the interactive control plane for multi-tenant batch operations—covering job and workflow authoring, batch-day and run controls, alert and trace troubleshooting, and tenant governance.

Scheduling and execution remain in the paired [batch-platform](https://github.com/pinpols/batch-platform) backend (`batch-console-api`). API types are generated directly from the backend OpenAPI specification to keep multi-tenant boundaries and client contracts in sync, with static containerized delivery (Nginx + PWA).

## Capabilities

- **Configuration & orchestration**: manage jobs, DAG workflows, file pipelines, resource queues, and the tenant configuration package wizard.
- **Operations & recovery**: trigger, retry, cancel, replay batch days, review approvals, and handle dead letters and compensation.
- **Observability & diagnosis**: operations overview, live SSE progress, alerts, Trace ID troubleshooting, deterministic diagnosis panels, and an AI ops assistant.
- **Multi-tenancy & governance**: tenant and role isolation, audit trails, zh/en localization, theming, and a lightweight `/m/*` mobile interface.

## Quick start

Requires **Node.js 26** (see `.node-version`) and a running `batch-console-api` backend (default `http://localhost:18080`).

```bash
npm ci
npm run dev
```

Open `http://localhost:5173` (override the backend proxy target via `VITE_DEV_PROXY_TARGET` in `.env.development`). To serve the unified frontend/backend documentation site at `http://localhost:5173/docs/`, run `npm run dev:all`.

### Common commands

```bash
npm run gen:api        # Regenerate TypeScript types from backend OpenAPI
npm run build          # Type check and production build
npm run test:unit      # Unit tests (Vitest)
npm run test:e2e       # End-to-end tests (Playwright)
npm run verify:local   # Full local quality gate without a backend
npm run check:health   # Integration health check (backend probes + OpenAPI drift)
```

## Project layout

```text
src/
├── api/            # Shared API client, SSE, and query adapters
├── components/     # Shared UI components, tables, and diagnosis panels
├── composables/    # Tenant reload, session handoff, and reusable logic
├── locales/        # zh-CN / en-US message catalogs
├── router/         # Desktop and mobile routes
├── stores/         # Pinia state stores
├── styles/         # Design tokens and theme styles
├── types/          # Generated OpenAPI types and domain exports
├── views/          # Desktop views
└── views-mobile/   # Mobile views (/m/*)
```

## Documentation

| Document                                           | Description                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| [Role-based user guide](docs/user-guide/README.md) | Product manual tailored to platform roles                         |
| [Engineering docs](docs/README.md)                 | Architecture, design tokens, testing, deployment, and runbooks    |
| [Testing guide](docs/testing/README.md)            | Unit, mocked E2E, and real-backend acceptance strategy            |
| [CI & release runbook](docs/runbook/ci.md)         | Pipeline gates and release process                                |
| [AGENTS.md](AGENTS.md)                             | Coding conventions, architectural boundaries, and automated gates |

## Contributing & license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before opening a pull request. Report security issues privately via [SECURITY.md](SECURITY.md).

Licensed under [Apache-2.0](LICENSE). See [NOTICE](NOTICE) for third-party attributions.
