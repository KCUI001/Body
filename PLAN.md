# Body 当前接续卡

2026-12-13 · 首次建档、轻量首页、本机家人档案与 Android 覆盖升级 · **已合入 `main` 并发布 Pre-release `v0.2.1-preview.4`** · [交接单](changes/family-20261212/HANDOFF.md) · [集成实测](changes/family-20261212/VERIFICATION.md) · [独立验收](changes/family-20261212/ACCEPTANCE.md)

- 家人档案与轻量首页功能在 `95e99a9` 完成首次返修复核（`PASS_WITH_DEBT`，六项 P0 全部通过，无豁免，最初基线 `6dc2948e199cf1a3f6fdc17756dfd365de8ce4fa`，已审 SHA `df5944ad085b982af111a740f429e77410e46a3d`）。
- 随后在 `bffd9f0b76a3fd684f8e2e0377857142a97b9825` 提交 8 个 Android 升级改造文件（版本号 `0.2.1` 构建号 `4`、包名与签名固定校验、构建号递增防重、「我的」页构建号显示与 README 升级指引），不含 `output/`。
- 已在两个干净 Orca 子工作区对同一提交 `bffd9f0b76a3fd684f8e2e0377857142a97b9825` 完成双区验收并清理两临时区：`verify/body-ui` 通过 `npm ci`、`check`（87/87 单测）、Web 构建与 Chrome 105/105 回归；`verify/body-android` 通过 `npm ci`、`check`、Android/iOS 资源导出、干净工作区离线打包及从 `0.2.0`（2）与 `0.2.1-preview.3`（3）的签名/包名/构建号覆盖升级校验。
- 已快进合入 `main`、在 `bffd9f0` 打附注标签 `v0.2.1-preview.4`、推送至公开仓库 `KCUI001/Body` 并发布 [GitHub Pre-release](https://github.com/KCUI001/Body/releases/tag/v0.2.1-preview.4)。规范安装包 `release/Body-0.2.1-preview.4-b449f09c1255.apk`（59.91 MB，SHA-256 `b449f09c12553e4aa5da58066fd758edc3e866162a330602b8704d707f19160f`）。
- **P2**　先开的页面暂停乙后，后开的页面已显示暂停，但直接切到甲可能被拒。刷新后可以切换，数据未变。`src/navigation/MemberPicker.tsx:145` 的提示未说明可刷新后重试。
- 当前主工作区已切回 `main`，仅保留 `output/` 未提交。真机覆盖安装升级（含 Mate 80 / 卓易通环境）、系统大字号、原生后台恢复、训练/营养规则专业审核及正式版发布仍待后续确认。Body 未列入工程总览。
