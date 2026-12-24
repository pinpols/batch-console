# Changelog 碎片目录（防并发 PR 冲突）

为避免多张业务 PR 同时修改根目录 `CHANGELOG.md` 头部导致无意义合并冲突，`FE_CHANGELOG`（`scripts/check-changelog-sync.mjs`）同时接受以下两种方式：

1. **推荐（日常业务 PR）**：在本目录新增一个独立碎片文件，例如 `changelog.d/559-export-tip.md`，写入 1–3 行面向用户的变更要点：
   ```markdown
   - 报表中心明细导出增加 500 条上限提示并修复日期区间控件换行。
   ```
2. **兼容（热修或发版 PR）**：直接更新根目录 `CHANGELOG.md`。

## 发版汇总

发版前执行以下命令将本目录碎片按日期汇总到 `CHANGELOG.md` 并清理已归档碎片：

```bash
# 预览汇总结果（不写文件）
node scripts/changelog-assemble.mjs --dry-run

# 写入 CHANGELOG.md 并删除已汇总碎片
node scripts/changelog-assemble.mjs --apply
```
