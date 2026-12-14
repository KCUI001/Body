# Body 当前接续卡

2026-12-14 · v0.3 第一包体验止血与视觉焕新 · **A2 与 C2 高风险独审 `NEEDS_FIX` 待用户拍板（严禁重复送审、禁止自动返修）** · [正式交接单](changes/ux-v03-20261214/HANDOFF.md)

- **当前方案主控**：Antigravity（Gemini 4 Neon，`[方案] 全面体检与体验优化规划`，会话 `7964da48-decd-4c6c-ac08-7818ebf90ba3`）。
- **最初基线**：`903a16f05f382606b08393aeabf72df6d40406bf`（`main` 已发布 `v0.2.1-preview.4`，规范 APK `release/Body-0.2.1-preview.4-b449f09c1255.apk`）。
- **已完成并集成**：`feature/body-daily`（集成区 `body-daily-v03`）已合入波次 1（A0 `db4a0b4` + A1 `3ad3164`）、波次 2（C1 `8837e86` + B1 `8fd0eed` + A2 `d42fdac` + `6fd0300`）与波次 3（B2 `40c8b11` / `9c3d668` + C2 `a0e3109` / `a6cf16c`）。集成回归 118/118 单测、135/135 Chrome 用例与 Android/iOS 双端资源导出全绿，热切页 P95 从 `101.9 ms` 降至 `30.5 ms`。
- **已通过阶段冷审**：
  - **B1+B2 独立冷审 `PASS_WITH_DEBT`**（`ctx_8fb40772132b`，`774f29a..9c3d668`，只读，零新增 P0；P2 记隐私详情 Esc 退出整层、同人恢复清表单保留历史日期、真机待验）。
- **待裁决阻断项 1 — A2 独立冷审（`NEEDS_FIX` · 严禁重复送审）**：
  - **已审版本**：A2 业务提交 `d42fdacf2d88924b6eef46e7270caefa2a4b43a2`（集成节点 `6fd03008f4c4ed1486c94cfd7a694483b95cb3c2`，基线 `774f29a57f7f0d505e562623e613e6311ee37f19`）。
  - **原审核窗**：Codex `GPT-6.3 Astra · high`（`dispatch: ctx_0351f9c2af70`，只读）。
  - **唯一 P0**：`src/store/body.ts:361–366, 537–545, 322–330` — 草稿写入失败后立即关闭档案（暂停），若暂停写入也因存储满而连续失败，随后点「重试保存」时因 `baseline.paused` 仍为 `false`、`inFlight` 为空，`retry()` 清空 `halted` 后执行全量 `persist()`，导致暂停期间将未授权的失败草稿一并落盘并清除 `unsaved` 提示（Chrome 与原生内存存储均已实证复现）。
- **待裁决阻断项 2 — C2 独立冷审（`NEEDS_FIX` · 严禁重复送审）**：
  - **已审版本**：C2 业务提交 `a0e31097fff706076e082d050815ce99bcccf2c8`（集成节点 `a6cf16c1636341f8d4ed430b833c5c514f1064e3`，基线 `9c3d668aa3b8008482a5e997cbd1caf4ede59ca7`）。
  - **原审核窗**：Codex `GPT-6.3 Astra · high`（`dispatch: ctx_99df929c28f7`，只读）。
  - **唯一 P0**：`src/navigation/MemberPicker.tsx:400–401` — Chrome 320×568 放大至 200% 字号时，长英文/无空格同名系家人（如 `FamilyMember01` / `FamilyMember02`）在 `288px` 宽深色锚定浮层中未约束换行宽度（`scrollWidth/clientWidth=319/288` 且 `overflow-x: hidden`），尾部区分数字被裁出右边界，导致两个可切换项视觉上完全无法区分，可能误入他人档案；另有 P2（示例菜单进建档返回焦点落 BODY、`local.ts:260` 写前仅调 `validate`）。
- **在途并行线**：波次 4 `D (feature/body-page-polish)`（`ctx_20453984fd51`）在独立子区运行中；原 A2 子区 `body-draft-queue`（`ctx_fec36d638d42`）与原 C2 子区 `body-member-menu`（`ctx_d9706c69669a`）均保持原状待命，严禁自动返修。
- **下一步**：等用户在本窗口分别或统一拍板回复「修复」或「豁免放行」（获批修复则回原实施窗局部修补并回原审核窗各复核一次）。Body 未列入工程总览。
