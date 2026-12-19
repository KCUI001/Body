# A1 档案删除与迁移返修验证

2026-12-20 · 主控集成记录，独立复核结论另记。所有测试只使用虚构资料。

## 版本和约束

- 用户获知首审两处阻断后，在主控窗要求继续完成并关闭 Fast。按修复执行，未豁免问题。四个原任务窗口已核对 Astra 极高、Fast 关闭。未改变产品删除范围、权限或发布范围。
- 最初基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，三线交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`，A1 最初代码 `a2322a8624fe7199754ea354876fac6cf775c1f8`。首审版 `265aca5f87a937746aae2489d6c5a917d630c22b`，首审结论登记 `8877ec9f74ad0015b7c7ef03e6348ca5c1b6f56b`。原 [交接单](../HANDOFF.md) 自交接起对象一直为 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82`。
- 用户接续指令记录 `52d6f039da24f75586c6ce53007cad183e6f884c`。原实施窗局部返修 `7a3d4ac59fe747346b0b102688f87d78d2c58dfa` 和补充修复 `de7c73778c2d61a0ad4ceba9fc769493170c6a98`，在 feature/body-daily 逐个 cherry-pick -x 至 `96de9b9ceccb039c3bb2c0d81f5594fd212f1f63` 和 `d5a95a3562ed7f8e03a7b48b002fdcaf983d8df4`。最终代码树 `e08ca776d79b1843fbb9fd6f825627ee25060bc8`，与子区 src、tests 完全相同。未混入 B3 或 C1。
- 从交接算起，业务和测试共 9 个文件，+1644/-83。从首审版本起 7 个，+1232/-61。包含 ProfileScreen、body、family、local、family-storage 和 local 单测与 member-recovery、p0-privacy、storage 网页测试。除上述文件外，从初始基线起只有 PLAN、原单、原 A1 验证和本文。核对完整基线、交接、首审和上个集成版本的 git diff --check。本文与接续卡同提交作为固定复核版本。

## 按故障复核

| 场景 | 本次检查 |
| --- | --- |
| 首成员迁移已发布但应答丢失 | 重新读取正式索引和完整分片并核对写入，确认后才能清理旧副本。拒写时可重试，无法读回时不报告成功，保留原文，旧窗口不能覆盖后续记录。重开后 67 千克的体重记录存在，能继续保存。 |
| 正式删除索引连续拒绝 | 未移除索引时完整保留在用分片。两次拒绝后重开仍可进入甲并切换乙。一次拒绝自动补试，原页重新确认和最后一人清空均另测。 |
| 删除草稿后持续读不回结果 | 显示「无法确认删除结果」，提示重新打开核对。未确认状态的旧页和其他窗口不能复活草稿，原文完整。 |
| 正式删除的分片拒删，用户关闭页面 | 仅对用户确认的成员和实际分片记录内部标识及单独确认，恢复时核对两份内容、索引及所有有效引用，拒绝不匹配或已重建的情形。原页重试、关闭页面后重开、再次失败、其他成员和最后一人均有回归。不会按前缀或时间猜删。 |

上轮首审 7 过 2 败。首次修正后原样脚本 6 过 3 败，三项分别等候「未能删除」、等候「重试保存」、等候连续拒删后自动进入乙。这些不是本版应有的状态。保留原脚本和结果，在独立副本改用上表中的明确条件，同时核验原始键、记录内容、成员切换及重开。中间版全量 Web 154 过 1 败，另一页进入乙的 5 秒断言超时，单独五次按原断言均通过。中间版新增关页检查 0 过 2 败，分别残留一条甲或乙的体重。采用同一组关页脚本验证补修。详见 `D:/Project/scratch/Body-ux2-20261220/integration/A1-repair1-96de9b9/INTERMEDIATE.md`。

## 最终集成版本

在独立集成区运行。证据目录 `D:/Project/scratch/Body-ux2-20261220/integration/A1-final-d5a95a3` 记为 $d。环境 CI、EXPO_OFFLINE、EXPO_NO_TELEMETRY 为 1，NODE_PATH 指向当前项目 node_modules。

| 命令与环境 | 实测 |
| --- | --- |
| `npm.cmd run check` | 版本、类型、147 项单测通过，无跳过 |
| `npm.cmd run build:web` | 构建 AppEntry-57368672044bf4cd82de61d2d52a3d01.js，已准备 Web 静态资源 |
| 端口 18246，`npm.cmd run test:web -- --workers=3 --output="$d/web"` | 160 项全部通过，耗时 2.9 分钟，含先前超时项 |
| `npx.cmd --no-install expo export -p android -p ios --output-dir "$d/native" --max-workers 2` | Android 2,415,099 字节、iOS 2,406,523 字节，两端各自 8 项清单文件已逐一读取 |
| 端口 18248，浏览器故障探针 | 两个原有失败用例均通过。随后运行整个目录，11 条故障检查和同一组关页用例共 13 项通过。两种成员的残留数均为零，重开两次各保留 3 个完全一致的其他键 |
| `node --require tsx/cjs` 加下列脚本 | 结果分组记录，不将交叉覆盖的样本计为互相独立的测试 |

- 全量日志 check.txt、web-build.txt、web-suite.txt、native-build.txt 和 native-verified.json。浏览器脚本与中间版逐文件比对一致。分别以 $p 指向 $d/faults/restart 和 $d/faults，执行 `npm.cmd run test:web -- --config="$p/integration.config.cjs" --workers=1 --reporter=list --output="$p/browser"`，查看各自的 browser.txt 和原始 JSON。
- $d/faults 中的 memory.cjs、draft-reopen.cjs、interrupt-matrix.cjs 来自前期探针原件，输出为同名 txt 和 review.json。60 组草稿故障中 58 次拒绝、1 次完成、1 次结果待核实，原始旧档及无关内容均保留。226 组持续故障覆盖首成员 78、其他家人 78、最后一人 70。117 次保留完整档案、109 次已去掉索引，故障时没有报告成功。恢复后开两次逐键一致。
- 新增独立内存探针 interrupt-again.cjs。先在删除索引已经生效却未返回时断开存储，再从清理恢复过程的每个调用点前后中断，最后解除故障。54、54、56 共 164 组都能连续重开两次，其他家人与模拟并发暂存保持不变，最终全部键逐一相等。输出见 interrupt-again.txt。
- 子区证据 `D:/Project/scratch/Body-ux2-20261220/A1/repair1/A1-7a3d4ac.md`、`D:/Project/scratch/Body-ux2-20261220/A1/repair1/interrupted/A1-de7c737.md`。原首审见 `D:/Project/scratch/Body-ux2-20261220/review-A1/REVIEW.md`。

## 尚存边界

只验证了 Web、模拟内存存储与原生资源导出。未验真机、真实存储断电、覆盖安装、系统强停、原生前后台、分享或原生存储的实际调用顺序。持续不可读写或凭据受损时可能暂不能完成清理。无索引且无凭据的历史残片、无法证明归属的并发暂存保留，不伪造缺失资料。本地核对无法认证由外部同时改写的两份记录。未合入 main、推送、安装或发布。
