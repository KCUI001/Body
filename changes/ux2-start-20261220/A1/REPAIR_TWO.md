# A1 旧体重清理、重载保存与并发删除的集成复验

2026-12-20 · 集成者记录 · 仅使用本机虚构资料。独立复核结论另记。

## 版本与范围

- 上次独审已核销首审的首人迁移、连续拒删和草稿提示问题，发现更新体重后旧记录仅一次清理失败，重开再永久删除仍能读到旧值。用户在主控窗明确选择「修复」。原实施派工因登录失败终止，按用户要求在原成员子区换窗。后续两项问题由主控在集成期间复现，同一实施者在 [交接单](../HANDOFF.md) A1 第 3–5 条范围内继续处理。中间版未发起复核。
- 原始基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，共同交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`，原单对象 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82`。首审 `265aca5f87a937746aae2489d6c5a917d630c22b`，上次独审 `a927849d115266ece2e95df0e93fc91caa8dd827`，结论登记 `f8effe1661ba9fb9a124af5738c22dee9c4b155b`，用户授权记录 `93fc1a21f4cf7fdb67bdcc8e80f1e9418c523f76`。此前证据见[首审前验证](VERIFICATION.md)与[首轮返修](REPAIR.md)。
- 原成员分支从 `de7c73778c2d61a0ad4ceba9fc769493170c6a98` 继续实施，以下三笔分别由集成者以 `git cherry-pick -x` 引入 `feature/body-daily`。集成代码树 `9e53673231b5ca055f80f2b6e81b492d1fadfc16`，与实施最终版 `src` 和 `tests` 一致。接续卡与本报告同提交固定复核版本。

| 内容 | 成员子区 | 本地集成 |
| --- | --- | --- |
| 恢复已替换记录的清理 | `f2736dea0f9d59e1597dfad156ec59b17be29390` | `baf9be5fc9db2497253694a9fc59f2c25d8316ab` |
| 同标签重载后核对协调版本 | `97f7014a40cddbcc380d966f67876d8e678f0edc` | `a09324d77b4584642f72b52c6bf37ea970f2b670` |
| 防止旧页中断删除 | `11690259b35b7ecb6a6a4584e31b33617b7e3cfb` | `0bc72c58efff897d8e4410622bbf39c32b54fe92` |

从原始基线及交接起，业务与测试均为 9 文件 +2868/-94。自首审起 8 文件 +2456/-72，自上次独审起 6 文件 +1245/-32，其中应用仅改 `src/store/family.ts`、`src/store/local.ts`，其余为 family-storage、local、member-recovery 与 storage 测试。最后一笔增量 2 文件 +80/-2。原始基线到最终代码提交全树 13 文件 +3009/-101，包含接续卡、原单和此前两份验证。未引入训练或饮食分支。完整差异用 `git diff 1e2d974 0bc72c5` 查看，返修差异用 `git diff a927849 0bc72c5 -- src tests` 查看。

## 三处问题与复现

1. **更新体重并关页后旧记录残留。** 上次独审 4 条对照 2 过 2 败。正式索引改指 68.5 kg 后仅拒绝清理旧体重一次，甲的 67 kg 或乙的 62 kg 在关闭、重开、永久删除后仍能读到。原先待清的旧记录信息会随页面退出丢失。修复后保留成员、前后版本、原先已发布的分片标识并独立确认，后续打开、写入、永久删除前核对当前引用。未发布、无法核实或仍在使用的记录不凭前缀清除。
2. **忙时刷新后下一周无法保存。** 第一笔集成全量 Web 两次 164/165。原始版、上次独审与第一笔集成在协调库读取排队时均 0/3，正常刷新各 3/3。正式索引已写，协调库仍是前版。第二笔仅在 Web 同一标签页、已发布但未收到协调事务确认且非缓存 pagehide 时记录一次性临时凭据。只含成员 ID、世代和前后版本。重载时取出即清除，重新独占、核实成员、完整内容、暂停状态和精确匹配的前版后，仅更新协调版本。凭据无法授权写回健康值或删除。先推迟业务发布的尝试破坏四条并发回归，已撤回。
3. **两个页面删除与打卡相遇，双方都报错或清理中断。** 第二笔集成的全量 Web 每轮 184 项，三轮分别通过 182、183、184 项。保留次页等待超时、示例模拟时钟和删除失败现场。禁用 Web Locks，让打卡比删除晚 0.5–10 毫秒触发，最初版本通过 20/20，上次独审通过 14/20，第二笔集成通过 22/30。7 次乙的正式索引已删，重试仍留清单，含 2 次暂留 60 kg 和独立确认，另开才清完。1 次双方报错、乙索引仍在。实施者另测通过 21/30，新增真实事件回归修前 0/4。旧页面读到新的成员世代后再次申请连接升级，请求本身就会撤销删除页的写入权。最终修复在每次申请升级前核验世代，保留最后的独占及版本检查，同一世代的编辑仍可正常取得写入权。

