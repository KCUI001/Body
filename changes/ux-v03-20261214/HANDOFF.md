# Body v0.3 第一包：止卡提速、首页锚定切换、极简首启与视觉减字整改交接单

> **状态**：正式交接（受保护原单，实施窗与审核窗均不得改动本文件）  
> **签署日期**：2026-12-14  
> **方案主控**：Antigravity（Gemini 4 Neon，`[方案] 全面体检与体验优化规划`，会话 `7964da48-decd-4c6c-ac08-7818ebf90ba3`）  
> **最初基线**：`903a16f05f382606b08393aeabf72df6d40406bf`（`main` / `feature/body-daily`，`v0.2.1-preview.4` 之后的稳定基线）  
> **详细工程论证参考**：`C:/Users/hjbqin2/AppData/Roaming/orca/chat-scratch/f452c44298a693d949645668e70c55da/body-rectification-plan.md`

---

## 一、用户已拍板决定与交付范围

用户已于 2026-12-14 明确批复「全按推荐实施」：
1. **第一包范围（本单覆盖）**：波次 **A0–A2 → B1–B2 → C1–C2 → D → F**，聚焦体验止血、架构止卡、5 页保活、回归 v0.1.0 极简首启、无损「预览首次打开样式」测试按钮、新品牌图标（薄荷底微笑波弟）+ 8 款原创手绘卡通头像、首页左上角参考图同款深色锚定下拉切换、全站瘦身减字与原生驱动动效升级，完成双工作区验证与 Android 覆盖升级新包（`0.3.0-preview.5`，构建号 `5`）。
2. **第二包边界（本单明确不做，留待后续独立交接）**：跟练 `−/+` 步进器、跨课沿用上次重量、一次性 15 分钟精简练、提前结束原因分流（已定规则：短练与「临时有事」只记录实际完成并中断连续比较，疲劳按规则，疼痛始终立即停练）、动作库/食物库扩充、昨日同餐照旧、独立月分片饮水计量、趋势连续拖读。
3. **强制不可破底线**：
   - 保留 `expo ~51.0.0`、包名 `com.body.app`、`allowBackup: false`、原预览签名及 `app.json` 既有 `blockedPermissions`（含 `VIBRATE`，本包不引入 Reanimated 3 / RNGH / `expo-haptics`）；
   - 严守采集前明确说明与同意、示例与个人数据隔离、危险信号拦截、疼痛停练、受限动作过滤、过敏提示、本地日历归档、本机保存/暂停/导出/单人删除与旧档 v2/v3 无损兼容；
   - 不改任何训练/营养计算公式、安全阈值或 `src/utils/safety.ts` 规则；
   - 不合入 `main`、不推送远端、不发布 GitHub Release、不云测、不外发个人数据；不提交安装包、签名、凭据、`output/` 与脏文件。

---

## 二、父区、集成区与并行子工作区规划

- **项目根区（主控保留，不动）**：`f0e3001c-ed56-4ad1-a00b-d054c3fcfb50::C:/Project/agent/Body`（`main`，含未提交 `AGENTS.md` 与 `output/`，严禁触碰）
- **唯一集成工作区（单写者）**：`f0e3001c-ed56-4ad1-a00b-d054c3fcfb50::C:/Users/hjbqin2/orca/workspaces/Body/body-daily-v03`，分支 `feature/body-daily`，`parentWorktreeId = f0e3001c-ed56-4ad1-a00b-d054c3fcfb50::C:/Project/agent/Body`。
- **并行子工作区纪律**：每条新线从当前波次在 `feature/body-daily` 固定的同一 SHA 出发，挂在集成工作区 `body-daily-v03` 下，使用独立目录与 `fix/*` / `feature/*` 分支；开工前必须用 `orca worktree show --json` 核验 `parentWorktreeId`、目录、分支与 `HEAD`。子区只提交本线白名单改动与验证回执并交权，由集成者在 `body-daily-v03` 单写者串行合入与回归。

---

## 三、分波实施边界、模型建议与及时独审节点

