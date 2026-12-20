# A1 暂停及重新启用的集成验证

2026-12-20 · 集成者实测 · 本机 Chrome 和虚构资料 · 交付独立审核前的记录

## 决定与范围

- [原单](../HANDOFF.md) A1 第 3–5 条，原始基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，共同交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`，原单对象 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82`。此前核销项见[旧档保护](VERIFICATION.md)、[迁移和拒删](REPAIR.md)、[替换与并发](REPAIR_TWO.md)、[忙时替换确认](REPAIR_THREE.md)。
- 上次冷审版 `ab15a07ab67c9380d88f5c08bfb8cceb06423c23`，阻断登记 `eec0e6c`。用户经 `msg_ded966a3ff1e` 选择两项均修复。主控在 `1061aa550d102dc307b9ccbf3e44cf969f103196` 统一[状态与验收约定](PAUSE_RECOVERY.md)，允许按需收紧 reload.ts 现有交接。未改变产品授权和档案格式。
- 成员子区从 `57290b6fb73bc8af176ede4a583b44440b916774` 至 `19b726b4c6ea47211a195db0b6947cd70f1b4066`。以 `git cherry-pick -x` 集成至 `35f60065196197c63bba3f35cf497696bf9ce252`。本记录和 PLAN 同一笔提交固定交审。训练与饮食候选未纳入。
- 本次业务与测试 7 文件 +864/-81。改动为 ProfileScreen、body、family、local、reload、family-integrity 和 member-recovery。自最初基线起，应用与测试共 11 文件 +3916/-145，含新增 member-recovery.spec.cjs。交审全树另含 PLAN、原单、状态约定和历次验证。集成者核对两区 src、tests 完全一致。首次比较补丁时完整与简短对象编号的哈希不同。按两种格式分别导出后，子区和集成区同格式补丁逐字节一致，见 patch-verification.json。

## 修复内容

正式头发布时记录本次操作的输入和实际合并结果。原片清理确认可以仍在排队，后续勾选饮水或暂停单独计算。重试清理不会再次发布体重。Web 端的暂停与重新启用单独验证独占写权、世代和前序版本，在协调事务内核对本机头，等完成事件后确认。普通打卡和训练保留原有提交方式。

点击关闭立即限制本页，等待时明确提示尚未保存。同标签刷新只接续核验过的后续意图。排队中的启用在刷新后仍需用户再次打开开关。未核实的启用不能开放档案。现有同标签包增加了导航条目与所见版本的匹配，普通版本凭据不能跨隐私版本。Web 在途操作结构、隐私提交和重载流程有实质重构，即使持久格式保持兼容，也按审核换窗规则从最初基线另作全量冷审。

## 复现与原断言

原证据目录为 `D:/Project/scratch/Body-ux2-20261220/review-A1/fresh-4658c8dc/recheck-two`。成员窗在修前构建复现 6 次丢暂停、2 次丢饮水，另开可继续打卡。短时排队 4 次均无法重新启用，普通对照 4 次正常。成员候选首次全量中止时有 11 项超时，21 项未跑，曾同时观察到磁盘停顿，具体原因未完全确认。其后原超时配置下两名测试进程复跑 205/205。详见 `D:/Project/scratch/Body-ux2-20261220/A1/repair4/pause-57290b6/REPAIR4.md`。下表为集成者重新构建和独立运行的结果。

| 场景 | 集成结果与解释 |
| --- | --- |
| second-action | 原样 10 过 2 败，退出 1。两次读队列均在提交前结束，未观测到预期的 versionchange。原 1250 毫秒上限与全部断言不动，在副本 active-owner 中仅让无头浏览器在操作前激活相应测试页。两次中止、两次完成均真实触发交权，4/4 通过，失权后原写者没有自行清片。 |
| confirm-action | 原样 10/10。含 3000 毫秒上限的两次真实交权。中止保留原片和清单并拒绝删除，完成后新写者保留饮水并清理旧片。 |
| pause | 原样两轮 1 过 7 败，退出 1。7 次页面明确显示尚未保存，探针此时即要求磁盘已暂停，实际仍为原值。保留这些失败。8 次立即刷新后，正式头、隐私版本及协调版本均证实暂停，首次明确启用全部成功，再开和再次刷新保持启用。对照 committed 额外核对等待期原值及提示，再等保存完成文案出现，沿用全部原断言，8/8 通过。 |
| 逐键核验 | audit-pause 核对 26 份非交权现场，含 6 次早暂停、2 次早饮水、4 次短读暂停和 4 次普通对照，共验证 15 次重新启用。audit-recovery 从全量 Web 现场复查 31 份快照。integrator 独立比较两组暂停时序和下述双窗、交权共 24 份现场，核实成员原值、版本、临时项、重试与另开。 |
| 集成补测 transition | 4/4。第一人与第二人各测正常和重载后协调请求成功再中止。失败时本页受限、保留未确认提示，可重试。已打开的观察页在实际暂停后停止使用。随后启用排队即刷新，再次刷新仍暂停，明确启用后另开可打卡并重载。 |