现场时差是调度目标，不代表用户发生率。第二笔集成曾碰到快进三分钟后示例仍在休息，单独采样可见模拟时钟跳回，实等 124 秒的示例与正式成员均可继续。首次超时没有采样，未断定所有失败同因。未改计时、原断言、医疗规则或用户授权范围。

## 最终版本验证

本轮集成原始日志根目录为 `D:/Project/scratch/Body-ux2-20261220/integration/A1-delete-race-0bc72c5`。各组覆盖有重合，勿相加。`manifest.json` 保存 26 份本机脚本的来源与哈希。

| 检查 | 实测结果 |
| --- | --- |
| `npm.cmd run check` 与 Web | 版本、类型及 157/157 单测通过，构建与 postbuild 成功。Web 入口脚本 SHA-256 为 `DBE937380CD1ADF19D711B2EED883932F4F2BE46C44822CC43FF0E01EDEDB014`，与成员子区一致。完整三进程 Playwright 186/186，含两条新增交接回归。见 `check.txt`、`web-build.txt`、`web-verified.json`、`web-suite.txt`。 |
| 上次审核故障 | `faults/browser.txt` 20/20，含首审与中断 13、额外 3、旧体重 4。`faults/check-keys.txt` 核对正常、原页重试、关页后再开甲、关页后再开乙。后三组证实旧值清理只被拒绝一次、两份凭据匹配。重开时保留 68.5 kg，旧 67 或 62 kg 及凭据已清除。确认层打开时未提前删除。永久删除当场与再开两次，剩余键值逐项等于未授权删除的内容，确认记录为空。 |
| 断续存储 | `faults` 下 5 个内存脚本退出码均为 0。草稿重开 72，正式删除中断 244，恢复再次中断 164。记录替换 250 次包括发布前 81、发布后 37 和再次中断 132。覆盖首人、家人和最后一人。 |
| 错时删除与打卡 | `training-probe/offset-current` 与 `offset-confirm` 各 30/30。第一轮 27 删、3 存，第二轮 28 删、2 存。原脚本和 `*-keys.txt` 均通过。删除时只剩原样的甲，打卡时仍有乙的 60 kg、饮水 true、完整分片且版本一致。两页一致，未见清理清单或独立确认残留。 |
| 重载前存储和写入权 | `pre-reload` 12/12、`pre-save` 9/9。两页刷新前后的业务键、版本和确认逐项相符。17 次删除中，旧页读到新世代后请求更高版本 0 次，确认写入、索引和分片移除、确认及清单撤销的顺序均符合预期。4 次打卡生效时删除方未获权，也未移除任何记录。见 `*-events.txt` 与 `*-keys.txt`。 |
| 删除边界 | `edge-final` 12/12。Web Locks 开、关各测两种时机，在写清单或移除索引时触发另一页的打卡。两页当场及再开、再刷新都只剩原样的甲，凭据为空。 |
| 同标签重载 | `pending-read.txt` 12/12，普通与只读排队各 6。`pending-check.txt` 确认两周训练都有记录，正式索引与协调版本相符，没有多余存储键、确认、草稿或保存错误。 |
| 真实事件及原并发 | `event.txt` 8/8，旧页面在 versionchange 时打卡不会中断删除。`concurrency.txt` 32/32，覆盖 Web Locks 开关、有无体重、窗口打开先后、指定先存或先删及同刻停练与打卡。 |
| Android 与 iOS 资源 | `native-build.txt`、`native-verified.json` 记录两个平台离线导出。Android 脚本 2,428,880 字节、iOS 脚本 2,420,321 字节，清单各 8 项资源全部存在、非空且可读。 |
| 版本核对 | `versions.txt` 及 `from-1e2d974.patch`、`from-a927849.patch`、`from-3c965fc.patch` 为最终代码提交的差异证据。10 个起点都是其祖先，`git diff --check` 通过。 |

