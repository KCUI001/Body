# Body 当前接续卡

2026-12-14 · **Body v0.3 第一包全量验收通过（PASS_WITH_DEBT）** · [验收记录](changes/ux-v03-20261214/ACCEPTANCE.md) · [双区证据](changes/ux-v03-20261214/VERIFICATION.md) · [正式交接单](changes/ux-v03-20261214/HANDOFF.md)

- 方案主控为 Antigravity「[方案] 全面体检与体验优化规划」，会话 `7964da48-decd-4c6c-ac08-7818ebf90ba3`。集成区 `body-daily-v03`，分支 `feature/body-daily`，Body 未列入工程总览。
- 最初基线 `903a16f05f382606b08393aeabf72df6d40406bf`，候选 `7b4f44a3e72020d5db25700b15a756082b6d6afc`，最新交审提交 `bd443c49d220efad9d3832b0b32ad6208783d0ad`。本卡与验收记录同提交，登记后交回写入权。
- A2 暂停重试与 C2 长名裁切均已获批返修并经原窗复核销账。A2、B1+B2、C2 和最终总审 `ctx_2ab71deb6604` 均为 PASS_WITH_DEBT，无待裁决 P0。单测 123/123，既有 Web 核心回归 26/26，隔离导出候选全量 141/141。原单四行 Markdown 尾空格保留，既有 web-build 仍显示 0.2.1，展示前需重新构建。其余 P2 见验收记录。
- 本地 APK `release/Body-0.3.0-preview.5-6cf24b7c4443.apk`，62,920,238 字节，SHA-256 `6cf24b7c44431adbdd39c4a85a98f1cf29c973ab94ccdec65155c84e0d408327`。构建 2、3、4 至 5 静态核验通过，4 至 5 权限零增量。
- 真机待验包括启动器遮罩、动效与返回、200% 字号、安全区、软键盘、读屏、保活内存、后台强杀恢复、原生分享，以及独立测试机含 Mate 80 / 卓易通的覆盖安装与旧档、训练进度保留。
- **下一步待用户授权决定是否合入 `main`、打标签、推送及真机覆盖安装。** 尚未合并、打标签、推送、发布或安装。
