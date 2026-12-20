# A1 忙时刷新后保存、暂停与删除的集成验证

2026-12-20，集成者记录。本机 Chrome、Node 和虚构资料。复核结论由原审核窗另记。

## 问题与修复

上一轮复核发现，更新体重时若原体重分片只清理失败一次，且浏览器的协调库有只读事务排队，用户看到「重试保存」就刷新，会读到新体重，却不能再保存、持久暂停或永久删除。旧版发出了写入独立确认的请求，尚未等到事务提交。原页面退出时，请求可能丢失。新页面只能补齐版本，无法核实旧片的清理权限。原审核两轮合计 12 个组合全部失败，10 个对照通过。用户选择修复，未豁免。

这次只在原片清理出错后读回独立确认并等待该事务完成，失败仍提示重试。若等待期间发生 `pagehide` 或确认事务中止，原写者仍持有同一连接和写入权时，才用本次发布前保留的原值再次核对。核对包括全体成员索引、正式新头、清单、新写入值和待清原片，仅处理此次替换的旧片。证据有变化就停止。保留清单供重开后核对，等待期间不重复交接已发布的业务编辑。正常发布顺序、v2/v3 格式、IndexedDB 结构、临时版本凭据、成员和删除权限不变。

## 版本与责任

- 原始基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，共同交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`。[原单](../HANDOFF.md)对象 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82`。此前证据见[首审](VERIFICATION.md)、[迁移与删除](REPAIR.md)、[旧体重、重载与并发](REPAIR_TWO.md)。
- 原审核窗 `4658c8dc-eb6d-44a9-b57e-29452c2b4302` 冷审 `a927849`，第一次返修复核 `56779ee28fd31b85c8fbf170021ec6a8ab3a1bca`，登记 `ef29829`。本次批准见 `7fecd13`。原实施窗网络超时，主控核实中断且子区干净后，在原子区更换聊天，接续记录 `1afdf0f`。新窗派工 `ctx_82746c935701` 已完成并交权。
- 成员子区从 `11690259b35b7ecb6a6a4584e31b33617b7e3cfb` 到 `57290b6fb73bc8af176ede4a583b44440b916774`。集成者在 `feature/body-daily` 用 `git cherry-pick -x` 纳入 `6b80f0fada89eae9094536552ef05bf2d432d66b`，代码提交的树为 `4bf698950fb7f8103aa75ab1f3284c676f8e86ae`。应用和测试与子区完全一致。交审版为本记录与接续卡的同一笔提交。
- 此次应用和测试只改 `src/store/{body,family,local}.ts` 和 `tests/storage.spec.cjs`，4 文件 +232/-18，含 4 条新回归。自最初基线起，业务与测试共 9 文件 +3085/-97，自冷审起 7 文件 +1464/-37。原始基线至集成代码提交全树 14 文件 +3314/-104。未纳入训练、饮食分支。13 个起点的祖先关系和差异检查通过。

## 集成者实测

各组覆盖有重合，不能相加计算覆盖率或推断用户故障发生率。

| 检查 | 结果与判据 |
| --- | --- |
| 常规验收 | 版本、类型、单测 157/157，Web 构建及资源处理成功，完整 Playwright 首轮 190/190。入口脚本 SHA-256 为 `B96B799D6A2667422E4DA7DACF8C60C48F3A06B31C8947CA55FBDE7D71CB854F`，与交付子区一致。 |
| 原故障及对照 | 复核窗原脚本 combo 8/8、follow 14/14。集成者独立写的 `verify-recovery.cjs` 在修前原始快照上判定 12 败 10 过，集成后 22/22。拒清仅一次。核对 67 或 62 kg 更新为 68.5 kg，旧片、清单、独立确认及临时版本凭据清空。12 组饮水、2 组暂停重开后持久，永久删除时其余原始键值逐项相等。 |
| 删除后再开 | 追加组 22/22。18 组拒清分别核对独立确认事务完成以及重载读取和撤销顺序。全部 22 组永久删除后另开再刷新，旧资料均未重现。 |
| 集成新增的 8 组 | 甲、乙分别在 Web Locks 开关两种情况下实测。4 组在确认仍排队、清理被拒一次时立即同标签刷新，另 4 组看到「重试保存」即关闭页面另开。核实事务先后、成员和版本、全部原始键、无额外确认及新体重。各路径随后打卡或暂停，再另开、永久删除、重新打开，8/8。详情见 `busy/integration-flow.spec.cjs` 和对应 `trace.json`。 |
| 防止误删 | 5/5。覆盖乙确认前刷新、另一成员新增引用、清单改指暂存、原值变化与既存缺确认状态。拒删时保留对应数据且无成功假象。 |
| 历史故障 | 20/20 与逐键断言通过。旧档、迁移丢应答、拒删与中断恢复、关页后永久删除等仍成立。内存回放 5 份均通过，含草稿 72、正式删除中断 244、恢复时再中断 164、记录替换 250。 |
| 排队与并发 | 同标签训练跨周保存 12/12。两周记录与协调版本一致。真实交接事件 8/8，原并发 32/32。错时两批各 30/30，分别 27 删 3 存、29 删 1 存，检查所有键值和凭据。 |
| 刷新前后与删除边界 | 12/12、9/9，共 17 删 4 存。旧页已见新世代后再次升级 0 次。删除边界 12/12，原页、另开及再刷新均仅保留原样甲。 |
| 双端资源 | Android 脚本 2,431,834 字节，iOS 脚本 2,423,254 字节。按导出清单逐一读取脚本和两端各 8 项资源，均非空，已记录哈希。 |

