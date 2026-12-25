# Body 第四轮全面体验改造交接单（视觉降噪 · 原生动效与导航 · 微步进建档 · 组件治理 · 三合一拍照扫码记餐）

2026-12-25 · 正式工程交接单。经用户明确指定：**本次任务从方案设计到全部四波次代码实现与验证，全程由 Gemini 独立完成**。

## 一、背景、基线与用户已确认决策

- **主控与实施执行者**：Antigravity / Gemini「[实施] 界面动效组件与拍照改造」（Orca 会话 `7f05751c-3a1d-4fe3-9fb9-f47c873944db`）。
- **最初基线**：`c538c6f`（`main` / `v0.3.0-preview.7`，单测 164/164 + Web 278/278 通过）。
- **开发集成工作分支**：`feature/body-v04-ux`（单写者开发，保持 `main` 基线干净）。
- **产品阶段与验收深度**：`开发初期 / 迭代期`，主力目标手机端（Android / iOS 原生）兼顾本机 Web 预览与自动化回归。严守真实用户主路径、危险信号拦截、隐私隔离、采集前明确同意与不误删底线。
- **用户已拍板的核心取舍（Design Interview 结论）**：
  1. **动效与触觉反馈**：引入 Expo SDK 51 官方兼容的 `react-native-reanimated`、`react-native-gesture-handler` 与 `expo-haptics`；开启轻量触觉反馈（解封 `app.json` 的 `android.permission.VIBRATE` 普通权限，静音与系统减少动态 `useReducedMotion` 自动降级）。
  2. **建档与日常编辑分流**：首次建档与添加家人走 **7 步「一屏一焦点」水平滑入动效向导**（向前兼容旧版 5 步未完草稿与 `skipped` 标记）；已建档成员在「我的」编辑档案走**「分组概览清单」点哪改哪单抽屉快改**。
  3. **三合一快速拍照记餐**：同时支持 ① **拍饭菜照片 AI 识菜**（本机可选配置 Gemini Vision / 兼容 OpenAI 视觉接口 Key，端侧缩放 ≤1024px 且剥离 EXIF 后按次请求，支持一图多菜拆分 + 本地 USDA 匹配 + 过敏忌口标红）；② **扫超市包装条形码**（`expo-camera` 扫码 + 本地高频条码库 / OpenFoodFacts 开放库查询 + 自建条码记忆，免 AI Key 开箱即用）；③ **拍包装背面「营养成分表」自动读数**（免大模型快速提取能量 `kJ/kcal` 与三大营养素，附完整离线测试桩供自动化测试验证）。

## 二、四波次实施范围与技术要求

### Wave 1：底层动效引擎、设计系统令牌库与导航返回/滚动修复
1. 安装 Expo SDK 51 兼容依赖：`react-native-reanimated`、`react-native-gesture-handler`、`expo-haptics`、`expo-image-picker`、`expo-camera`、`expo-image-manipulator`。
2. 建立 `src/theme/` 单一设计令牌源（`colors`、`typography` 6 级字阶、`spacing` 4pt 网格、`radius` 5 级同心圆角、`motion` 曲线与弹簧）及 `src/components/ui/` 标准组件库（`AppText`、`BottomSheet`、`SegmentedControl`、`ChoiceChips`、`Collapsible`、`InfoTip`、`NumberStepper`、`AnimatedProgressBar`、`StatusBanner`），通过 `src/ui.tsx` 兼容导出。
3. 修复 `src/navigation/TabHost.tsx` 与 `src/navigation/AppNavigator.tsx`：
   - 废除每次 `open()` 因 `page.revision` 递增触发的整棵页面组件树卸载重挂载与滚动位置强制清零（`y = 0`），保留各页真实滚动锚点（仅重复点击当前底栏 Tab 或跨日重置时回顶）；
   - 增加 `returnTo` 来源感知返回栈：从「今日」点击「记餐 / 开始训练 / 饮食详情」跳入目标子页后，点左上角返回、系统返回或完成记餐保存，精准退回来源页及原滚动高度。
4. 新增 `scripts/check-design-tokens.cjs` 并接入 `npm run check`，自动审计设计令牌一致性。

### Wave 2：全站视觉降噪与五大主页面一致性换装
1. 落实 6 级字阶对比，大幅收拢全仓冗余常驻 `<Hint>` 说明小字，将非关键数据源、公式解释与常规免责声明收进 `InfoTip`（`ⓘ` 气泡抽屉）与「我的」，砍除每页底部重复免责尾注。
2. 整合 `TodayScreen.tsx` 重复报数的营养区域，首屏清晰呈现训练主操作与记餐/拍照主操作。
3. 统一「今日 / 训练 / 跟练 / 饮食 / 身体 / 我的」所有分段器、胶囊选项、折叠箭头旋转动效、进度条与同心圆角；危险信号、疼痛停练、过敏冲突与未保存警告使用高对比语义提示保持常驻可见。

### Wave 3：七步微向导建档、分组快改面板与极速记录抽屉
1. `src/screens/onboarding/*` 升级为 7 步「一屏一焦点」方向感知滑入向导，配备 `NumberStepper` 交互式微调器与大尺寸选择卡；保留同意前零输入框挂载与零写入保护，兼容旧 5 步草稿续填与 `skipped` 业务语义。
2. 为已建档成员提供分组档案概览与单抽屉秒改能力（保留恢复期受限部位保护锁与 `profileReceipt` 回执）。
3. 升级「今日 / 身体 → 记体重」为单焦点步进底部抽屉（快捷日期胶囊替代 8 位数字手输，围度可按需展开），升级 `PortionSheet` 份量快捷微调抽屉。

### Wave 4：三合一快速拍照扫码记餐与全量回归验收
1. 解封 `app.json` 中 `CAMERA` 与 `VIBRATE` 权限并配置相机用途说明；同步更新 `ProfileScreen.tsx` 系统权限与隐私说明，提供视觉 AI 配置（本机独立存储、不随档案 JSON 导出泄露、可一键清除）。
2. 新建 `src/food/photo/*` 实现「拍饭菜 AI 识菜 + 扫包装条形码 + 拍营养成分表读数」三合一底部抽屉：
   - 首次触发前展示清晰用途与隐私告知，取得同意后才调用相机/选图或外部接口；
   - 端侧压缩至 ≤1024px 并剥离 EXIF；
   - 识别结果自动匹配本地 USDA 词条并运行 `conflict()` 过敏/素食校验，支持多菜勾选、克数步进微调后一键批量记入目标餐次；
   - 内置离线模拟识别桩与营养表解析单测/Web E2E 测试。

## 三、受保护红线与必过验证门槛

- **严守红线**：`src/utils/safety.ts` 医疗安全阈值与拦截逻辑不弱化；`src/utils/calculations.ts` 核心营养与 BMI 公式不变；多成员存储分片协议 `src/store/local.ts` 与旧档迁移完全兼容；示例档案与个人档案严格隔离；测试只用虚构资料。
- **必过验证命令**：
  1. `npm.cmd run check`（含版本检查、TypeScript 类型检查、设计令牌审计与全部 Node 单元测试）
  2. `npm.cmd run build:web` 与 `npm.cmd run test:web`（独立端口 Playwright 全量回归）
  3. `npx.cmd --no-install expo export -p android -p ios`（双端原生 Bundle 导出核验）