### 波次 1（并行，零文件冲突）
1. **A0 `fix/body-perf-baseline`** · 建议模型 `GPT-6.3 Astra · low`
   - **允许改动**：`playwright.config.cjs`（支持环境变量 `BODY_WEB_PORT` 统一配置三处端口与 URL，避免并行子区抢占 18084，默认仍 18084）、新增性能采样脚本/夹具（如 `scripts/perf-baseline.cjs` 或 `tests/perf-baseline.spec.cjs`，仅虚构样本：空档与 5 人×365 日日志，统计冷启、连续 30 字输入、5 页轮换 20 圈的帧与耗时指标，严禁记录真实个人内容）。
   - **目标**：产出 A1 前的量化基线数据并让并行 Playwright 端口可控。
2. **A1 `fix/body-render-scope`** · 建议模型 `GPT-6.3 Astra · medium`
   - **允许改动**：`App.tsx`、`src/navigation/{AppNavigator,FirstSetup,MemberPicker}.tsx`、`src/screens/{TodayScreen,SetupScreen,WelcomeScreen,ProfileScreen}.tsx`、`src/training/{TrainingScreen,SessionScreen}.tsx`、`src/metrics/BodyScreen.tsx`、`src/components/Coach.tsx`、`src/food/PortionSheet.tsx`、删除已确认无引用的 `assets/{avatar,run,rest}.jpg`（保留 `assets/meals.jpg`）及对应单测（如新增 `Week` 缓存测试）。
   - **目标**：① 28 处全量 `useBody()` 全部拆为原子 selector（或浅比较必要切片），不改外部交互语义与存储写时序；② `TodayScreen` 的 `Week` 按 `(weekStart, profile, training)` 缓存 7 天摘要（同周切选中日或打习惯卡新增 `getSession` 0 次，改限制立即失效）；③ `AppNavigator` 与 `FirstSetup` 的 `BackHandler`/Web `Escape` 监听改为稳定 ref + 焦点依赖，保留 IME、`defaultPrevented`、`confirm` 与 `switching` 判断；④ `App.tsx` 立即挂载 `AppNavigator` 并行加载 `Manrope` 字体（就绪前按系统字体渲染、不闪现示例/欢迎页、不丢 Web 字体预载）。
   - **边界**：本线**不改** `src/store/`、**不改** `src/ui.tsx` 视觉样式、**不改**导航结构。

### 波次 2（波次 1 合入 `feature/body-daily` 并跑通基线对照后，3 线并行、零文件冲突）
3. **A2 `fix/body-draft-queue`** · 建议模型 `GPT-6.3 Astra · xhigh` · **【高风险：完成后立即独立首审】**
   - **允许改动**：`src/store/{body,family,local,concurrent,reload}.ts`、`src/screens/SetupScreen.tsx`（仅文本输入接线 `editDraftText`）、`tests/family-storage.test.cjs`、`tests/family-integrity.spec.cjs`、新增写队列单测。
   - **目标**：严格**平台分流**——**Web 保持当前事件即时写**（绝不对 Web 加定时防抖，保护无 `data` 新草稿的立即刷新与 `handover` 契约）；**原生端**为称呼、年龄/身高/体重与过敏文本提供 `editDraftText(field, raw)` 在途合并（队列在途时仅保留同会话最新待写文本快照，空闲立即写；在失焦、上/下一步、跳过、返回、完成、导出、退出编辑、`AppState` 切后台、暂停、换人前强制冻结并 drain）；严格保留 IndexedDB mutex、Web Locks/进程锁、全头校验、暂停 `privacyRevision` 撤销与风险即时原子停练。
4. **B1 `feature/body-tab-state`** · 建议模型 `GPT-6.3 Astra · high`
   - **允许改动**：`src/navigation/AppNavigator.tsx`、新增 `src/navigation/TabHost.tsx`、新增 `tests/tab-state.spec.cjs` 与 `tests/p0-rollover.spec.cjs` 扩展。
   - **目标**：在 `MemberSession key={sessionKey}` 下实现 5 个一级 Tab 懒挂载保活，各页独立记忆滚动位置与日期（普通切 Tab 不强行回顶或重置今天；重复点击当前 Tab 回顶；显式跨页跳转如今日→记晚餐/开始训练才定向指定日期）；隐藏层设 `display: 'none'`、`pointerEvents="none"`、Web `inert`、原生 `accessibilityElementsHidden` 与 `no-hide-descendants`，隐藏期暂停计时轮询与非必需订阅；切人/删除/新增/取消/示例转个人（`demo → personal` 或 `activeId` 变化）必须彻底重建 `TabHost`；保留跨午夜同步、暂停与危险停练即时接管。
