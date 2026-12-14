# Body v0.3 第一包 · 集成与双工作区验收证据（`v0.3.0-preview.5`）

- **交接原单（受保护未改）**：`changes/ux-v03-20261214/HANDOFF.md`（提交 `2cfe72b0d8a159aa3567d4c94479b4a5e137ec7a`）
- **最初基线**：`903a16f05f382606b08393aeabf72df6d40406bf`（`main`，`v0.2.1-preview.4`）
- **候选验收 SHA**：`7b4f44a3e72020d5db25700b15a756082b6d6afc`（`feature/body-daily`，版本 `0.3.0`，Android `versionCode: 5` / iOS `buildNumber: "5"`）
- **集成工作区**：`C:/Users/hjbqin2/orca/workspaces/Body/body-daily-v03`

---

## 一、分波提交清单（`903a16f..7b4f44a`）

| 波次 / 任务 | 业务提交 SHA | 合入提交 SHA | 核心交付 | 专项独审结果 |
| --- | --- | --- | --- | --- |
| 交接定版 | `2cfe72b` | `2cfe72b` | 固定 `HANDOFF.md` 与 `PLAN.md` | 受保护原单未改 |
| Wave 1 · A0 | `db4a0b4` | `774f29a` | `BODY_WEB_PORT` 端口参数化与 `scripts/perf-baseline.cjs` 基线采集 | 随总审核查 |
| Wave 1 · A1 | `3ad3164` | `774f29a` | 消除全部 28 处全量 `useBody()`（28→0）、周历 7 日缓存、稳定返回监听、并行字体、删未引用旧三图 | 随总审核查 |
| Wave 2 · C1 | `8837e86` | `8837e86` | 薄荷底微笑波弟图标套件（1024 不透明 / 透明安全圆 / 192 favicon + `Brand.tsx`）、语义令牌、分层阴影、`Tap`/`Dialog`/`OriginPage` 动效升级 | 待总审专项核查 |
| Wave 2 · B1 | `8fd0eed` + `6fd0300` | `e4c15e8` / `6fd0300` | 五页按需保活 `TabHost.tsx`、滚动与日期保留、隐藏隔离、计时暂停、首帧弹窗卸载修复 | 见 B1+B2 独审 |
| Wave 2 · A2（含 P0 返修） | `d42fdac` + `9e8f6d3` | `dd13f34` / `21e84f3` | Web 即时写 + 原生在途合并与强制排空 + 暂停/恢复双失败重试隔离 | **`PASS_WITH_DEBT`**（首审 `ctx_0351f9c2af70` → 获批返修复核 `ctx_635bd3e9c9a1`，P0 销账，123/123 + 62/62） |
| Wave 3 · B2 | `40c8b11` | `9c3d668` | 极简首启页、同页同意（同意前零输入）、纯内存无损 `PreviewHost`「预览首次打开样式」 | **`PASS_WITH_DEBT`**（B1+B2 独审 `ctx_8fb40772132b`，零 P0，115/115 + 38/38 + 60/60） |
| Wave 3 · C2（含 P0 返修） | `a0e3109` + `f586a42` | `a6cf16c` / `3e027d8` | 8 款原创矢量手绘家庭头像、`Profile.avatarId?` 白名单兼容、仅首页左上角参考图深色锚定下拉、200% 大字号长名折行、P2 跨页刷新提示 | **`PASS_WITH_DEBT`**（首审 `ctx_99df929c28f7` → 获批返修复核 `ctx_a5418a930a35`，P0 销账，123/123 + 29/29） |
| Wave 4 · D | `666db2b` + `6500e01` | `495209d` / `6500e01` | 全站 7 页瘦身减字、今日训练主卡与快捷记录、营养/饮食/训练/跟练/身体/我的/教练精修、去除重复普通续填通知 | 待总审专项核查 |
| Wave 5 · 升版 | `7b4f44a` | `7b4f44a` | 同步递增 `app.json`、`package.json`、`package-lock.json` 至 `0.3.0-preview.5`（构建号 `5`） | 待总审专项核查 |

---

## 二、性能基线前后实测对照（Chrome 158.0.8127.108，390×844，5 人 × 365 日虚构日志）

| 指标 | A0 整改前（`db4a0b4`） | Wave 5 `verify/body-ui`（`7b4f44a`） | 变化 |
| --- | ---: | ---: | ---: |
| **热切页 `warmTabSwitch P95`** | 101.9 ms | **29.3 ms** | **-71.2%** |
| **热切页 `warmTabSwitch Max`** | 138.0 ms | **38.9 ms** | **-71.8%** |
| **全 20 圈 `tabSwitch P95`** | 99.0 ms | **29.3 ms** | **-70.4%** |
| **改档连续 30 字 `inputFrame P50`** | 18.4 ms | **16.3 ms** | **-11.4%** |
| **改档连续 30 字 `inputFrame P95`** | 35.0 ms | **30.8 ms** | **-12.0%** |
| **改档连续 30 字 `inputFrame Max`** | 35.3 ms | **31.3 ms** | **-11.3%** |
| **存储写入次数 `storageWrites`（Web 即时写保持）** | 30 | 30 | 保持 Web 即时写契约 |
| **冷启动 5 人×365 日 P50（最大尖峰）** | 208 ms（570 ms） | 254 ms（340 ms） | 尖峰 **-40.4%** |
| **DOM 元素数（首屏 → 5 页后）** | 294 → 294 | 315 → 335 | 5 页按需保活受控 |

