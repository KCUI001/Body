# A1 旧档保护集成验证

2026-12-20 · 集成者的本地核验记录，独立审核另记。

## 核对范围

- 本轮起点 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`。正式交接与三线共同起点 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`。受保护的[原单](../HANDOFF.md)未改，Git 对象为 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82`。
- 代码候选 `a2322a8624fe7199754ea354876fac6cf775c1f8`，树 `608fbd03d81d4b5e0e76362d65f42b053d35ef73`。成员窗在 `fix/body-ux2-members` 交权后，集成者将 `feature/body-daily` 快进到同一提交。未并入 B3、C1 或主分支。
- 在上述两起点至候选均执行 `git diff --check`。业务范围为 `src/screens/ProfileScreen.tsx`、`src/store/body.ts`、`src/store/family.ts`、`src/store/local.ts` 及 `tests/family-storage.test.cjs`、`tests/local.test.cjs`、`tests/p0-privacy.spec.cjs`、`tests/storage.spec.cjs`。此外仅涉及 `PLAN.md`、本次交接单及本验证记录。无实施期用户确认变更。

## 实测证据

实施者用合成样本验证原版，两个网页用例都失败，五个定向单测中四个失败。候选单测 130 通过，相关 Web 回归 97 通过。原始回执位于 `D:/Project/scratch/Body-ux2-20261220/A1/A1-a2322a8.md`。集成者在独立工作区按锁文件离线安装，确认初始检查 123 项通过，再单独验证 A1。所有目录均为本机路径。

| 集成检查 | 结果 |
| --- | --- |
| `npm.cmd run check` | 版本、类型检查和 130 项测试通过，无跳过 |
| `npm.cmd run build:web` | 重新生成 AppEntry-1ca25b834a8ade2118afafd34563a9d1.js |
| `BODY_WEB_PORT=18246`，`npm.cmd run test:web -- --workers=3 --output=<证据目录>/web` | 145 项全部通过，耗时 3.9 分钟 |
| `npx.cmd --no-install expo export -p android -p ios --output-dir <证据目录>/native --max-workers 2` | Android 2,399,237 字节，iOS 2,390,677 字节。各自清单中的 8 项资源均可读 |

集成证据目录为 `D:/Project/scratch/Body-ux2-20261220/integration/A1-a2322a8`。对照 `check.txt`、`web-build.txt`、`web-suite.txt` 和 `native-build.txt`。构建与全量测试使用 CI 和 Expo 离线模式。Playwright 输出含颜色配置警告。

## 额外验证与遗留风险

集成者用隔离内存存储保留带未知字段的虚构旧档、独立草稿和无关的存储项。在一次成功删除的 15 个存储调用点，分别模拟调用前失败、调用后应答丢失，各测单次及持续故障。用 `node --require tsx/cjs <证据目录>/draft-interrupt.cjs` 执行严格对照，最后一例报告值与物理状态不同。随后用 `draft-reopen.cjs` 保留并分类这一差异，再核对重新打开与重试后的数据。脚本和输出都留在证据目录，不作为新增的仓库测试依赖。

- 60 种情况的原始旧档逐字不变，无关的存储项均保留。58 次删除被拒绝，重开后可重试。1 次草稿删除后成功核对，1 次物理删除完成但后续所有读取失败。
- 最后一种情形中 `erase()` 返回 false，界面会提示未能删除并要求重新打开核对，内存仍保留之前的草稿状态。故障消除后重新打开，仅待核旧档存在。不能把未确认结果等同于未执行或宣称批量存储具备事务保证。请独审专门评估这处提示与状态。
- 仅在隔离 Web 和内存模拟中验证。原生资源导出不代替真机，实际原生旧档、覆盖安装、切后台、强停、分享和持续性设备存储故障仍待验。未推送、发布、安装到设备或合入 main。