5. **C1 `feature/body-brand-motion`** · 建议模型 `GPT-6.3 Astra · medium`
   - **允许改动**：`assets/icon.png`、`assets/adaptive-foreground.png`、`assets/favicon.png`、`app.json`（仅改 `primaryColor`、`splash.backgroundColor`、`icon`、`adaptiveIcon`、`web.favicon`，**严禁改包名、构建号、权限与封禁清单**）、`src/components/{Brand,Motion,Dialog,OriginPage}.tsx`、`src/ui.tsx`、`tests/motion.spec.cjs`、`tests/assets.test.cjs`。
   - **目标**：① 落盘用户定稿的「薄荷底微笑波弟」品牌图标套件（1024 不透明 `icon.png`、透明安全圆 `adaptive-foreground.png`、简化 `favicon.png` 与同源 `Brand.tsx` SVG）；② 扩展 `ui.tsx` 语义令牌、轻层次阴影（外阴影壳与内裁剪层分离）、同心圆角与 `tabular-nums`；③ `Tap` 去掉默认黑蒙层与 `StyleSheet.flatten`，主按钮与图标按压 `scale(0.96)`（80ms 入 / 140ms 出，长行与危险确认仅变色，保持 ≥44dp 触控与 `active.current` 语义）；④ `Dialog` 统一 `Easing.bezier(0.23, 1, 0.32, 1)`（180ms 入 / 130ms 出，保留 `leaving` 锁与先 commit 后退场）；⑤ `OriginPage` 去掉反向缩放与动态圆角，改为干脆 `12dp` 上滑 + 淡入（180ms/130ms），保留透明栈、焦点返还、Esc/返回与减动模式。

### 波次 3（波次 2 合入 `feature/body-daily` 且 A2 独立过审后，2 线串行/隔离推进）
6. **B2 `feature/body-first-preview`** · 建议模型 `GPT-6.3 Astra · high` · **【高风险：合并 B1+B2 完成后立即独立首审】**
   - **允许改动**：`src/screens/{WelcomeScreen,SetupScreen,ProfileScreen}.tsx`、拆分纯视图与纯 reducer（如 `src/screens/onboarding/{WelcomeView,SetupSteps,ConsentBlock,reducer,PreviewHost}.tsx`）、`src/store/defaults.ts`（纯函数版 `defaultProfile`/`draftFor`）、新增 `tests/first-preview.spec.cjs` 及同步受影响首启断言测试。
   - **目标**：① 欢迎页回归 v0.1.0 居中单焦点构图（新图标 + `Body 波弟` + 短标语 + 主按钮「开始建档」+ 轻文字「先看示例」+ 底部「仅存本机 · 查看说明」）；② 点「开始建档」直达第 1/5 步页头与精简同意摘要，**未点「同意并继续」前绝不挂载任何输入框、跳过按钮或头像选择器**，点击后原地展开表单，完整说明折叠在「查看详情」弹窗内，保留旧档/草稿/家人单独同意逻辑；③ 在「我的」页底部增加「预览首次打开样式」按钮，在独立全屏 `PreviewHost` Modal 中运行纯内存 reducer（**静态禁止 import 生产 store/storage/export/sharing/真实导航**），顶栏固定「预览模式 · 仅用虚构资料 · 退出」，写 `tests/first-preview.spec.cjs` 挂载 storage/IDB/导出写入 spy 验证 10 轮操作真实存储零改动。
7. **C2 `feature/body-member-menu`** · 建议模型 `GPT-6.3 Astra · high` · **【高风险：完成后立即独立首审】**
   - **允许改动**：新增 `src/components/Avatars.tsx`（8 款原创轻量手绘 SVG 头像白名单，id 如 `mint-01`..`aqua-08`，无外部 URL/base64/拍照权限）、`src/types.ts`（`Profile.avatarId?: string`）、`src/store/{body,family,local}.ts`（兼容读取/透传可选 `avatarId`，不改 v3 格式、不批量改写旧档）、`src/navigation/{AppNavigator,MemberPicker}.tsx`、`src/screens/SetupScreen.tsx`（同意后称呼旁可选头像，不增加步骤）、新增 `tests/member-popover.spec.cjs` 及更新原跨页找头像的测试用例。
   - **目标**：① **仅在「今日」一级页左上角**展示「44dp 手绘头像 + 昵称 ▼ + 青绿胶囊（`主用户`/`家人`/`示例体验`）」，其余 4 个 Tab 与宽屏侧栏移除重复头像（操作/导出/删除确认仍标明当前成员名称防误操作）；② 点击收键盘后在头像正下方锚定展开深炭色 `#1E2229` 圆角 Popover（安全区边界夹紧、320px/200% 大字号不溢出、左上锚点补偿缩放 180ms/120ms、键盘 Esc/Tab 移焦与读屏支持）；③ 修复 `PLAN.md` 既有 P2 跨页暂停切换提示（引导未保存之外的场景刷新/重开后重试，绝不自动重载）。

