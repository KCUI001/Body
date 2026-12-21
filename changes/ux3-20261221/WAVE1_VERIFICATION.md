# Wave 1 集成验证记录（B1 / B2 / C2 / B4 / C3）

2026-12-21 · 集成区 `body-daily-ux3-2`（`feature/body-daily-2`）· 本地离线验证 · 待第一批独立首审

## 版本与合并来源

- **最初基线**：`09081dc7771c54a3de67088a247fdfa69a5c97df`（`main` / `v0.3.0-preview.6`）
- **共同交接基线**：`5a11eee6d3c4b984bb92f3c53f805b487607ad18`（受保护交接单 [HANDOFF.md](HANDOFF.md) Git 对象 `f5b338810184675827bd8e35ca5aee9ec7ab66d4`，未改）
- **合入候选**：
  - Wave 1A（`fix/body-ux3-member`，`ctx_7b4f885a27c6`，`gpt-6.3-astra · high`）：`fb1fb3a353edc602f407125cbb4484cf29b3deb6`（7 文件 +525/-21：B1 离页/切后台/换人收起删除确认并绑定目标核验、B2 快捷修改称呼/头像与草稿同步及五步保留未触及跳过项、C2 消除保存完成前首步回挂）
  - Wave 1B（`fix/body-ux3-coach-metrics`，`ctx_d288487b2e92`，`gpt-6.3-astra · medium`）：`cf0149cd396868661fef6d77a3f04482bf65d43b`（8 文件 +468/-88：B4 身体页趋势日期传给教练、显示成员与日期并支持切回今天、取消份量确认不跳食物库并恢复原问题；C3 测量记录行 `React.memo` 稳定复用与每页 5 条可跳页分页）
- **合并代码提交**：`f95cfc34fe7154ca42c7df3d99ae8364d1a54812`（零文件冲突，15 文件 +993/-109，未改任何受保护文件、`app.json`、锁文件、`safety.ts` 或 `calculations.ts`）

## 集成实测结果

在 `C:/Users/hjbqin2/orca/workspaces/Body/body-daily-ux3-2` 执行离线集成核验（`CI=1`、`EXPO_OFFLINE=1`、`EXPO_NO_TELEMETRY=1`、`npm_config_offline=true`、`BODY_WEB_PORT=18255`）：

| 检查项 | 命令与结果 |
| --- | --- |
| 空白与格式 | `git diff --check 09081dc..HEAD` 退出 0 |
| 版本、类型与单测 | `npm.cmd run check` 通过：`Body v0.3.0-preview.6`，`tsc --noEmit` 通过，单测 **164/164** 全过（零跳过） |
| Web 构建 | `npm.cmd run build:web` 通过，入口 `_expo/static/js/web/AppEntry-bbf646c0c1da1a513a06214f1c660f7b.js`（1.01 MB） |
| 全量 Web 回归 | `BODY_WEB_PORT=18255 npm.cmd run test:web -- --workers=4 --output="D:/Project/scratch/Body-ux3-20261221/w1-integration/web-suite"` **264/264** 全过（4.5 分钟） |
| 原生资源导出 | `npx.cmd --no-install expo export -p android -p ios --output-dir "D:/Project/scratch/Body-ux3-20261221/w1-integration/native" --max-workers 2` 通过（Android 2.45 MB HBC、iOS 2.45 MB HBC、13 项资源） |

## 轻量性能对照（C2 / C3）

- **C2（改名到新姓名可见，五人虚构档案）**：1A 子区 3 次复测，五步基线 27 ms 且首步多挂 1 次；修后五步 26/28/26 ms、快捷 28/26/26 ms，集成全量跑中测得五步 28 ms / 快捷 27 ms，均无首步回挂（`mounts: 0`）与 ≥50 ms 长间隔。
- **C3（365 天档案切指标与周期）**：1B 子区 6× CPU 降速 3 轮对照，5/35/155 行切指标中位 47→58、72→32、250→24 ms，切周期 38→25、64→25、211.5→16 ms，长任务合计 8→9、22→1、28→0；集成全量跑 5/35/155 行中位稳定且完整保留 365 条导出与首尾行编辑。5 行冷态单次指标切换偶见小幅波动，记为已知观察点。

## 未验项与风险边界

- 未验真机（Android/iOS 原生弹窗、锁屏、系统返回、TalkBack/VoiceOver 读屏及真机帧率）。
- 遵循 `AGENTS.md` 开发初期分级验收，未新增 Web 跨刷新协调状态机，未做外部合成故障注入矩阵。
- 本工作区现已固定 Wave 1 交审版并交出写入权，等待独立审核窗复核与登记。
