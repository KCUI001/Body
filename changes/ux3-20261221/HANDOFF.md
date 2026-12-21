# Body 第二轮优化余项交接单（B1/B2/C2/B4/C3 + D1–D5 + R1）

2026-12-21 · 正式受保护交接单。实施窗与审核窗均不得修改本文件。实施期如经用户确认调整规格，仅由主控登记在 `PLAN.md` 的「实施期用户确认变更」。

## 一、背景、基线与产品阶段

- **方案与集成主控**：由当前 Antigravity 主窗「[梳理] 盘点待完成任务清单」（Orca 会话 `add8be04-3768-4048-bde7-ff4033935b6d`）接管，统一协调余项开发、集成与独立审核。
- **最初基线**：`09081dc7771c54a3de67088a247fdfa69a5c97df`（`main` / `v0.3.0-preview.6`，已合入并验收 A1、B3、C1）。
- **交付范围**：完成 [Body-Next.csv](D:/Project/scratch/Body-check-20261219-f7c58a/Body-Next.csv) 余下 **10 项开发任务**（`B1、B2、C2、B4、C3、D1、D2、D3、D4、D5`）及整批离线回归验证 `R1`。候选试验 `X1`（昨日同餐与跟练加减键）未立项，不纳入本单。
- **产品阶段与验收深度（强制）**：当前处于 **`开发初期 / 迭代期`**，主力目标为手机端（Android / iOS 原生）。只按真实用户主路径、主力平台体验、核心功能正确性与基本安全/隐私底线（不误删未列明资料、不串人、安全拦截生效、不泄密）验收。
- **延后至发布前加固（禁止当前内卷）**：Web 端底层单键故障注入、人为数据库长排队叠加毫秒级强刷、防本地存储伪造重放、非主力平台极端多标签毫秒竞态一律延后至 `发布前加固期`；当前**禁止为此手写新的跨存储协调状态机或跨刷新交接引擎**，审核亦不得以此判 `NEEDS_FIX`，且严禁在 `D:/Project/scratch/` 或 `%TEMP%` 堆叠外部百次故障矩阵脚本绑定验收。有效回归必须直接入库到 `tests/`。

## 二、工作区与分支拓扑

- **项目根区（主控保留，严禁写入）**：`f0e3001c-ed56-4ad1-a00b-d054c3fcfb50::C:/Project/agent/Body`（`main`）
- **唯一集成区（单写者）**：`f0e3001c-ed56-4ad1-a00b-d054c3fcfb50::C:/Users/hjbqin2/orca/workspaces/Body/body-daily-ux3-2`，分支 `feature/body-daily-2`，父区为 Body 根区。
- **并行子区纪律**：每条子线均以本单与 `PLAN.md` 共同提交为起点，在集成区 `body-daily-ux3-2` 下建独立 Orca Git 子工作区与独立分支，开工前核验 `parentWorktreeId`、路径、分支与起始 SHA。子区仅提交本线白名单文件与定向回归结果，交回写入权，不自行送审。

## 三、分两批实施安排与模型选档（标准速度、关闭 Fast、禁用 xhigh）

### 第一批（Wave 1 · 核心隐私、档案写入与跨页性能 — 2 线零冲突并行 → 统一集成 + 及时独立首审）

因为包含永久删除确认（B1）与档案写入保护（B2）高风险项，第一批集成验证完成后立即发起独立首审，通过后再启动第二批。

| 线别 | 覆盖项 | 子区与分支 | 模型与档位 | 选档理由 | 独立 Web 端口 |
| --- | --- | --- | --- | --- | :---: |
| **1A 成员与档案** | B1、B2、C2 | `body-ux3-member` · `fix/body-ux3-member` | `codex` / `gpt-6.3-astra` / `high` | 涉及删除确认撤销、档案 `skipped` 保护与防草稿覆盖 | 18251 |
| **1B 教练与趋势** | B4、C3 | `body-ux3-coach-metrics` · `fix/body-ux3-coach-metrics` | `codex` / `gpt-6.3-astra` / `medium` | 跨页面日期上下文与长历史列表性能优化 | 18252 |

#### 1A 具体要求（B1 + B2 + C2）

