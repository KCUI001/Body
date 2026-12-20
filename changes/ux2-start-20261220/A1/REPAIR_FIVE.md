# A1 双窗打卡后暂停的集成验证

2026-12-20 · 本机 Chrome 无头测试 · 虚构资料 · 待独立复核

## 用户决定和本次交付

- [原单](../HANDOFF.md) A1 第 3–5 条及[原暂停与恢复约定](PAUSE_RECOVERY.md)。最初基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，共同交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`，原单对象 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82`。此前核销项及证据见[上轮实测](REPAIR_FOUR.md)。
- 上次冷审 `1526732cd8d1b3350205a0611d53d1feca4a9bd5`，阻断登记 `13332f9`。实施期用户确认变更为 `msg_59d12b50c340` 明确修复双窗暂停 P0，不豁免。主控在 `3d1713e` 划定纯隐私合并与同标签暂停交接范围。标准速度，关闭 Fast。所有操作在后台进行。
- 成员子区 `19b726b4c6ea47211a195db0b6947cd70f1b4066` → `27c311505347953a859587cff2db77bf6cbd122f`，任务 `task_2a2dafe706d8`，派工 `ctx_149228bcea80`。单笔 `git cherry-pick -x` 接入 `feature/body-daily` 的 `3119633d4352d0529038e87e15c3c9b90e5f6754`，树 `1583db881a3f66a5e25b4c354bb3e81b95bdc967`。本记录和 PLAN 同笔提交固定复核版。两个工作区的 src、tests 完全一致，未集成训练或饮食候选。
- 对上次冷审，应用与测试共 5 文件 +491/-8，其中测试新增 464 行。完整编号的增量补丁与成员提交一致，SHA-256 为 `FBF3B6DF4D6FFDA929C4B48A88C4F2C27E06DEBA4712CB3D29C1D5F2B25E9EC7`。自最初基线起，应用与测试共 13 文件 +4399/-145。另有接续卡、原单、暂停约定与历次验证。原单和上次验收依据保持不变。

## 改动与边界

- 过去习惯之外的数据相等时，合并可能回用旧页解码的体重对象，导致重复暂存，隐私切换因附带分片被拒。现在 `src/store/concurrent.ts` 在原有冲突检查后，确认隐私是本地唯一变更，直接使用最新已核验的数据和草稿引用。首次提交及显式重试使用同一路径。没有移除隐私事务的分片检查。
- 当同一隐私版本下的普通保存已前进，`src/store/reload.ts` 只允许尚未完成的暂停请求绑定到离页时观察到的正式头。沿用完整成员读取、世代、导航、独占、隐私与前序版本核验。该交接仅含限制意图及标识，消费一次，不重放健康记录、失败草稿或启用授权。`src/store/local.ts` 只导出现有版本格式校验。未改数据库结构、权限或持久格式。
- 新增 `tests/member-peer.test.cjs`，补充 `tests/member-recovery.spec.cjs`。覆盖甲乙、Web Locks 开关、拒写、真正阻塞后重试、草稿、切换成员、同 ID 重建和跨隐私版本。原冷审窗只做过首次冷审，本次属局部修复，回原窗首次复核。

## 复现与独立复验

原审证据在 `D:/Project/scratch/Body-ux2-20261220/review-A1/privacy-1526732/d76b9f2d/REVIEW.md`。实施方在 `D:/Project/scratch/Body-ux2-20261220/A1/repair5/peer-19b726b/REPAIR5.md` 记录修前同组复现、修后与补监听情况。修前原 wait 4 组各尝试三次均未提交，排除阻塞的早开页刷新 4 组全丢暂停，晚开页对照均成功。实施方最终原 trace 有 3 份无离页事件的失败，另有 1 份 readonly 真实阻塞，均未作通过处理。

集成者在 `D:/Project/scratch/Body-ux2-20261220/integration/A1-peer-27c3115` 重新构建和测试。首次全量通过。按保存结果和事件核对下表，分母有重叠，不相加。