## 原始证据和复跑

- 上次审核 `D:/Project/scratch/Body-ux2-20261220/review-A1/fresh-4658c8dc/recheck/REVIEW.md`。集成者修前快照检查 `D:/Project/scratch/Body-ux2-20261220/integration/A1-delete-race-0bc72c5/busy-reload-verification/before.txt`。实施和修前实跑见 `D:/Project/scratch/Body-ux2-20261220/A1/repair3/REPAIR3.md`。实施中间版有 1 次示例计时超时，原样重跑 3/3，候选全量及本次集成全量均通过。未改计时逻辑，仍保留间歇性风险记录。
- 本次证据目录 `D:/Project/scratch/Body-ux2-20261220/integration/A1-busy-6b80f0f`。脚本来源和哈希见 `manifest.json` 与 `extra-tests.json`，集成运行参数、端口与退出码见 `commands.json` 及各自的 `*.run.json`。日志与快照位于 `busy`、`additional`、`faults`、`training-probe` 及根目录。代码提交与交审提交各有版本清单和从原始基线、交接、上次复核、此次集成前起的全量补丁。
- 复跑在独立的空证据目录复制脚本和配置，按上述清单核对哈希。保持测试脚本原样。配置仅将静态目录定位到本次构建。按命令清单将输出与测试路径替换为新目录，不得复用历史输出目录。审核原版的 `audit-combo.cjs` 断言事故存在。本次使用原 Playwright 正向断言、独立逐键检查及 `audit-fixed.cjs`。原始证据均保留。

~~~powershell
$env:CI='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:NODE_PATH=(Resolve-Path node_modules).Path
$env:BODY_DIAG_BASE='no'
$env:BODY_WEB_PORT='18246'
npm.cmd run check
npm.cmd run build:web
npm.cmd run test:web -- --workers=3 --reporter=list --output="$d/web-suite"
npx.cmd --no-install expo export -p android -p ios --output-dir "$d/native" --max-workers 2
$env:BODY_WEB_PORT='18248'
foreach ($group in 'busy','additional') {
  foreach ($name in 'combo','follow') {
    npm.cmd run test:web -- --config="$d/$group/$name.config.cjs" --workers=1 --repeat-each=2 --reporter=list --output="$d/$group/$name"
  }
  node "$d/verify-recovery.cjs" "$d/$group"
  node "$d/audit-fixed.cjs" $group
}
foreach ($name in 'guards','integration-flow') {
  npm.cmd run test:web -- --config="$d/busy/$name.config.cjs" --workers=1 --reporter=list --output="$d/busy/$name"
}
~~~

其余场景沿用 [上次集成复跑方法](REPAIR_TWO.md)。本次完整回归、交接、并发、错时、刷新前后和删除边界用 18246，故障和排队重载用 18248。准备脚本时曾遇 PowerShell 数组计数和拼接错误，均在对应测试启动前修正，原始数据未覆盖。

## 尚未覆盖

已经存在且缺独立确认的旧片仍受保护，能读取，但不能凭单份清单补授清理权。若确认和兜底清理持续同时失败、写入权丢失时确认也失败、确认前不触发 `pagehide` 就被强停，不能保证自动恢复。关页另开仅实测上述提示后路径。未验证系统强停、断电、真实磁盘故障、真机、原生前后台和覆盖安装。未改主分支，未推送、发布、云测或装机。