---

## 三、双工作区最终验收实测记录（同一候选 SHA `7b4f44a3e72020d5db25700b15a756082b6d6afc`）

### 1. `verify/body-ui`（`ctx_8ecd1616def2`，端口 `18150`，工作区已清理）
- `git rev-parse HEAD`：`7b4f44a3e72020d5db25700b15a756082b6d6afc`（工作区前后均干净）
- `npm.cmd ci --offline --no-audit --no-fund`：退出码 `0`
- `npm.cmd run check`：`Body v0.3.0-preview.5`，`tsc --noEmit` 通过，单测 **123/123** 通过（1583.6 ms）
- `EXPO_OFFLINE=1 npm.cmd run build:web -- --max-workers 2`：退出码 `0`
- `BODY_WEB_PORT=18150 npm.cmd run test:web -- --workers 2`：**141/141** 一次全绿（3.6 min）
- `node scripts/perf-baseline.cjs --port 18150`：退出码 `0`（详见上表）

### 2. `verify/body-android`（`ctx_504966e3e827` → `ctx_265f2b438b53`，工作区已清理）
- `git rev-parse HEAD`：`7b4f44a3e72020d5db25700b15a756082b6d6afc`（工作区前后均干净）
- `npm.cmd ci --offline --no-audit --no-fund`：退出码 `0`
- `npm.cmd run check`：`Body v0.3.0-preview.5`，**123/123** 通过
- `EXPO_OFFLINE=1 npx.cmd expo export -p android -p ios --output-dir .expo/verify-native --max-workers 2`：Android 与 iOS 双端 Hermes 资源包导出均通过
- `npm.cmd run build:apk -- "C:/Project/agent/Body/release/Body-0.2.1-preview.4-b449f09c1255.apk"`（JDK 17 `zulu17.54.21-ca-jdk17.0.13-win_x64`，Android SDK 36 / Build Tools 35.0.0 / NDK 27.1.12297006；注：因本机 `~/.gradle` 缓存缺少 AGP `8.2.1`，按 `README.md` 取消 `BODY_OFFLINE=1` 由本机 Gradle 自动补齐插件缓存构建）：7m22s 成功通过 `verifyBuild` 并归档。
- **新包留档（本地 gitignored 目录，未提交 Git）**：
  - 路径：`C:/Users/hjbqin2/orca/workspaces/Body/body-daily-v03/release/Body-0.3.0-preview.5-6cf24b7c4443.apk`
  - 大小：`62,920,238` 字节
  - 完整 SHA-256：`6cf24b7c44431adbdd39c4a85a98f1cf29c973ab94ccdec65155c84e0d408327`
  - 实际包名：`com.body.app`，`versionCode='5'`，`versionName='0.3.0'`
  - 签名证书 SHA-256：`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`（与构建 2、3、4 完全一致）
- **覆盖升级静态核验（`npm.cmd run verify:upgrade`）**：
  - `Body-0.2.0-preview.apk`（构建 2）→ `Body-0.3.0-preview.5-6cf24b7c4443.apk`（构建 5）：**通过**
  - `Body-0.2.1-preview.3-948b7a86c559.apk`（构建 3）→ `Body-0.3.0-preview.5-6cf24b7c4443.apk`（构建 5）：**通过**
  - `Body-0.2.1-preview.4-b449f09c1255.apk`（构建 4）→ `Body-0.3.0-preview.5-6cf24b7c4443.apk`（构建 5）：**通过**
- **权限零增量核验（`aapt dump permissions` 对照 preview.4 → preview.5）**：
  - `preview.4` 与 `preview.5` 完全一致，仅含 `android.permission.INTERNET` 与 `com.body.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`，**零新增权限**。

---

## 四、已知保留 P2 与待真机核验清单

### 已知保留 P2（均已由高风险独立审核定性为不阻断）
1. **A2**：`SetupScreen.tsx:29–36` 退出时触发 `flushDraft()` 未等待完成；`src/utils/export.ts:7–11` 导出直接读取内存快照，慢写场景下可能略早于落盘。
2. **B1+B2**：`FirstSetup.tsx:46` 与 `PreviewHost.tsx:33–36` 在隐私详情弹窗内按 `Esc` 会关闭整层首启/预览流程；`TabHost.tsx:89, 111` 同人恢复及跨日保留历史日期但清表单。
3. **C2**：`MemberPicker.tsx:112, 139` 与 `AppNavigator.tsx:194, 258` 从示例菜单进入建档再返回后焦点落回 `BODY`；`local.ts:260` 写前仅调 `validate`（无正常 UI 输入路径可写入非法 `avatarId`）。

### 未验项（需真机交付后验证）
- Android / iOS 真机系统启动器圆角/自适应图标遮罩、原生按压动效与系统手势返回；
- 真机系统大字号（200%）、安全区刘海/底部指示条、软键盘弹起与读屏器（TalkBack / VoiceOver）；
- 真机后台切换/强杀下的原生写队列合并与重启恢复、原生分享导出；
- 独立测试机（含 Mate 80 / 卓易通环境）实际 `adb install -r` 覆盖安装、旧档与训练进度保留验证。
