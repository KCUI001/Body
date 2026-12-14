# Body v0.3 第一包全量验收

2026-12-14 · **PASS_WITH_DEBT** · 未发现新增 P0。A2、C2 的原阻断均已获批修复并由原审核窗销账。本结论覆盖代码、Web 与本地 APK 静态检查，真机和发布另行授权。

## 交审对象

- 工作区 `body-daily-v03`，分支 `feature/body-daily`，父区 `C:/Project/agent/Body`。已用 Orca 核实工作区、任务和会话，接权时 Git 干净，本轮唯一总审为 `ctx_2ab71deb6604`，会话 `7aec9eab-e696-4851-873f-d3a813158c08`。
- 起点 `903a16f05f382606b08393aeabf72df6d40406bf`，与标签 `v0.2.1-preview.4` 的差异仅为 PLAN。候选 `7b4f44a3e72020d5db25700b15a756082b6d6afc`，交审 `bd443c49d220efad9d3832b0b32ad6208783d0ad`，二者仅差 [验证记录](VERIFICATION.md)。
- `git diff --stat 903a16f..bd443c4` 共 62 文件，新增 5402 行、删除 1366 行。核查跟踪文件和区间提交路径，未见 APK、密钥、凭据或 output 误提交。留档 APK 受 Git 忽略。
- [受保护原单](HANDOFF.md) 在 `2cfe72b`、交审树与本地的 Git blob 均为 `c20ea897a9ec8b1c1148095cc5a539c96e27dcd1`。**全区间 `git diff --check 903a16f..bd443c4` 退出 2**，仅原单第 3–6 行的 Markdown 双空格换行。排除原单及单独检查 `2cfe72b..bd443c4` 均退出 0。保留原文。

## 四轮独立审核

| 范围 | 审核与证据 | 结论 |
| --- | --- | --- |
| A2 | `ctx_0351f9c2af70` 首审发现草稿与暂停连续写失败后，重试夹带未保存编辑。获批修复 `9e8f6d3`，`ctx_635bd3e9c9a1` 复核至 `21e84f3`。重试只写已发布基线和隐私状态，未保存编辑保留。123/123 单测、62/62 有锁与无锁 Web 用例。 | PASS_WITH_DEBT |
| B1+B2 | `ctx_8fb40772132b`，`774f29a..9c3d668`。115/115 单测，Web 初跑 97/98，十轮预览单跑 1/1，五套重跑 38/38，并发 60/60。未发现数据污染。 | PASS_WITH_DEBT |
| C2 | `ctx_99df929c28f7` 首审发现大字号长名末位裁切。获批修复 `f586a42`，`ctx_a5418a930a35` 复核至 `21e84f3`，320×568、200% 同头像长名 01/02 可辨，面板宽 288/288。123/123 单测、29/29 Web。 | PASS_WITH_DEBT |
| 全量 | `ctx_2ab71deb6604`，`903a16f..bd443c4`。核对原审核回执与集成接线，`21e84f3` 后仅升版和验证文档。123/123 单测、26/26 指定回归、独立导出后 141/141，构建 2、3、4 至 5 静态升级通过。 | PASS_WITH_DEBT |

原单要求先通过高风险审核再推进后续波次。实际 B2、D 在部分阻断销账前已经集成，D 后另有 `6500e01` 导航去重。B1 的计时与状态接线也超出原文件清单。已在最终合并版本核实相关交互与回归，未跳过最终门槛。离线打包因缺 AGP 8.2.1 失败，后按 README 取消 BODY_OFFLINE 补齐缓存后成功。以上顺序、范围与构建方式差异提请主控和用户核认。

## 本轮核查与复跑

