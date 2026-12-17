# batch-console

**English** | [中文](README.md)

Self-hosted operations console for [File Batch System](https://github.com/pinpols/file-batch-system). It unifies configuration, orchestration, operational handling, real-time observability, and fault diagnosis across desktop and mobile interfaces for a multi-tenant batch platform.

[![PR Gate](https://github.com/pinpols/batch-console/actions/workflows/pr-gate.yml/badge.svg?branch=main)](https://github.com/pinpols/batch-console/actions/workflows/pr-gate.yml?query=branch%3Amain)
[![Full CI](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml/badge.svg?branch=main)](https://github.com/pinpols/batch-console/actions/workflows/full-ci-gate.yml?query=branch%3Amain)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-24-339933.svg)](https://nodejs.org/)

[Quick start](#quick-start) · [Capabilities](#capabilities) · [User guide](docs/user-guide/README.md) · [Documentation](docs/README.md) · [Backend](https://github.com/pinpols/file-batch-system)

---

## Overview

Batch Console is the control-plane frontend of File Batch System, built with Vue 3, TypeScript, Element Plus, Pinia, and TanStack Query.

It focuses strictly on configuration, run operations, and troubleshooting without owning scheduling or execution. API contracts are generated directly from the paired backend OpenAPI specification to keep multi-tenant boundaries and client types in sync.

## Capabilities

- **Configuration & orchestration**: manage jobs, DAG workflows, file pipelines, resource queues, and the tenant configuration package wizard.
- **Operations & recovery**: trigger, retry, cancel, replay batch days, review approvals, and handle dead letters and compensation.
- **Observability & diagnosis**: operations overview, live SSE progress, alerts, Trace ID troubleshooting, deterministic diagnosis panels, and an AI ops assistant.
- **Multi-tenancy & governance**: tenant and role isolation, audit trails, zh/en localization, theming, and a lightweight `/m/*` mobile interface.

## Quick start

Requires **Node.js 24** (see `.node-version`) and a running `batch-console-api` backend (default `http://localhost:18080`).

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

| Document | Description |
| --- | --- |
| [Role-based user guide](docs/user-guide/README.md) | Product manual tailored to platform roles |
| [Engineering docs](docs/README.md) | Architecture, design tokens, testing, deployment, and runbooks |
| [Testing guide](docs/testing/README.md) | Unit, mocked E2E, and real-backend acceptance strategy |
| [CI & release runbook](docs/runbook/ci.md) | Pipeline gates and release process |
| [AGENTS.md](AGENTS.md) | Coding conventions, architectural boundaries, and automated gates |

## Contributing & license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before opening a pull request. Report security issues privately via [SECURITY.md](SECURITY.md).

Licensed under [Apache-2.0](LICENSE).