| 集成区验证 | 结果和核验内容 |
| --- | --- |
| 检查与构建 | `npm.cmd run check` 类型及单测 159/159，`npm.cmd run build:web` 成功。Web 入口 SHA-256 为 `028E7A8E5A04334A80CEDB2B002730831F518707C54E3F535A77BF9662848F2F`，与成员区一致。 |
| 仓库回归 | `npm.cmd run test:web -- --workers=3 --reporter=list --output=<本轮目录>/web-suite` 233/233。另跑 member-recovery 的“双窗暂停”，三进程、全并行、两轮 56/56。check-repository 核对全量 107 和专项 214 份状态。两次运行合计 12 次拒写、12 次真实阻塞后均显式重试成功。检查暂停后不得打卡、明确启用后可打卡和重开。 |
| 原事故与对照 | peer 6/6，closing 两轮 8/8，readonly 两轮 12/12。原 trace 10/12，等候 4/4 首次只更新头，无额外测量片。早开和晚开页各有 1 次刷新后仍可写，原脚本不采集 blocked，原因未定。主动响应升级的 closing 中早开 4/4 与晚开 4/4 均持久暂停。 |
| 离页事件 | 原 trace 加入监听后第一组 7/12，独立两轮 19/24。36 份中原等候 12 份均首次成功，刷新 14 份交接成功，其余 10 份均看到 versionchange → blocked → pagehide，离页前提示本机暂停设置未确认，无交接，重开可继续写。不能用这些事件倒推缺失记录的原因。 |
| 主控单独对照 | comparison.spec.cjs 两轮 24 份，沿用 4000 次或 550 毫秒的只读上限，在内存记录事件，至离页才回传。原读连接仅观察的 8 组有 7 组成功，另 1 组真实阻塞且有失败提示，另开明确再暂停后成功。主动响应升级的 8 组、连续打卡饮水及拉伸的 8 组都成功。24 份分类断言通过，首次暂停成功数为 23。 |
| 逐键复查 | check-comparison.cjs 对原 trace 12 份、监听 36 份和主控对照 24 份逐条核验，共 59 份持久暂停、11 份阻塞失败、2 份原因未确定。核对正式头、体重、打卡、其他成员、协调库、临时项与失败后再操作。离页前页面含提示不能证明用户来得及看见。 |
| 原生导出 | `npx.cmd --no-install expo export -p android -p ios --output-dir <本轮目录>/native --max-workers 2`。核对两端入口及各 8 个非空资源，见 entries.json。 |

## 既有故障与并发

- 内存与逐键验证覆盖 72 个草稿场景、244 次删除中断、164 次恢复再中断、250 次替换中断。浏览器故障 20/20，保护 5/5，早刷新与重试 8/8。旧档、迁移丢应答、首人拒删、旧体重、其他成员、永久删除后两次打开均有原始键记录。
- 忙时替换与删除后另开两组各 22/22，每组含 12 次编辑和 2 次暂停。确认、清理与重开逐项核验。训练排队 12/12，删除交接 8/8，并发 32/32。错时 60/60（54 删、6 存），刷新前 21/21（15 删、6 存，删除均看到新世代且无额外升级），删除边界 12/12。
- second-action 原断言 10/12，两个样本只读先结束，未触发 versionchange。confirm-action 10/10，active-owner 4/4 真实触发撤权。pause 原断言 1/8，7 份在显示尚未保存时即要求落盘。1 份取样时已保存、6 份通过交接，另 1 份早取样后至新页启动前已落盘，audit-pause 要求该份也有交接而失败。timing 逐键核验 26 份，含 15 次重新启用。8 次暂停重开后均可启用及再刷新。committed 8/8，transition 4/4。integrator 核对 24 份，audit-recovery 另核对 31 份历史快照。

## 复验入口与局限

- 同目录 commands.json 及各 .run.json 记录 65 次命令、参数、端口、时间及退出码，原日志按 label 查找。CI=1，EXPO_OFFLINE=1，EXPO_NO_TELEMETRY=1，npm_config_offline=true，BODY_DIAG_BASE=no，NODE_PATH 指向集成区 node_modules，BODY_WEB_PORT 分别为 18246–18250。manifest.json 记录 75 份外置脚本来源与校验值。code-versions.json 和 review-versions.json 对应代码和固定交审版本的完整补丁、统计与哈希。
- 准备阶段修正了 PowerShell 数组及函数载入。原 trace 配置递归匹配了附加监听的同名脚本，首批 24 份共 17 过 7 败，最初 check-peer 和 check-positive 的数量校验失败。按用例来源复制原始 JSON，核对哈希见 separation.json。原组 38 份用 `node check-positive.cjs original` 分类，`node original/check-peer.cjs` 要求事故仍出现三次，实际首次保存成功而退出 1。额外 24 份见 instrumented-positive.txt。全部对照见 check-comparison.txt。训练复查首轮未找到子目录日志，原日志等哈希复制到脚本约定路径后核验通过。9 个非零退出均保留。
- 持续升级阻塞时本页受限且提示重试，失败后直接离开不会持久暂停。禁用会话存储、无导航键、无 pagehide 强停、持续写入失败、历史凭据不完整的恢复仍有限制。其他浏览器、真实断电或磁盘故障、覆盖安装、原生前后台与真机未验。未推送、发布、合入 main、装机或云测。