各组存在覆盖重合。故障注入和时序样本不能推算实际用户发生率。

## 从最初基线防回退

| 集成核查 | 结果 |
| --- | --- |
| 版本、类型、单测 | `npm.cmd run check`，157/157。 |
| Web | `npm.cmd run build:web` 成功，入口 SHA-256 为 `9F4E8A843FFF1BB584C83B4077895F4F27C00E5132887AC6FCAD7CAFBFB9C0C6`，与子区一致。独立运行 `npm.cmd run test:web -- --workers=3 --reporter=list --output=$d/web-suite`，首轮 205/205。 |
| 原生资源 | `npx.cmd --no-install expo export -p android -p ios --output-dir $d/native --max-workers 2`。逐项核验两个非空 Hermes 包和各 8 个资源，哈希见 native-verified.json。 |
| 忙时替换 | 原 22/22，删除后另开再刷 22/22，两组各有 12 次打卡、2 次暂停。其余保护 5/5，早刷新与重试后重开 8/8。 |
| 迁移、草稿与中断 | 浏览器故障 20/20 及逐键检查通过。内存回放含草稿 72、删除中断 244、恢复时再次中断 164、替换中断 250，均保留其他成员和未授权内容。 |
| 跨窗、训练与打卡 | 排队重载 12/12，删除交接 8/8，同人并发 32/32。错时 60/60，其中删除胜出 59、保存胜出 1。刷新前 21/21，其中删除 16、保存 5，16 次删除均观察到新世代，多余升级请求为 0。边界 12/12，原始键与确认均已核对。 |

## 证据与复跑

令 `$d` 为 `D:/Project/scratch/Body-ux2-20261220/integration/A1-privacy-19b726b`。Node 24.14.0、npm 11.11.1，CI、EXPO_OFFLINE、EXPO_NO_TELEMETRY 为 1，BODY_DIAG_BASE 为 no，NODE_PATH 取集成区 node_modules。BODY_WEB_PORT 分别设为 18246（全套与原暂停探针）、18247（集成补测）及 18248（历史回放）。各组使用单独浏览器上下文。

- commands.json 列出命令、参数、端口、版本、起止与退出码。同名 txt 和子目录保留原始日志、事件和快照。manifest.json 核对 52 份沿用脚本。准备清单时修正过 PowerShell 数组嵌套，发生在复制和运行前。code-versions.json、review-versions.json 及对应完整补丁按各次起点区分代码版与交审版。复跑时请使用新的输出目录，配置所用服务器必须指向本次独立构建。
- 保留上次三份原脚本和断言，沿用集成区 busy/review.config.cjs 启动本区静态服务。对 second-action、confirm-action、pause 各执行 `npm.cmd run test:web -- --config=$d/$name.config.cjs --workers=1 --reporter=list --output=$d/$name`，pause 加 `--repeat-each=2`。另用 `node $d/audit-pause.cjs .`、`node $d/audit-recovery.cjs ../web-suite`、`node $d/integrator.cjs` 核验现场。没有将旧脚本的退出 1 计为通过。
- 仅使用本地模拟资料。主目录已有 AGENTS.md 与 output/ 变动未触碰。未合入 main，未推送、发布、装机或云测。

## 仍需关注

已存在的隐私版本失配、无独立确认旧片仍可能阻止后续写入。无同标签导航信息、禁用 sessionStorage、在提示尚未保存时关页另开、未触发 pagehide 就强停，均不能承诺恢复排队操作。localStorage 和 IndexedDB 不具备跨存储原子性，持续断存、回滚也失败及失权叠加中止仍有风险。未测真实存储损坏、断电、其他浏览器、真机、原生前后台和覆盖安装。双端导出只验证资源。
