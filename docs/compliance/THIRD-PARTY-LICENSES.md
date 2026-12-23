# 前端第三方软件使用声明

**Product**: `batch-console`
**Version**: `1.0.0`
**License**: `Apache-2.0`
**Source**: `package.json` + `package-lock.json`

本文档是前端仓库第三方 npm 组件的人工可读快照。机器可读 SBOM 见 [sbom.json](./sbom.json)。

## 摘要

| Item | Count |
|---|---:|
| Runtime direct dependencies | 37 |
| Development direct dependencies | 38 |
| Resolved lockfile components | 937 |

## 许可证分布

| License | Component count |
|---|---:|
| (MIT OR CC0-1.0) | 1 |
| (MPL-2.0 OR Apache-2.0) | 1 |
| 0BSD | 1 |
| Apache-2.0 | 28 |
| BlueOak-1.0.0 | 6 |
| BSD-2-Clause | 13 |
| BSD-3-Clause | 12 |
| CC-BY-4.0 | 1 |
| CC0-1.0 | 2 |
| FSL-1.1-MIT | 9 |
| ISC | 58 |
| MIT | 785 |
| MIT-0 | 2 |
| MPL-2.0 | 14 |
| OFL-1.1 | 2 |
| Python-2.0 | 1 |
| Unlicense | 1 |

## 运行时直接依赖

| Package | Version range |
|---|---|
| `@codemirror/autocomplete` | `^6.20.3` |
| `@codemirror/commands` | `^6.11.1` |
| `@codemirror/lang-json` | `^6.0.2` |
| `@codemirror/language` | `^6.13.1` |
| `@codemirror/lint` | `^6.9.7` |
| `@codemirror/search` | `^6.7.2` |
| `@codemirror/state` | `^6.7.6` |
| `@codemirror/view` | `^6.43.14` |
| `@fontsource/barlow` | `^5.3.0` |
| `@fontsource/jetbrains-mono` | `^5.3.1` |
| `@lucide/vue` | `^1.57.0` |
| `@sentry/vue` | `^11.7.0` |
| `@tanstack/vue-query` | `^5.104.2` |
| `@vue-flow/background` | `^1.3.2` |
| `@vue-flow/controls` | `^1.1.3` |
| `@vue-flow/core` | `^1.48.2` |
| `@vue-flow/minimap` | `^1.5.4` |
| `axios` | `^1.20.0` |
| `canvas-confetti` | `^1.9.4` |
| `codemirror` | `6.0.2` |
| `cronstrue` | `^3.32.0` |
| `dayjs` | `1.11.23` |
| `dompurify` | `^3.5.1` |
| `driver.js` | `^1.9.0` |
| `echarts` | `^6.1.0` |
| `element-plus` | `^2.14.7` |
| `eventsource-parser` | `4.1.2` |
| `json-bigint` | `^1.0.0` |
| `markdown-it` | `^15.0.3` |
| `pinia` | `^4.1.0` |
| `svg-pan-zoom` | `^3.6.2` |
| `tabbable` | `6.5.0` |
| `vue` | `^3.5.44` |
| `vue-echarts` | `^8.3.2` |
| `vue-i18n` | `^11.4.25` |
| `vue-router` | `^5.4.0` |
| `web-vitals` | `^6.2.3` |

## 开发期直接依赖

| Package | Version range |
|---|---|
| `@axe-core/playwright` | `^4.13.0` |
| `@element-plus/icons-vue` | `^2.3.2` |
| `@playwright/test` | `^1.64.1` |
| `@sentry/cli` | `^3.8.0` |
| `@types/canvas-confetti` | `^1.9.0` |
| `@types/dagre` | `^0.7.54` |
| `@types/json-bigint` | `^1.0.4` |
| `@types/markdown-it` | `^14.2.0` |
| `@types/node` | `^24.19.2` |
| `@typescript-eslint/eslint-plugin` | `^8.71.2` |
| `@typescript-eslint/parser` | `^8.71.2` |
| `@vitejs/plugin-vue` | `^6.0.10` |
| `@vitest/coverage-v8` | `^5.0.4` |
| `@vue/test-utils` | `^2.5.1` |
| `@vue/tsconfig` | `^0.9.1` |
| `concurrently` | `^10.0.6` |
| `dagre` | `^0.8.5` |
| `esbuild` | `^0.28.2` |
| `eslint` | `^10.12.0` |
| `eslint-config-prettier` | `^10.1.8` |
| `eslint-plugin-vue` | `^10.11.1` |
| `globals` | `^17.13.0` |
| `husky` | `^9.1.7` |
| `jsdom` | `^30.1.3` |
| `lint-staged` | `^17.6.0` |
| `mermaid` | `^11.17.2` |
| `openapi-typescript` | `^7.13.0` |
| `prettier` | `^3.9.10` |
| `typescript` | `^6.0.3` |
| `unplugin-auto-import` | `^21.1.0` |
| `unplugin-vue-components` | `^32.1.0` |
| `vite` | `^8.3.8` |
| `vite-plugin-pwa` | `^1.3.0` |
| `vitepress` | `^1.6.4` |
| `vitepress-plugin-mermaid` | `^2.0.17` |
| `vitest` | `^5.0.4` |
| `vue-eslint-parser` | `^10.4.1` |
| `vue-tsc` | `^3.3.13` |

## 许可证风险说明

- 当前清单未发现 AGPL / GPL / SSPL / BUSL / CPAL / EUPL / Commons Clause / Elastic / PolyForm 等强 copyleft、网络 copyleft 或商业限制类红线许可证。
- lockfile 未声明许可证时默认阻断；仅允许按精确包版本登记已核验证据，不接受包名级宽泛白名单。
- 字体、测试工具、构建工具和运行时库均纳入 lockfile 级 SBOM；是否进入生产镜像取决于构建产物和 Dockerfile。

## 许可证证据覆盖

| Package | License | Evidence |
|---|---|---|
| `khroma@2.1.0` | `MIT` | npm tarball package/license（包元数据未声明 license） |

## 重新生成

```bash
npm run compliance:sbom
```

生成的 SBOM 使用 CycloneDX 1.6 JSON 格式,用于仓库合规审查和发布制品留档。修改 `package.json` 或 `package-lock.json` 后必须重新生成。