- **允许改动白名单**：`src/screens/ProfileScreen.tsx`、`src/screens/SetupScreen.tsx`、`src/screens/onboarding/reducer.tsx`、`src/screens/onboarding/SetupSteps.tsx`（仅保留跳过标记所需最小调整）、`src/store/body.ts`、`src/store/family.ts`（仅成员身份/版本核对，禁止新增跨刷新协调层）、`tests/` 下对应单测与 Web 回归。不改 `TabHost.tsx`（直接复用 `TabActive` 上下文与 `AppState`）、不改 `AppNavigator.tsx`。
- **B1（离开页面就收起删除确认）**：
  1. 在 `ProfileScreen.tsx` 的 `DeleteData` 中监听 `TabActive` 失活、应用切后台（`AppState` 离开 `active`）、成员 `activeId` / `sessionKey` / `demo` / `storedDraft` 变更；任一发生立即收起删除确认（`confirm = false`）、重置错误提示。
  2. 真正提交删除前核对当前成员稳定 ID（及 `sessionKey` / 成员版本），确认不匹配或正在切换时拒绝删除并提示重新核对；连点、取消、返回均不误删。
  3. 保留暂停状态下的合法导出与删除入口；保留最后一人删除回欢迎页、多人只删目标、长名与同名可辨的既有行为。
- **B2（只改称呼或头像，保留原计划）**：
  1. 在 `ProfileScreen.tsx` 为已建档正式成员提供**独立的「修改称呼与头像」快捷编辑弹层/面板**（与「编辑档案」五步流程并列清晰可见），直接修改并仅保存 `name` 与 `avatarId`（沿用现有 `avatarIds` 白名单与 16 字上限），**不得改动 `skipped`、身体数据、目标、限制、课程或营养目标**；支持失败提示与重试，且提交前核对当前成员 ID、同步保护已有未提交草稿（更新已有草稿里的 `name`/`avatarId` 或避免旧草稿覆盖新称呼），暂停/示例/切换中不可用。
  2. 在完整五步编辑（`SetupScreen.tsx` + `onboarding/reducer.tsx`）修改已有正式档案（`!creating`）时：若某一步原本在 `p.skipped` 中，且用户在本次编辑中未修改该步字段，点击「下一步」应**保留该步原有的跳过标记**，避免只为改名一路点下一步就意外清空健康限制跳过标记并改变课程与热量目标；仅当用户在当前步骤明确修改了该步数据（或首次建档）时才清除该步跳过标记，点击「跳过这一步」仍记录跳过。完整改档仍正常校验数值范围与受限部位恢复锁。
- **C2（缩短改名后等新姓名出现的时间）**：
  1. 消除 `SetupScreen.tsx` 完成保存触发 `activate` 清空 `draft` 后，在导航关闭前一帧意外回落渲染第 1 步表单的多余挂载/闪烁。
  2. 分别核对 B2 快捷改称呼/头像与完整五步编辑两条路径的真实耗时与长帧（同一 5 人数据基准下复测对比并记录在交付回执中），确认保存成功后立即可见新姓名、失败可重试、无多余首步挂载，凭复测数据一并闭环 C2。
- **1A 必补测试**：在 `tests/` 补单测和 Playwright Web 回归，覆盖：切页/切后台/换人收起删除确认；暂停态删除仍可用；全跳过、仅跳过健康限制、完整档案、明确重选四组改名对照（核对 `skipped`、课程、营养目标、另一成员与重开持久化）；快捷改称呼/头像成功、取消、同名区分、防旧草稿覆盖与写失败提示。

#### 1B 具体要求（B4 + C3）

- **允许改动白名单**：`src/navigation/AppNavigator.tsx`（仅传递趋势页选中日期与来源上下文给 `Coach`，不改切人/安全/保活逻辑）、`src/components/Coach.tsx`、`src/coach/model.ts`（仅日期/成员提示与依据文案，不改安全拦截规则）、`src/metrics/BodyScreen.tsx`、`src/metrics/model.ts`、`src/food/PortionSheet.tsx`（仅取消回调保留来源与日期，保留 C1 既有提交退场）、`tests/` 下对应单测与 Web 回归。
- **B4（问教练时看得见日期，取消能回原处）**：
  1. `BodyScreen.tsx` 当前趋势选点日期（`day` / `selected?.date`）同步上报给 `AppNavigator.tsx`，在「身体」页打开「问教练」时，使用趋势当前选中的日期（而非硬编码今日），并在 `Coach.tsx` 顶部清晰标示**当前成员（或示例）与所用日期**；查看历史日期时提供便捷的「切回今天」选项，当日无记录时清晰提示。
  2. 从历史日期（如昨日的「今日」或「身体」页）在教练中查询食物并进入 `PortionSheet` 份量确认时，**先不要在打开确认弹窗前把背景页面强切到补记食物库**（或取消时完整恢复来源页与原教练问题）；取消确认不写入任何记录，并返回来源页及原问题状态；确认保存后才写入目标日期和餐次，并明确展示日期、餐次与结果。
  3. 切人或跨日后不沿用上一成员/上一日的教练问题与上下文；现有危险信号拦截照常生效。
