# Body 当前接续卡

## 当前接续卡

工程总览｜启动 ux4 全面体验改造（Gemini 全程设计实施：视觉降噪、Reanimated 动效与返回栈、7步微建档与快改、设计令牌组件库、三合一拍照扫码记餐）｜开发｜在 feature/body-v04-ux 推进 Wave 1–4 实现与全量回归｜PLAN.md#当前接续卡

2026-12-25 · **用户确认 ux4 六大改造方案并指定全程由 Gemini 实施，已从 `main`（`c538c6f`）切出集成开发分支 `feature/body-v04-ux` 并固化 [交接单](changes/ux4-gemini-20261225/HANDOFF.md)。**

- **当前主控与实施**：Antigravity / Gemini「[实施] 界面动效组件与拍照改造」（Orca 会话 `7f05751c-3a1d-4fe3-9fb9-f47c873944db`）。最初基线 `c538c6f`（`v0.3.0-preview.7`）。已接入飞书自动同步（Procyon → 飞书 Body状态管理，不入个人 Notion 总控台）。
- **本轮已定规格（ux4）**：
  - **视觉与一致性**：建立 `src/theme/` 6 级字阶与 5 级同心圆角令牌库 + `src/components/ui/` 标准组件 + `check-design-tokens.cjs` 自动化门禁；精简收纳 60%+ 常驻 `<Hint>` 小字，合并「今日」重复营养卡，保留危险信号/过敏/未保存高对比提示。
  - **动效与导航修复**：引入 Expo SDK 51 兼容版 `react-native-reanimated`、`react-native-gesture-handler` 与 `expo-haptics`（开启轻量触觉震动，静音与减动自动降级）；消除 `TabHost` 因 `revision` 重挂载导致的掉帧与跳回顶部，补齐跨 Tab `returnTo` 来源返回栈。
  - **填表体验**：首次建档拆为 7 步「一屏一焦点」滑入动效向导（兼容旧 5 步草稿）；日常改档案改为「分组概览清单」单抽屉快改；记体重与记份量升级手势下滑步进抽屉。
  - **三合一拍照记餐**：落地「拍饭菜 AI 识菜 + 扫超市包装条形码 + 拍背面营养成分表自动读数」，含首次授权告知、端侧去 EXIF 压缩、多菜核对与忌口标红、离线测试桩。
- **保留历史待验**：`v0.3.0-preview.7` 真机覆盖升级与动作/营养规则专业审核另记；开发初期分级验收有效。