- A0/A1。端口解析统一驱动服务命令、URL 和 baseURL，默认 18084。采样使用独立 Chrome 上下文、空档与五人各 365 日虚构日志。源码 `git grep -F 'useBody()' -- src` 由 28 到 0，仓库全搜仍有原单和验证文档两处描述。旧三图删除且零引用，保留 meals。周历用周一、profile、training 缓存，同周切日和打卡不重新排课，限制、训练或周次改变重算七日。返回监听按焦点和最新回调工作，首启 Esc 检查输入法、事件消费、确认与切换状态。字体与导航并行，Web 有 Manrope 预载。
- C1。PNG 像素测试核实 1024 不透明图标、1024 透明前景有色像素在半径 300 内、192 favicon。薄荷底笑脸与 Brand SVG 对应。Tap 保留 44 最小触控、按压来源、0.96 缩放和 80/140 ms 时序。Dialog 保留防重入与提交后退场，OriginPage 上移 12、淡入及返焦，二者使用 180/130 ms 与统一缓动，支持减动。
- D。Today 训练/休息无大图，记体重复用 MeasurementEditor，未来日期不开放快记。Training 仅在计划相符时合并行。Session 分列要点和错误，保留疼痛停练及严重信号拦截。Food 保留实际值、目标和过敏提示，省略重复差额。Body 保留测量校验和恢复限制。Profile 明示本机未单独加密、共用可见、清除后果和导出对象。Coach 保留风险优先停练和急症提示。AppNavigator 只去除普通重复续填通知，保留旧档、未保存重试、风险接管及跨日提示。训练、饮食、身体、教练模型和 utils 下计算、安全规则均无差异。
- 已复查同意前零输入与无业务草稿、预览纯内存依赖和十轮存储探针、成员白名单与旧档、隐藏页交互隔离、跨日及暂停接管，未见新增 sleep 或 blur 掩盖并发。首次打开仍可写既有 IDB 互斥标志。
- `npm.cmd run check` 退出 0，`Body v0.3.0-preview.5`，类型检查通过，单测 123/123，无跳过。app.json、package.json、锁文件及根包的基础版本均为 `0.3.0`，Android 5、iOS “5”，预览后缀由脚本生成。Expo `~51.0.0`，包名与六项 blockedPermissions 未变，permissions 为空。
- PowerShell 设置 `$env:BODY_WEB_PORT=18159`，执行 `npm.cmd run test:web -- tests/motion.spec.cjs tests/p0-daily.spec.cjs tests/p0-training.spec.cjs tests/p0-privacy.spec.cjs tests/app.spec.cjs --workers 2`，原有 web-build 26/26，27.5 秒。
- 因现有导出仍显示旧版本，额外设置 `$env:EXPO_OFFLINE=1`，执行 `npx.cmd expo export -p web --output-dir .expo/review-2ab71deb6604 --max-workers 2`，调用 scripts/web-assets.cjs 的 prepareWeb 处理该目录。两个 AppEntry 主脚本逐字符对比仅 Expo 版本 0.2.1 与 0.3.0 不同。用临时配置继承项目设置，指向隔离导出、原 tests 和独立结果目录，同端口执行 `npx.cmd playwright test --config .expo/review-2ab71deb6604/review.config.cjs --workers 4 --reporter=list`，141/141 一次通过，3.4 分钟，临时配置已移除。
- 另以虚构示例实看 320×568、390×844 训练和休息首屏，默认及 DOM 字号与行高翻倍共八种状态。主操作可见，未发现横向裁切。双区原始回执 `ctx_8ecd1616def2`、`ctx_504966e3e827` → `ctx_265f2b438b53` 与候选一致，含 UI 全量 141/141、Android/iOS Hermes 资源导出及 APK 构建。性能取两次原始回执，热切页 P95 101.9 → 29.3 ms，连续输入 P95 35.0 → 30.8 ms，写入 30 → 30 次，冷启中位数 208 → 254 ms。本轮未重跑性能、原生构建或资源导出。

## APK 实测

- `C:/Users/hjbqin2/orca/workspaces/Body/body-daily-v03/release/Body-0.3.0-preview.5-6cf24b7c4443.apk`，Get-Item 与 Get-FileHash 实测 62,920,238 字节，SHA-256 `6cf24b7c44431adbdd39c4a85a98f1cf29c973ab94ccdec65155c84e0d408327`。
- JDK `C:/Users/hjbqin2/.jdk/zulu17.54.21-ca-jdk17.0.13-win_x64`，SDK `C:/Users/hjbqin2/AppData/Local/Android/Sdk`。运行 `npm.cmd run verify:upgrade -- "C:/Project/agent/Body/release/Body-0.2.1-preview.4-b449f09c1255.apk" "release/Body-0.3.0-preview.5-6cf24b7c4443.apk"`，再替换旧包为同目录 `Body-0.2.0-preview.apk`、`Body-0.2.1-preview.3-948b7a86c559.apk`，三次均退出 0。
- 四包均为 `com.body.app`，证书 SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`，新包 versionName 0.3.0、versionCode 5。Build Tools 35.0.0 的 `aapt.exe dump permissions` 对比构建 4 与 5 一致，仅 INTERNET 与 com.body.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION，零增量。`aapt.exe dump xmltree` 核实新包 allowBackup 为 false。

## 保留 P2

1. A2。SetupScreen.tsx 退出触发 flushDraft 未等待完成，utils/export.ts 直接读内存，慢写时导出可能早于落盘。
2. B1+B2。FirstSetup 与 PreviewHost 隐私详情按 Esc 可退出整层。TabHost 同人恢复或跨日保留历史日期但清空表单。first-preview.spec.cjs 曾有一次退出滚动位置 222 → 129，复跑及本轮全量未再现。
3. C2。MemberPicker 从示例进入建档再返回，焦点可能落到 BODY。local.ts 写前仅调用 validate，绕过类型的内部调用可能写入非法 avatarId 并导致重开失败，正常界面无此入口。
4. C1/D。FoodScreen 食物长行等仍沿用默认缩放，危险确认用透明度反馈。ui.tsx 的 Card 未统一拆分阴影外壳和裁剪内层。390 宽双倍字号下热量单位可能拆行，320 宽需下滚看营养，主操作正常。
5. 工程。原单四行尾空格令全区间空白检查非零。集成区既有 web-build 显示 0.2.1，后续本地展示前应按 README 重新构建。冷启动中位数上升，需在真机继续观测。

## 真机与授权

待验 Android/iOS 图标遮罩、系统返回与手势、按压和减动、安全区、200% 字号、软键盘、TalkBack/VoiceOver、保活内存与计时、后台及强杀后的写队列与恢复、原生分享导出。独立测试机含 Mate 80 / 卓易通环境待用虚构档案验证实际覆盖安装、旧档和训练进度。未执行安装、合并、标签、推送、发布或云测。下一步待用户授权决定是否合入 main、打标签、推送及真机覆盖安装。