- **C3（翻过历史记录后切换趋势仍顺畅）**：
  1. 优化 `BodyScreen.tsx` 测量记录列表：切周期时复用不变的记录行（抽离 `React.memo` 稳定行组件并缓存 `records` 排序列表与 `series` 派生计算），切指标时避免一次性全量重绘上百行（采用合理的分页/窗口展示，例如每页固定条数配「上一页/下一页」或分批加载同时限制单屏渲染窗口，保留首尾行访问、完整历史、日期、单位、编辑入口、返回位置与读屏/减动可访问性，**严禁截断或丢弃历史记录**）。
  2. 在 365 天虚构档案下对比展开 5 / 35 / 155 行切换指标与周期的耗时与长任务，确保 35 行与 155 行稳定提速且 5 行无退化；验证切成员不沿用旧行、导出数据完整。
- **1B 必补测试**：在 `tests/` 补单测和 Playwright Web 回归，覆盖：身体页选昨日打开教练验证依据日期一致、切回今天、无记录日与未来只读日提示；昨日页问食物进入份量确认后取消回到来源页与原问题、确认写入正确餐次和日期；切人隔离；365 天档案切指标/周期数据准确性与翻页编辑。

---

### 第二批（Wave 2 · 全站体验、建档瘦身、小屏大字与动效反馈 — Wave 1 过审后启动）

Wave 1 独审通过（`PASS` / `PASS_WITH_DEBT`）后，基于最新 `feature/body-daily-2` 并行启动 2A、2B，集成后再串行完成 2C（D4+D5）与整批独立审核及 R1 离线验收。

| 线别 | 覆盖项 | 子区与分支 | 模型与档位 | 选档理由 | 独立 Web 端口 |
| --- | --- | --- | --- | --- | :---: |
| **2A 家人与今日** | D1、D3 | `body-ux3-family-today` · `feature/body-ux3-family-today` | `codex` / `gpt-6.2-sol` / `medium` | 页面布局与入口重组，复用 1A 已审逻辑 | 18253 |
| **2B 建档瘦身** | D2 | `body-ux3-onboarding` · `feature/body-ux3-onboarding` | `codex` / `gpt-6.2-sol` / `medium` | 表单折叠与回执文案精简，规则明确 | 18254 |
| **2C 无障碍与动效** | D4、D5 | `body-ux3-a11y-motion` · `feature/body-ux3-a11y-motion` | `codex` / `gpt-6.2-sol` / `medium` | 跨页大字/键盘/触控热区与动效统一收口 | 18255 |

#### 2A 具体要求（D1 + D3）

- **允许改动白名单**：`src/navigation/MemberPicker.tsx`、`src/screens/ProfileScreen.tsx`（家人管理列表入口，复用 B1/B2 逻辑）、`src/screens/TodayScreen.tsx`、`src/screens/ProfileReceiptCard.tsx`、`src/navigation/TabHost.tsx`（仅按需协调跳转），及对应测试。
- **D1（从头像和「我的」都能管理家人）**：抽离复用同一家人列表，在首页左上角头像与「我的 → 家人管理」打开同一列表；当前成员显示「管理」（直达快捷改称呼/头像、完整编辑与带姓名和范围说明的删除确认），其他成员显示「切换」（禁止直接删除非当前成员）；同名用头像与序号区分；示例、暂停、未保存状态均有清晰原因与操作。
- **D3（打开今日，就能记餐或继续训练）**：在 `TodayScreen.tsx` 调整首屏视觉层次，在 320×568 与 390×844 默认字号常规训练日下，首屏同时露出**记这一餐**（按当前本地时段预选餐次且可改，给摘要和直达按钮）与**开始/继续训练**两个主操作，分别两次点击内进入对应流程；休息日、已完成、资料待补、暂停与安全拦截各有准确状态，无目标时不展示虚构目标；保留五底栏、历史补记、回到今天、未来只读、记体重与习惯入口。

#### 2B 具体要求（D2）

- **允许改动白名单**：`src/screens/WelcomeScreen.tsx`、`src/screens/SetupScreen.tsx`、`src/screens/onboarding/*`、`src/screens/profileReceipt.ts`、`src/screens/ProfileReceiptCard.tsx`（若与 2A 并行，2B 仅改 `profileReceipt.ts` 文案，不改 `ProfileReceiptCard.tsx` 组件，保持零冲突），及对应测试。
- **D2（让第一次填写少读说明、少找按钮）**：
  1. 欢迎页保留「开始建档 / 建立我的档案」与「先看示例」，以及已有旧档/草稿时的「继续填写」。
  2. 严守采集前明确说明用途、仅存本机与共用可见并取得同意（未同意前绝不挂载输入框或写入任何业务数据）。
  3. 第 3 步（训练条件页）优先展示每周天数、每次时长、可用器械与训练经验，把仅做记录的「训练场地」收进可展开的「更多设置」；精简冗余说明，使 390×844 默认字号下第 3 步直接可见「下一步」按钮，320×568 与 200% 字号下不遮挡。
  4. 正常保存的 `profileReceipt` 仅展示简洁结论，待补资料/跳过健康限制说清具体影响；危险信号、过敏、错误与未保存提示始终可见。

