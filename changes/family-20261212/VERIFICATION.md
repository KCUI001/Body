# 建档、家人切换与轻量首页实测

2026-12-12 · Windows 本机 · [受保护交接单](HANDOFF.md)

## 版本与范围

从 `6dc2948e199cf1a3f6fdc17756dfd365de8ce4fa` 到业务提交 `93fb10114e78e360af5326279a390ef1c35265b6`。三条 Orca 子线从 `808b76976d7e370cdf0016f469f51cacfd2eba6a` 开始，建档 `dffae23`、今日 `4e3adf4`、存储 `18466fe`，均已本地提交并交权。接续卡与本记录随后单独提交。审核时用 `git diff --name-status 6dc2948 HEAD` 及 `git diff 6dc2948 HEAD` 核对交审版本的全部 27 个文件，包括新增文件。交接单自 `808b769` 起未变。

- 引导与导航见 `src/navigation/{AppNavigator,FirstSetup,MemberPicker}.tsx` 和 `src/screens/{WelcomeScreen,SetupScreen,ProfileScreen,TodayScreen}.tsx`。使用本机是否已有个人档案判断首次使用。入口、同意、续填、成员切换与单人删除均通过真实界面操作。
- 本机存储见 `src/store/{body,family,local}.ts`。首人沿用原键，其他成员按独立 ID 使用各自的记录和分片。按最近选中的成员恢复。换人重建导航，避免把旧成员的临时页面、反馈和回调带到下一人。没有新增权限、账号、同步、密码或训练与营养规则。
- 新增 `tests/family-storage.test.cjs`、`tests/family.spec.cjs` 与共享示例入口 `tests/preview.cjs`。适配 `app`、`storage`、`food-library`、`motion` 及 `p0-{coach,daily,metrics,privacy,profile,rollover}` 的 Web 用例。原主图加载检查改为训练日与休息日无大图、首屏课程、动作入口和余量检查。文档为根目录 README、PLAN 及本任务交接和实测记录。

## 集成验证

| 本地操作 | 干净工作树 body-family-review | 父工作区 Body |
| --- | --- | --- |
| 依赖 | `npm.cmd ci --offline --no-audit --no-fund` 成功 | 沿用原依赖 |
| `npm.cmd run check` | 版本、类型及 76/76 项单测通过 | 版本、类型及 79/79 项单测通过 |
| `npm.cmd run build:web -- --max-workers 2` | 成功 | 成功 |
| `npm.cmd run test:web -- --workers 3` | 18084 端口 Chrome 52/52 | 额外指定 `--config .expo/family.cjs`，18260 端口 Chrome 52/52 |
| `expo.cmd export -p android -p ios --output-dir .expo/family-native --max-workers 2` | Android、iOS 各一份 | Android、iOS 各一份 |
| `git diff --check 6dc2948..93fb101` | 同一提交 | 无报错 |

使用项目内 `node_modules/.bin` 的 Expo，设置 `EXPO_OFFLINE=1`。日志在各区的 `.expo/family-{check,build,test,native}.log`，忽略生成物。干净工作树按仓库版本 0.2.0 验证，父区含此前未提交的 Android 0.2.1 改动与 3 项升级测试。已逐行对照原改动，未带入本次提交。仅使用虚构资料。

## 重点路径

1. 全新打开先显示欢迎页，未同意及纯示例操作不落档。五步可回退，草稿重开后可续填，旧档可核对，完成后直达个人今日。旧版 v2 大档迁移、旧 v3、暂停、恢复与删除有回归。
2. 新增家人时单独同意。原成员改档草稿和新增人的草稿独立。取消需确认，存储已满时仍能明确放弃新增草稿。未保存的正式记录阻止切换，可重试。集成首测时发现这个放弃入口被一同拦截，已缩小放弃范围，并明确导出按钮的无障碍名称，重跑通过。
3. 同名不同 ID、风险与暂停、饮水打卡、晚餐、训练、导出、删首人及删最后一人均验证。跨标签页切换后，旧页的过时删除确认不会误删。读取损坏停写，避免误入首次引导或清空数据。另用 320 像素视口连续建立七份虚构档案，含同名、空名及长昵称，删除中间成员并改名重开验证通过。
4. 手机与宽屏头像入口、训练日与休息日、示例、缺资料、续练和原有安全拦截已覆盖。核对 320、390、768、1280、1440 像素布局与关键交互。另生成本机离线预览，15 张 Chrome 截图的翻页、放大与小屏显示检查通过。

## 边界

共用设备上的人可以互相切换查看档案，按成员分开记录不提供访问密码。不同设备或浏览器来源不互通。未使用原生真机验证安装升级、系统大字号与后台恢复，未做正式版双工作区验收、医疗或营养专业审核。未合并 main、推送、发布、云测或改写远端文档。
