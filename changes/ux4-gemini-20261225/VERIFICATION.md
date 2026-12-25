# Body 第四轮全面体验改造实施与验证记录（ux4-gemini-20261225）

2026-12-25 · 由 Antigravity / Gemini 全程独立完成方案设计、四波次实现与全量自动化回归验证。

## 一、实施范围与对应改动

1. **Wave 1 — 设计令牌库、一致性基础组件、原生动效引擎与导航返回修复**
   - **原生动效与触觉依赖**：安装 Expo SDK 51 官方兼容版本 `react-native-reanimated@~3.10.1`、`react-native-gesture-handler@~2.16.1`、`expo-haptics@~13.0.1`、`expo-camera@~15.0.16`、`expo-image-picker@~15.1.0`、`expo-image-manipulator@~12.0.5`，并在 `App.tsx` 顶层及弹窗内包裹 `GestureHandlerRootView`。
   - **设计令牌单一真源（`src/theme/`）**：新建 `colors.ts`、`typography.ts`（6 级字阶）、`spacing.ts`（4pt 间距网格）、`radius.ts`（5 级同心圆角）、`shadows.ts` 与 `motion.ts`（弹簧与贝塞尔曲线、轻量触觉封装与系统减动自动降级）。
   - **标准一致性组件库（`src/components/ui/`）**：新建 `AppText.tsx`、`AnimatedProgressBar.tsx`、`SegmentedControl.tsx`、`ChoiceChips.tsx`、`Collapsible.tsx`（含 `InfoTip` 渐进披露气泡抽屉）、`NumberStepper.tsx`、`StatusBanner.tsx`，并在 `src/components/Dialog.tsx` 升级手机端底部抽屉与 UI 线程手势下滑关闭（含速度投影与橡皮筋阻尼）。
   - **导航返回栈与滚动记忆修复（`src/navigation/TabHost.tsx`、`src/navigation/AppNavigator.tsx`）**：废除每次 `open()` 递增 `page.revision` 导致的整棵页面树卸载重挂载，分离主页 `rootY` 与子页 `subY` 滚动记忆（页内打卡、展开、弹窗与跨页返回均保持原滚动高度，仅重复点当前底栏 Tab、首页主动切日或跨午夜重置时回顶），新增 `returnTo` 来源感知跨 Tab 返回栈与 `SubpageStage` UI 线程平滑过渡。
   - **自动化一致性门禁**：新增 `scripts/check-design-tokens.cjs` 并以 `--strict` 接入 `npm run check`，全仓业务屏幕硬编码色值、非标字号与非标圆角逃逸数均为 `0`。

2. **Wave 2 — 全站视觉降噪与五大 Tab 组件一致性换装**
   - 重构 `TodayScreen.tsx`、`FoodScreen.tsx`、`TrainingScreen.tsx`、`SessionScreen.tsx`、`BodyScreen.tsx`、`ProfileScreen.tsx`、`Coach.tsx`、`ProfileReceiptCard.tsx` 与 `MemberPicker.tsx`。
   - 将次要数据源说明、课表参考依据、常规免责声明收进 `InfoTip`（`ⓘ`）与按需折叠区，移除多页重复尾注；同时完整保留危险信号拦截、疼痛停练、过敏忌口与未保存错误的高对比常驻提示。
   - 优化 `320×568` 极窄屏跟练页双栏步进布局与 `200%` 大字号自适应换行。

3. **Wave 3 — 七步微向导建档、分组单抽屉快改与单焦点记录**
   - `src/store/defaults.ts`（`normalizeDraft` 向前兼容旧版 5 步草稿平滑映射至 7 步，完整保留 `skipped` 领域语义）、`src/screens/onboarding/*` 与 `src/screens/SetupScreen.tsx`：升级为 7 步「一屏一焦点」方向感知滑入向导，配备交互式 `NumberStepper`、目标/饮食描述大卡片与常见过敏原快捷胶囊，保留同意前零输入框挂载与零写入保护。
   - 新建 `src/screens/QuickProfileSections.tsx`：在「我的」提供「身体指标 / 运动目标 / 训练安排 / 健康保护 / 饮食与忌口」五组概览清单，点哪改哪单抽屉直存，无需重走 7 步向导。
   - 升级 `MeasurementEditor`（支持今天/昨天/前天快捷胶囊、体重 `±0.1/±0.5 kg` 步进与可选围度折叠）与 `PortionSheet.tsx`（常用份量胶囊 + 克数步进器）。

