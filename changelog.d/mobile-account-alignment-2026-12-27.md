## 2026-12-27

- **移动端账户页对齐精简与全站错误展示可读性优化**：
  - `MAccountSecurityCard.vue` 统一右侧安全操作列宽（`116px`），单按钮与双按钮组（`重命名`/`删除`）左右边缘齐平，保留 `40px` 触控高度并防窄屏溢出。
  - `MMyAccount.vue` 移除与右上角头像抽屉重复的「外观」「退出登录」以及手机端无实际场景的「恢复默认偏好」「清除已保存筛选」，仅保留简洁的「偏好设置 → 时区」并同步 `docs/engineering/personalization.md` 与 `e2e/personalization.spec.ts`。
  - 新增 `src/views-mobile/mobileErrorText.ts` 安全解码错误文本中的 HTML 实体（如 `&quot;`）并拆分为主体结论与技术详情；优化 `MJobInstances.vue`、`MJobInstanceDetail.vue`、`MFileList.vue`、`MWorkflowRunProgress.vue` 错误框主次分层与内层截断（消除第 3 行半截露字与 `word-break: break-all` 断词）；修正 `mobile-tokens.css` 暗色模式 `--ios-red` 对比度并将 `AiTroubleshootButton` 移动端按钮扩大至 `40px` 触控区。
