# A1 只删已明确列出的资料 · 独立复核

2026-12-20，**PASS_WITH_DEBT**。原审核窗「[审核] A1 暂停与恢复全量冷审」`d76b9f2d-3d9d-4b4c-8b30-1348d4f4985e`，首次返修复核 `ctx_37ecf7e050ae`。仅适用于本地 A1，不授权合入、发布或装机。

上轮同一成员另一页打卡后，早开页反复暂停失败，排除升级阻塞后立即刷新也会丢掉暂停。本轮两条路径均已核销。未发现已提交的暂停被旧页或临时项解除、删除范围扩大或新增 P0。

**P2 · 暂停失败提示随刷新消失。** `src/store/family.ts:199` 拒绝受阻的升级，`body.ts:430–434` 结束在途操作并提示重试，`ProfileScreen.tsx` 的未确认提示只留在原页。此时直接离开，重开仍可打卡。离页前页面含提示，不能证明用户来得及看见。已确认的阻塞样本均有额外读连接未按升级通知关闭，原页解除阻塞后显式重试可正常保存。另有缺少离页事件的失败，原因未定，详见下表。这些失败均保留，未作豁免或计为暂停成功。

## 范围与依据

- [原单 A1 第 1–5 条](../HANDOFF.md) 和[暂停与恢复约定](PAUSE_RECOVERY.md)。基线 `1e2d9741fab6fd3d6c23ade133c344c7a7ac4c9f`，共同交接 `0f08d2f99f1ef19a9841c00c6dc8c5424f4b80ae`，原单对象 `3a5f9e61945f4b16f65a8ceeff48ed7d54f10b82` 不变。
- 上次冷审 `1526732cd8d1b3350205a0611d53d1feca4a9bd5`，登记 `13332f9`。**请核认实施期用户确认变更**，`msg_59d12b50c340` 选择修复双窗 P0，不豁免。沿用此前两项暂停修复决定 `msg_ded966a3ff1e`。主控 `3d1713e` 限定纯隐私合并和同标签暂停交接。持久格式和授权范围未变。
- 交审 `1b9e9a2656b79f1f6bd2e2e59d07742e3ae5c1bb`，树 `2c4ea8c0d043d37dbcda5b6deb89c8db8b7e8dc5`。应用和测试与集成 `3119633d4352d0529038e87e15c3c9b90e5f6754`、子区 `27c311505347953a859587cff2db77bf6cbd122f` 完全一致。独立导出 6 份补丁，逐份与集成清单相符。全量 22 文件 +4830/-153，SHA-256 为 `43BCBA17020C89CB06D2DDBD3A38416FCF91B09ECAA97C903BAFC125BA14613F`。应用及测试 13 文件 +4399/-145，相对上次 5 文件 +491/-8，含 464 行新增测试。
- `concurrent.ts:101–104` 在冲突检查后只对纯隐私请求沿用最新数据和草稿引用。`reload.ts:39–69` 只允许限制意图绑定离页时同一成员、同一隐私版本的有效普通头。重开仍检查导航、世代、版本和完整数据，不能由此启用或取得删除权。`local.ts` 仅导出原版本格式校验。已核对新增 `member-peer.test.cjs` 和 28 项双窗 Web 回归。

## 双窗复核

两页打开甲或乙，一页保存饮水，另一页关闭「使用本机健康档案」。核对头、引用片、无关键、家人原值、协调世代与版本、临时项、重新打开和真实写入。每项用新建的无头 Chrome 上下文和虚构数据。

| 场景 | 独立实测 |
| --- | --- |
| 无故障原页 | 原 trace 等候 4/4 首次成功。只写最新头，没有再暂存体重。原 check-peer 要求三次失败，实际一次成功，保留退出 1。 |
| 主动响应升级 | 原 closing 两轮 8/8。早开与晚开各 4 次，甲的 Web Locks 开关均覆盖。comparison 的响应组及连续两次打卡组各 8/8，覆盖甲乙及开关。重载只传空差量、限制位和身份版本信息。 |
| 仓库双窗 | 全量中的 28 项及另外两轮 56/56 通过。复核 107 和 214 份状态。拒写与真实升级阻塞各 12 次，明确重试后成功。已存草稿保留，失败草稿未回放。切人、同 ID 重建、跨隐私版本的旧交接均无效。暂停后打卡入口消失，明确启用后可保存拉伸，重开仍保留饮水。 |
| 原探针 | peer 5/6、trace 5/12、readonly 9/12。peer 1 份早开、trace 3 份早开和 4 份晚开未持久暂停且缺离页事件，其中 6 份早取样已提示未确认，2 份仍提示尚未保存。8 份均能重开实写，原因未定。readonly 另 3 份有真实阻塞。 |
| 加监听及对照 | 同名脚本分三个平级目录运行。加监听 4/12 及 18/24，共 14 次失败均见 versionchange → blocked → pagehide，有未确认提示，无交接。comparison 分类断言 24/24，实际首次暂停 17/24，7 次阻塞失败另开再暂停成功。四批含原 trace 共 72 份，44 份持久暂停、21 份阻塞失败、7 份原因未定。 |
| 本窗补测 | 不加读连接的双页立即刷新 8/8。额外读连接造成升级阻塞后等待读取结束，原页重试 8/8。仅观察读连接的立即刷新组 3/8，另 5 次阻塞，重开可写。三页组 8 份已暂停，探针仍在原位置找开关而失败。保留首次 19/32。按真实页面先核对「今日」暂停提示再回隐私页，8/8 通过。 |

