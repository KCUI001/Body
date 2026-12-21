# Wave 2 与整批 R1 离线集成验证记录（D1–D5 + Wave 1 P2 修复 + 全量回归）

2026-12-21 · 集成区 `body-daily-ux3-2`（`feature/body-daily-2`）· 本地离线验证 · 待第二批独立总审

## 版本与合并来源

- **最初基线**：`09081dc7771c54a3de67088a247fdfa69a5c97df`（`main` / `v0.3.0-preview.6`）
- **共同交接基线**：`5a11eee6d3c4b984bb92f3c53f805b487607ad18`（受保护交接单 [HANDOFF.md](HANDOFF.md) Git 对象 `f5b338810184675827bd8e35ca5aee9ec7ab66d4`，未改）
- **Wave 1 已过审基线**：`1b7316531dd8891dd6fafbaa1dc1f8c1b91a8106`（`PASS_WITH_DEBT`，详见 [WAVE1_ACCEPTANCE.md](WAVE1_ACCEPTANCE.md)，已覆盖 B1/B2/C2/B4/C3，本轮不重复审 Wave 1 范围，仅核对完整集成防回退）
- **Wave 2 合入候选**：
  - Wave 2A（`feature/body-ux3-family-today`，`ctx_8714ee3fd946`，`gpt-6.2-sol · medium`）：`4d0e10b7b4c70363295f514545fb38bf85cb26b7`（11 文件 +285/-128：D1 首页头像与「我的 → 家人管理」共用同一家人列表、当前人管理/他人切换禁止直删非当前人；D3 今日首屏在 320×568 与 390×844 下同步露出「记这一餐」与「开始/继续训练」且两次点击内进入）
  - Wave 2B（`feature/body-ux3-onboarding`，`ctx_e89636da678e`，`gpt-6.2-sol · medium`）：`772ab0a499f5afb899a7c8f87a2c231efaa7077a`（8 文件 +264/-47：D2 训练场地收入「更多设置」折叠区，390×844 第 3 步「下一步」上移至 y=619–667px 首屏可见，回执精简且不矛盾；并修复 Wave 1 登记的续填丢失步骤编辑标记 P2）
  - Wave 2C（`feature/body-ux3-a11y-motion`，`ctx_0e4db16fc00b`，`gpt-6.2-sol · medium`）：`4e6d7dcb7d194bbba8aa0757e4c3fda3b5c594b7`（12 文件 +384/-71：D4 补足「使用本机健康档案」开关纵向触控热区 ≥44px、修复 `Dialog`/`FirstSetup`/`PreviewHost` 分层 `Escape` 与关闭返焦、200% 大字/320 窄屏不遮挡与数值单位不拆行；D5 底栏已选标签去多余缩放，统一常规与减动反馈）
  - 集成回归文案对齐：`b375eb020bd12449b48737323814d4baca321c5a`（1 文件 +1/-1：同步 `tests/training-resume.spec.cjs` 的今日卡片进度文案为 D3 的 `已完成 1 / 12 组`）
- **合并后代码提交**：`b375eb020bd12449b48737323814d4baca321c5a`。受保护文件核对零改动（`HANDOFF.md`、`AGENTS.md`、`package.json`、`package-lock.json`、`app.json`、`eas.json`、`src/utils/safety.ts`、`src/utils/calculations.ts` 及历史 `changes/` 均零差异）。全部子工作区已按 A 类安全清理。

## R1 离线全量集成实测

在 `C:/Users/hjbqin2/orca/workspaces/Body/body-daily-ux3-2` 执行离线全量复验（`CI=1`、`EXPO_OFFLINE=1`、`EXPO_NO_TELEMETRY=1`、`npm_config_offline=true`、`BODY_WEB_PORT=18257`）：

| 检查项 | 命令与结果 |
| --- | --- |
| 空白与格式 | `git diff --check 09081dc..HEAD` 退出 0 |
| 版本、类型与单测 | `npm.cmd run check` 通过：`Body v0.3.0-preview.6`，`tsc --noEmit` 通过，单测 **164/164** 全过（零跳过） |
| Web 构建 | `npm.cmd run build:web` 通过，入口 `_expo/static/js/web/AppEntry-80497583673075dc5a35c70d11fcae07.js`（1.02 MB） |
| 全量 Web 回归 | `BODY_WEB_PORT=18257 npm.cmd run test:web -- --workers=4 --output="D:/Project/scratch/Body-ux3-20261221/w2-integration/web-suite-final"` **278/278** 全过（3.9 分钟） |
| 关键性能观测 | 全量回归内建测量：C2 五步 21 ms / 快捷 13 ms（`mounts: 0`、`long: 0`）；C3 35 行 0 次长任务、155 行稳定且完整导出 365 条 |
| 原生资源导出 | `npx.cmd --no-install expo export -p android -p ios --output-dir "D:/Project/scratch/Body-ux3-20261221/w2-integration/native" --max-workers 2` 通过（Android 2.46 MB HBC、iOS 2.45 MB HBC、13 项资源） |

## 未验项与授权边界

- 尚未验证真机环境（Android/iOS 原生软键盘、系统返回手势、安全区、系统 200% 大字号、TalkBack/VoiceOver 读屏、前后台切屏倒计时与强杀恢复、原生分享导出、真机帧率及 Mate 80 / 卓易通覆盖安装）。
- 遵循 `AGENTS.md` 开发初期分级验收，未做 Web 端合成故障注入或极端多标签竞态压测；未合入 `main`、未递增构建号打包 APK、未推送远端或发布。
- 本工作区现已固定 Wave 2 交审版并交出写入权，等待第二批独立总审复核与登记。