### 波次 4（波次 3 合入且高风险独审均通过后）
8. **D `feature/body-page-polish`** · 建议模型 `GPT-6.2 Sol · medium` · **【C1+D 体验批次完成后发起全量集成独立首审】**
   - **允许改动**：`src/screens/{TodayScreen,ProfileScreen}.tsx`、`src/training/{TrainingScreen,SessionScreen}.tsx`、`src/food/FoodScreen.tsx`、`src/metrics/BodyScreen.tsx`、`src/components/Coach.tsx` 与对应文案/布局测试。
   - **目标**：按整改方案第 6 节逐页减字瘦身、建立清爽视觉层次（浅色训练主卡 + 紧凑营养卡 + 快捷记录直达入口；训练页去重“档案/安排”；跟练拆“怎么做/常见错误”；饮食去双套重复数字；我的页去掉“均未接入”占位并规整版本与预览/删除分区；保留全部安全、风险、未保存与跨日警示不折叠）。

### 波次 5（双工作区最终验收与离线打包）
9. **F `verify/body-ui` & `verify/body-android`** · 建议模型 `GPT-6.2 Sol · low`（异常排障 `GPT-6.3 Astra · high`）
   - 在 `feature/body-daily` 递增版本号为 `0.3.0`（构建号 Android `5` / iOS `"5"`，同步 `app.json`、`package.json` 与 `package-lock.json`），固定候选 SHA 后在两个干净验证工作区用 `git merge --ff-only` 对齐同一 SHA：
     - `verify/body-ui`：`npm ci` → `npm run check` → `npm run build:web` → `npm run test:web` + A0 性能前后实测对照；
     - `verify/body-android`：`npm ci` → `npm run check` → `npx expo export -p android -p ios` → `BODY_OFFLINE=1 npm run build:apk -- "C:/Project/agent/Body/release/Body-0.2.1-preview.4-b449f09c1255.apk"` → `npm run verify:upgrade`（校验构建 2、3、4 升至构建 5 的签名/包名/递增与 manifest 权限零增量）。

---

## 四、独立审核依据（必查项与防偷懒边界）

独立审核窗（每次高风险节点与最终总审均新开 Codex 会话，核查期严格只读）必须从最初基线 `903a16f05f382606b08393aeabf72df6d40406bf` 起逐文件核对完整差异与真实实测证据，重点反查：
1. **未同意写入防线**：同意前 DOM/组件树中称呼等输入数为 0，存储零写入，返回不留草稿；
2. **无损预览绝对隔离**：`PreviewHost` 静态无生产 store/storage/export 依赖，storage/IDB spy 证实 10 轮操作后真实档案字节级不变；
3. **写队列与并发零回退**：Web 端 `tests/family-integrity.spec.cjs` 有/无 Web Locks 全量通过，无新增 `sleep`/`blur` 掩盖竞态；原生在途合并与暂停/换人/风险原子性单测全绿；
4. **保活安全接管**：隐藏 Tab 无法被键盘/读屏触发，换人、删人、示例转个人彻底清空旧缓存，跨午夜/暂停/风险即时接管无残留弹层；
5. **头像与多成员隔离**：`avatarId` 仅允许静态白名单，旧 v2/v3 档案无损读取，仅首页一级页显示头像切换器，320/390/768/1440 与 200% 大字号不错位；
6. **Android 覆盖升级与权限红线**：包名 `com.body.app`、签名证书一致、构建号递增、权限清单零增量、`HANDOFF.md` 一字未改。

---

## 五、回退与授权边界

- 每波合入 `feature/body-daily` 前均留独立节点，任一高风险波次出现不可收敛回归可按 `git revert` 逆序撤回并保留兼容读取。
- 仅在双区全绿且独立审核通过（`PASS` / `PASS_WITH_DEBT`）后，向用户汇报并请示是否合入 `main`、打标签、推送及真机覆盖安装验证。
