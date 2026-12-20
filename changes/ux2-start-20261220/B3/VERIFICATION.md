# B3 续练输入的集成验证

2026-12-20 · [原交接](../HANDOFF.md) · 本地集成 · 等待独立审核

## 范围

- 原始基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，共同交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`。用户要求 A1 通过后直接按顺序处理 B3、C1。B3 行为目标未变。[A1 验收](../A1/ACCEPTANCE.md) 已独立收口，未改公共存储、成员、训练规则或原单。
- 训练窗 `3332720b-9af3-4071-b753-8b90a5c1d963` 交付 `93ebeaefa9f77f99de76c027997a34e81c2a9f03` 与 `731582b5daa6a6d1d44e1c5d3cf87937365dd7ec`。集成者从 `49bd4fbfc65fe80568804e1915c7b57f33697437` 按序执行 `git cherry-pick -x`，得到 `ced8ef915903715163f1e500a9a6fa659093baf3` 与 `df58b9d4294c98341f88125b00513e9fde4cac72`。
- 生产代码 3 文件 +62/-30，测试新增 280 行。仅 TabHost.tsx、SessionScreen.tsx、model.ts 与 training-resume.spec.cjs。候选、集成和最初基线限定四文件的补丁相同，SHA-256 为 `3DE2DA36DFA9CA003A5DB524A4527C2E24D5ADB5306FAF304B4EB515A6EA9F86`。
- 从今日进入同日跟练时复用原页面。仅明确继续训练会退出尚未确认的提前结束反馈。普通底栏返回保留反馈。按成员会话、日期、课程、动作与组次隔离编辑器，实际结束、动作变更、疼痛停练或拦截不复用旧输入。未提交的草稿仅在当前跟练页面存活，卸载、重开和进程终止后不保证保留。

## 修前与修后

子区证据见 `D:/Project/scratch/Body-ux2-20261220/B3/B3-report.md` 与 `B3-early-resume.md`。旧版第二组输入 13 次、7.5 kg 后，底栏保留，今日入口回到 8 次、0 kg。初始 3 例中失败 2 例。扩测另复现跳日后轮询前的旧输入、未确认提前结束的两条续练路径。最终训练子区检查 123/123，相关 Web 57/57。保留原始失败。

集成区独立构建，使用本机无头 Chrome、虚构资料和隔离端口。证据目录 `D:/Project/scratch/Body-ux2-20261220/integration/B3-731582b`。commands.json 保存参数、运行时间及退出码。将下列输出路径切到新目录后可独立复测，CI=1、EXPO_OFFLINE=1、EXPO_NO_TELEMETRY=1，NODE_PATH 指向当前工作区的 node_modules。

| 核验 | 结果 |
| --- | --- |
| `npm.cmd run check` 与 `npm.cmd run build:web` | 类型、版本及 159/159 单测通过，Web 构建成功 |
| 18246 · `npm.cmd run test:web -- --workers=3 --reporter=list --output=<目录>/web-suite` | 250/250，首轮通过，含训练、成员、饮食及既有回归 |
| 18247 · 同一测试命令指定 `tests/training-resume.spec.cjs --workers=2 --repeat-each=2` | 34/34。检查两个入口、未输完的小数、提前结束、最后一组反馈、休息截止时刻、换动作与撤销、切人、暂停、跨日、疼痛和安全拦截 |
| 18247 · 同一测试命令指定 `--config=<目录>/retain.config.cjs --workers=2` | 8/8。320×568 及 390×844，常规动效。虚构正式成员走底栏、今日、反馈页返回、未确认提前结束后从今日返回四条路径。分别三次切回，输入 `7.` 时禁止提交。检查编辑前后本机和会话存储未变，连点完成只写入 1 组，整次操作的已记组数为 1 → 1 → 2 → 2。重开保留原组及 13 次、7.5 kg，新动作回到默认值。见 retain-results.json |
| `npx.cmd --no-install expo export -p android -p ios --output-dir <目录>/native --max-workers 2` | 成功。两端入口和各 8 个非空资源已核对，见 entries.json |

目录中 candidate 两段补丁及累计补丁、integrated 和 targeted 用于比对交付。review-versions.json 及同名范围的 patch、stat 记录固定版从最初基线、共同交接和 B3 接入前的差异。最初基线全树包含已验收 A1，复核 B3 时按范围分开。

未验证真机输入法、前后台实际休息计时、系统强停或跨设备行为。双端仅验证离线资源。未纳入 C1，未改 main 或对外发布。