独立 `readback.cjs` 逐份核对上述探针和补测合计 138 份原始现场。36 份启动前已提交，57 份交接完成，8 份明确重试后完成，29 份阻塞且未保存，8 份无离页事件且未保存。统计含对照与重复，不能推算用户发生率。原样失败与分类判断分别留证。未用监听版推定缺失事件。集成者另测的 2 份和子区 3 份缺事件记录仍未归因。

## 从最初基线防回退

- 第 1–2 条。仅旧档回填时底层与界面均拒绝按草稿删除。独立草稿取消或删除、知情核对、纯草稿和重开已验证。72 个草稿故障样本保留原件及无关内容，结果未知时提示核对。
- 第 3–5 条。迁移头丢应答、正式首人拒删、甲乙与末人、过期写入、删除中断、旧体重拒清与恢复后实际删除通过。删除中断 244、恢复再中断 164、替换中断 250，浏览器故障 20/20，忙时替换与删除后另开各 22/22，保护 5/5、早刷新及重试 8/8。核对另开两次、引用片、独立确认和剩余键。
- 排队训练 12/12、删除交接 8/8、并发 32/32、错时 60/60（53 删、7 存）、重载前 21/21（16 删、5 存，删除均见新世代且无额外升级）、边界 12/12。
- 体重改为 68.5 kg 后一次拒清、后续暂停或饮水及重新启用均核销。second-action 10/12，2 次读队列先结束，未命中撤权。confirm-action 10/10，active-owner 4/4 真正交权。原 pause 两轮 2/8，6 次在提示尚未保存时要求磁盘已暂停。8 次刷新后均已暂停，首次明确启用及再次重开成功。原 audit-pause 和 timing 本轮均通过，核对 26 份现场及 15 次启用。完成提示对照 8/8，双窗中止恢复 4/4，integrator 核对 24 份，audit-recovery 另核对 31 份。

## 独立执行和复验

证据根目录为 `D:/Project/scratch/Body-ux2-20261220/review-A1/peer-1b9e9a2/d76b9f2d`。见 `versions.txt`、`status.txt`、`native.csv`、`18255.log` 至 `18260.log`、`readback.json`、`check-comparison.txt` 和各脚本同名日志。核对集成方 manifest 的 75 份脚本及 separation 的 50 份源文件与副本。独立构建 Web 入口 SHA-256 为 `028E7A8E5A04334A80CEDB2B002730831F518707C54E3F535A77BF9662848F2F`。类型和单测 159/159、Web 233/233、双端各一个非空 Hermes 包及 8 个资源通过。

在交审树根目录使用 Node 24.14.0、npm 11.11.1 和本机无头 Chrome。复跑用新的 D 盘空目录 `$d`，仅按相对路径复制本证据目录的 cjs 脚本，保留平级 original、listening-first、instrumented。使用独立空闲端口，勿回写已有证据。

```powershell
$env:CI='1'
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:npm_config_offline='true'
$env:NODE_PATH="$PWD/node_modules"
$env:BODY_DIAG_BASE='no'
$env:BODY_WEB_PORT='18255'
npm.cmd run check
npm.cmd run build:web
npm.cmd run test:web -- --workers=3 --reporter=list --output="$d/web-suite"
npx.cmd --no-install expo export -p android -p ios --output-dir "$d/native" --max-workers 2
npm.cmd run test:web -- tests/member-recovery.spec.cjs --grep '双窗暂停' --workers=3 --fully-parallel --repeat-each=2 --reporter=list --output="$d/focused"
node "$d/check-repository.cjs" web-suite 1
node "$d/check-repository.cjs" focused 2
```

其余参数见端口日志和[集成实测](REPAIR_FIVE.md)。原脚本按端口日志换根，含空格及管道的 grep 值需整体加引号。训练排队日志需按原检查脚本约定复制到新证据目录下的 `training-probe/pending-read.txt`。原 trace 与监听版必须隔离。补测如下，保留非零退出，最后两条核验须待各组完成后再跑。

```powershell
$env:BODY_WEB_PORT='18260'
npm.cmd run test:web -- --config="$d/listening-first/trace.config.cjs" --workers=1 --reporter=list --output="$d/listening-first/trace"
$env:BODY_WEB_PORT='18261'
npm.cmd run test:web -- --config="$d/independent/extra.config.cjs" --workers=1 --repeat-each=2 --reporter=list --output="$d/independent/run"
$env:BODY_WEB_PORT='18262'
npm.cmd run test:web -- --config="$d/independent/observer.config.cjs" --grep real-tabs --workers=1 --repeat-each=2 --reporter=list --output="$d/independent/observer"
node "$d/check-comparison.cjs"
node "$d/readback.cjs"
```

未验其他浏览器、真实断电与磁盘损坏、真机旧档、原生前后台、强停、覆盖安装、系统分享和云测。未启动 B3、C1 或后续事项。写权交回原主控，方案窗由用户手动接续。
