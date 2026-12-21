# Body 当前接续卡

2026-12-21 · **第二轮余项（ux3）正式交接并启动 Wave 1（1A B1/B2/C2、1B B4/C3）并行实施。**

- **当前主控与集成**：Antigravity「[梳理] 盘点待完成任务清单」（Orca 会话 `add8be04-3768-4048-bde7-ff4033935b6d`）接管方案与集成主控；唯一集成区 `body-daily-ux3-2`（`C:/Users/hjbqin2/orca/workspaces/Body/body-daily-ux3-2`），单写分支 `feature/body-daily-2`。未登记 Notion 工程总览。
- **已收口基线**：`main` 已合入并通过 A1、B3、C1 独立验收，并于 `09081dc7771c54a3de67088a247fdfa69a5c97df` 发布预览版 `v0.3.0-preview.6`（构建号 6，GitHub Prerelease 已上传，真机实测与专业审核待办）。
- **本轮计划与交接单**：按受保护[正式交接单](changes/ux3-20261221/HANDOFF.md)推进余下 10 项开发任务 + R1 离线全量复核（候选试验 `X1` 不纳入），严守 `AGENTS.md` 的 **`开发初期 / 迭代期`** 分级验收与省流降档策略（标准速度、关闭 Fast、禁用 `xhigh`）：
  - **Wave 1（进行中）**：1A `fix/body-ux3-member`（`B1+B2+C2`，`gpt-6.3-astra · high`，端口 18251）与 1B `fix/body-ux3-coach-metrics`（`B4+C3`，`gpt-6.3-astra · medium`，端口 18252）并行开发；集成复验后发起第一批独立首审。
  - **Wave 2（待 Wave 1 过审后启动）**：2A（`D1+D3`，`gpt-6.2-sol · medium`）与 2B（`D2`，`gpt-6.2-sol · medium`）并行，集成后收尾 2C（`D4+D5`）并做第二批独立总审与 `R1` 离线全量回归。
- **授权边界**：未经另行授权，不合入 `main`、不推送、不打新包或发布、不装机、不云测。