#### 2C 具体要求（D4 + D5，在 2A+2B 集成后执行）

- **允许改动白名单**：`src/ui.tsx`、`src/components/Motion.tsx`、`src/components/Dialog.tsx`、`src/screens/ProfileScreen.tsx`、`src/training/SessionScreen.tsx`、`src/navigation/MemberPicker.tsx`、`src/navigation/FirstSetup.tsx`、`src/screens/onboarding/PreviewHost.tsx`，及对应测试。
- **D4（大字和键盘打开时也能完成操作）**：补足「使用本机健康档案」开关整行/纵向 ≥44dp 触控范围（同时防止误触切换）；检查 320×568、390×844 与 200% 字号下新建、续填、记餐、记组、换人、危险确认与隐私详情（修顺 `Esc` 不误退整层首启/预览、弹层关闭焦点返回触发控件、关键数字和单位不拆分孤行、疼痛停练与按钮不被遮挡）。
- **D5（点下就有反馈，成功和失败看得清）**：沿用 Expo SDK 51 与现有 `Animated`，不新增动画依赖、震动权限或全局转场；统一按压、处理中、成功与失败的正常动效和减少动效静态反馈（已选底栏在顶部重点不做多余缩放，失败清晰可重试）；确保不引入 C1/C2/C3 性能回退。

---

## 四、受保护范围与工程红线（全程严守）

1. **禁止修改**：本交接单 `changes/ux3-20261221/HANDOFF.md`、既有 `changes/ux2-start-20261220/`、`AGENTS.md`、`package.json`、`package-lock.json`、`app.json`（包名、版本号、构建号、权限与 `blockedPermissions`、`allowBackup: false`）、`eas.json`、签名配置、`src/utils/safety.ts`（医疗阈值与拦截规则）、`src/utils/calculations.ts`（营养/BMI 公式）。
2. **数据与安全红线**：同意前零采集零写入；示例与个人隔离；不误删未列明资料；不串人、不跨日错写；危险信号拦截、疼痛停练、受限动作过滤、过敏提示全部保留；测试只用虚构资料；严禁提交安装包、签名、个人数据、临时日志或 `output/`。
3. **交付与验证门槛**：
   - 子区交付前必须跑通 `npm.cmd run check`、`npm.cmd run build:web` 及本线对应 Playwright 回归（使用指定独立 `BODY_WEB_PORT`），确保工作树干净（仅含本线提交，临时测试输出放 D 盘 scratch 或 `--output` 到临时目录后清理），并回传提交 SHA、改动摘要、命令与结果、未验项与风险。
   - 集成者在 `body-daily-ux3-2` 合入后跑全量 `npm.cmd run check`、`npm.cmd run build:web`、`npm.cmd run test:web`（独立端口）、`npx.cmd --no-install expo export -p android -p ios`，固定候选版本并交权给新开独立 Codex 审核窗。
4. **独立审核依据（Wave 1 与 Wave 2 通用）**：
   - 新开只读 Codex 审核窗（Wave 1 用 `gpt-6.3-astra · medium`，Wave 2 用 `gpt-6.3-astra · medium`，标准速度关闭 Fast）。
   - 从最初基线 `09081dc`（或 Wave 1 过审基线）逐文件核对完整差异、受保护文件、真实用户主路径、数据隔离、安全拦截与入库回归结果；**严格遵循「开发初期 / 迭代期」分级深度**，不构造合成 Web 多标签/底层单键故障矩阵判 `NEEDS_FIX`，不在 scratch 堆叠外置探针脚本；通过后由审核窗仅更新 `PLAN.md` 与 `changes/ux3-20261221/WAVE1_ACCEPTANCE.md`（或 `ACCEPTANCE.md`）并本地提交。
   - 若判 `NEEDS_FIX`，停等用户决定修复或豁免，严禁自动返修。
5. **外部授权边界**：未经用户另行授权，**不合入 `main`、不推送远端、不递增版本号或打包新 APK、不发 GitHub Release、不装机、不云测**。全部离线回归（`R1` 离线部分）完成后向用户汇总交付物与待验真机清单。
