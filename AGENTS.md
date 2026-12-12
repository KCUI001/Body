# Body 波弟

采用 `agy-codex-collab`。遇到任务分流、小修、交接、指引用户转到另一窗口执行、主控换手、独立审核、跨会话接续或协作规则问答时，先读取该 Skill。
只有问候或铺垫时直接回复，不查标题。用户主窗口首次明确具体任务时，先执行共享技能的 `references/window-title.md`。仅为命名只读这一页。

## 工作入口

- 先看 [PLAN.md](PLAN.md) 的当前接续卡和 [README.md](README.md) 的运行、验收与分支约定。产品范围按[飞书 PRD](https://ycn53ftzya4f.feishu.cn/wiki/QGczwmow2iAQx2kzjl8cWQqunQh)的需求编号核对。[试验提案](https://ycn53ftzya4f.feishu.cn/wiki/Cu4gwaFbci6po6ksLQAc4SDYnVf)单独验收，勿把样稿或待确认项当作已定的产品规则。
- 两端按名称读取共享技能，无需复制。未被发现时，在本机 `C:/Project/agent/agent-collab-skills/<技能名>/` 查找 `SKILL.md` 和相对引用。跨机器按共享技能的 `references/onboarding.md` 配置。
- 方案主控遇到会影响范围、兼容性或验收的未决取舍时用 `design-interview`。先从代码和文档查证，已定事项直接执行。
- 新建或调整移动端界面时，支持 `impeccable` 的客户端可用其原生界面、可访问性和窄屏检查。沿用 `src/ui.tsx`、现有动效和弹窗。优先让人看清关键数值和下一步，风险、错误、未保存提示保持可见。

## 分工与记录

1. 开工前查 `git status --short --branch`、`git worktree list`、Orca 工作区和活跃会话，确认负责人及起始提交。同线续做先复用原工作区和执行者。一个目录只有一个写者，保护其他人尚未提交的工作。
2. 单点低风险修正可直接实施、复验并在本地提交。新业务阶段、档案迁移或删除、数据采集与权限、危险信号、训练调量及营养规则变更走正式交接。按共享技能的 `references/handoff.md` 将范围、基线和审核条件写入 `changes/<任务>/HANDOFF.md`。实施与审核均不得改动已交接的原单。
3. 当前由 `feature/body-daily` 单写者集成。并行开发每条新线从同一起点各建一个 Orca Git 子工作区，用独立目录和 `feature/*` 或 `fix/*` 分支。挂在 Body 实际主控或集成工作区下，开工前用 `orca worktree show` 或 `list --json` 核实 `parentWorktreeId`、路径、分支和起点。子区只交付本线改动与验证回执，集成者维护接续卡。纯只读检查可共享目录。
4. 实施完成固定版本，记录基线、完整差异、实测与未测项。独立审核先查重，审核通过后由该审核窗口在交权后仅更新 `PLAN.md` 和本任务的 `changes/<任务>/ACCEPTANCE.md` 并本地提交。阻断时依共享规则只登记接续卡，遇写者冲突或未清改动只读报告。不自动返修或重复送审。

## 业务约束与验证

- 采集前说明用途并取得同意，示例与个人数据隔离。沿用本机保存、暂停、导出、删除与旧档迁移约定。按本地日历归档，避免跨日错写。测试只用虚构资料。
- 保留危险信号拦截、疼痛停练、受限动作过滤及过敏提示。不得自行设定医疗阈值。安全规则变更同步版本、依据、生效日期及 `tests/safety.test.cjs`，专业审核另记。
- 业务改动补相应测试，跑 `npm run check`。集成后按 README 跑 Web 构建、Playwright 和 Android/iOS 资源导出。并行实测用独立端口。资源导出不算真机验收。
- 只提交本任务文件。合入 `main` 前按 README 双工作区验收。推送、发布、云测和外部数据写入按用户授权单独处理。不要提交安装包、签名、个人数据或本机凭据。