4. **Wave 4 — 三合一快速拍照 / 扫码 / 营养表记餐**
   - 更新 `app.json` 解封 `CAMERA` 与 `VIBRATE` 权限并补齐 iOS 相机/相册用途说明与 ProMotion 高刷支持；在 `src/food/model.ts` 新增 `recordBatch` 原子批量入账。
   - 新建 `src/food/photo/`（`settings.ts`、`imagePrep.ts`、`vision.ts`、`barcode.ts`、`nutritionLabel.ts`、`VisionSettingsCard.tsx`、`PhotoMealSheet.tsx`）：
     1. **拍饭菜 AI 识菜**：支持 Gemini Vision 与兼容 OpenAI Vision 接口，本机 API Key 独立存于 `@body:settings:vision:v1`（与多成员档案分片隔离、不随 JSON 导出外泄、可一键清除）；端侧压缩至 `≤1024px` 并剥离 EXIF 后按次请求，支持一图多菜拆分、本地 USDA 标准词条对齐、`conflict()` 过敏与素食校验标红、克数微调与离线示例餐盘。
     2. **扫超市包装条码**：`expo-camera` 实时扫码 + 手输兜底，优先匹配成员自建条码记忆与内置高频包装食品库，并支持 OpenFoodFacts 开放库查询与未命中条码现场绑定（免 AI Key 开箱即用）。
     3. **拍/贴营养成分表自动读数**：纯端侧解析国标营养成分表文本，自动完成 `千焦 (kJ) ÷ 4.184 → 千卡 (kcal)` 及「每份 N 克」到「每 100 克」标准折算。

## 二、验证命令与实测结果

| 验证项 | 执行命令 | 结果 |
| --- | --- | --- |
| 版本、严格设计令牌审计、TypeScript 与单元测试 | `npm.cmd run check` | **通过**（`v0.3.0-preview.7`；`15,549` 行代码 `hexEscapes: 0, fontEscapes: 0, radiusEscapes: 0`；`tsc --noEmit` 零错误；Node 单元测试 **167 / 167 通过**） |
| Web 生产构建与字体资源预加载校验 | `npm.cmd run build:web` | **通过**（`web-build` 导出与 `postbuild:web` 校验通过） |
| 跨日虚拟时钟并发稳定性压测 | `$env:BODY_WEB_PORT="18302"; node node_modules/@playwright/test/cli.js test tests/p0-rollover.spec.cjs --repeat-each=10 --workers=6` | **通过**（**70 / 70 通过**，零抖动） |
| 全量 Playwright Web 端到端回归 | `$env:BODY_WEB_PORT="18303"; node node_modules/@playwright/test/cli.js test --workers=8` | **通过**（**281 / 281 全部通过**，含新增 `tests/ux4-renovation.spec.cjs` 3 项端到端验收） |
| Android / iOS 双端原生 Bundle 导出 | `npx.cmd --no-install expo export -p android -p ios --output-dir D:/Project/scratch/body-ux4-native-export` | **通过**（Android `3.54 MB` 与 iOS `3.53 MB` Hermes `.hbc` 产物均成功导出，验证后临时目录已清理） |
| Android 签名 APK 构建与历史覆盖升级验签 | `npm.cmd run build:apk -- Body-0.3.0-preview.7-9b18427a32f2.apk` & `npm.cmd run verify:upgrade`（构建 5 / 6 / 7 → 8） | **通过**（760 Gradle tasks，`Body-0.4.0-preview.8-37f71bc6fdb3.apk`，`86,364,172` 字节，SHA-256 `37f71bc6fdb318c6c78e27defb9b612bca9a84bda336c5636f6eebb0cd4867c4`，包名 `com.body.app` 与单签证书 `fac61745...3b9c` 校验一致，已发布至 GitHub Release `v0.4.0-preview.8`） |

## 三、未验项与风险边界声明

- **真机硬件体验待实机核验**：`expo export -p android -p ios` 已确认双端原生模块与 Hermes 字节码编译无误，但物理真机上的相机对焦扫码、系统相册选图、真实云端 Vision Key 联调及线性马达触觉手感需在 Android / iOS 实机上进一步体验确认（资源导出不代替真机验收）。
- **受保护边界**：未修改 `src/utils/safety.ts` 医疗阈值与危险信号拦截规则，未改动 `src/utils/calculations.ts` 热量与 BMI 核心公式，未改动 `app.json` 构建号，未合并 `main` 或向远端推送。