## 复跑方法与边界

在集成目录执行。复跑用新的 D 盘目录作为 `$d`，按 `manifest.json` 将脚本原样复制到同名子目录，核对哈希。保留原始脚本和失败现场。以下省略日志重定向。

~~~powershell
$env:CI='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:NODE_PATH=(Resolve-Path node_modules).Path
$env:BODY_WEB_PORT='18246'
$p="$d/training-probe"
$f="$d/faults"
npm.cmd run check
npm.cmd run build:web
npm.cmd run test:web -- --workers=3 --output="$d/web"
npm.cmd run test:web -- tests/member-recovery.spec.cjs --grep "A1 删除交接" --workers=3 --repeat-each=4 --reporter=list --output="$d/event"
npm.cmd run test:web -- tests/family-integrity.spec.cjs --grep "删除与打卡|同人并发保存 · .*同刻" --workers=3 --repeat-each=2 --reporter=list --output="$d/concurrency"
$env:BODY_WEB_PORT='18248'
$env:BODY_DIAG_BASE='no'
foreach ($n in 'memory','draft-reopen','interrupt-matrix','interrupt-again','update-matrix') {
  node --require tsx/cjs "$f/$n.cjs"
}
npm.cmd run test:web -- --config="$f/integration.config.cjs" --workers=1 --reporter=list --output="$f/browser"
node "$f/check-keys.cjs"
foreach ($n in 'offset-current','offset-confirm') {
  npm.cmd run test:web -- --config="$p/offset.config.cjs" --workers=3 --repeat-each=3 --reporter=list --output="$p/$n"
  node "$p/audit-states.cjs" $n
  node "$p/check-results.cjs" $n 30
}
foreach ($n in 'pre-reload','pre-save') {
  $count=if ($n -eq 'pre-reload') {12} else {9}
  npm.cmd run test:web -- --config="$p/$n.config.cjs" --workers=3 --repeat-each=3 --reporter=list --output="$p/$n"
  node "$p/audit-pre.cjs" $n $count
  node "$p/check-results.cjs" $n $count
}
npm.cmd run test:web -- --config="$p/delete-edge.config.cjs" --workers=2 --repeat-each=3 --reporter=list --output="$p/edge-final"
node "$p/check-results.cjs" edge-final 12
npm.cmd run test:web -- --config="$p/pending-read.config.cjs" --repeat-each=2 --workers=1 --reporter=list --output="$p/pending-read" 2>&1 | Out-File -Encoding utf8 -FilePath "$p/pending-read.txt"
node "$p/pending-check.cjs"
npx.cmd --no-install expo export -p android -p ios --output-dir "$d/native" --max-workers 2
~~~

原审核记录 `D:/Project/scratch/Body-ux2-20261220/review-A1/fresh-4658c8dc/REVIEW.md` 中的 compare 脚本是事故存在性检查，修复后预期条件改变。原脚本及退出记录均保留，检查删除是否完整改用上表的逐键断言。两份集成中间报告分别为 `D:/Project/scratch/Body-ux2-20261220/integration/A1-repair2-baf9be5/INTERMEDIATE.md` 和 `D:/Project/scratch/Body-ux2-20261220/integration/A1-reload-a09324d/INTERMEDIATE.md`。实施者报告位于 `D:/Project/scratch/Body-ux2-20261220/A1/repair2/` 下的 `REPAIR2.md`、`save-followup/FOLLOWUP.md` 与 `delete-race/DELETE-RACE.md`。

本机 Chrome 用例不能覆盖所有调度顺序。重载时补记协调版本依赖有效的导航条目、同标签页临时凭据和可核对的前版。关页另开、没有 pagehide、系统强停或补记中再次中断时，协调版本恢复未验。此限制与已经验证的关页后旧体重清理不同。历史无凭据片段不猜删，持续失败仍需按提示核对。未验真实存储故障、真机前后台、覆盖安装、强停或断电。未合入 main，未安装、推送、云测或发布。
