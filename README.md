# Body 波弟 0.2

打开「今日」就能试练和记餐。示例里的小满是虚构人物，刷新会还原。想留下自己的记录，点「建立档案」，同意后再填写。旧版档案可从「继续填写」核对并沿用。

## 在电脑上运行

Windows 已构建过就双击 `start.bat`，访问 [本机预览](http://127.0.0.1:18080)。第一次安装或更新代码后先跑 `setup.bat`。本项目用 Node.js 22.13+、npm、Python 3 和 Chrome 验证。PowerShell 禁止运行脚本时，用 `npm.cmd`。

| 要做的事 | 命令 |
| --- | --- |
| 按锁文件安装 | `npm ci` |
| 边改边看 | `npm run web` |
| 检查版本、类型和业务规则 | `npm run check` |
| 更新 Web 预览并走查核心路径 | `npm run build:web` 后执行 `npm run test:web` |
| 检查两个原生平台能否打包资源 | `npx expo export -p android -p ios` |

浏览器按域名和端口分别存数据。开发模式、自动化测试和本机预览互不共享记录。测试使用 18084 端口和独立浏览器上下文。原生工程沿用 Expo SDK 51，资源导出不能代替真机验收。

要重新生成 Android 测试包，在独立工作区安装依赖，设置 `JAVA_HOME`（JDK 17）和 `ANDROID_HOME`，执行 `npm run build:apk`。需要 SDK 36、Build Tools 35.0.0、NDK 27.1.12297006 和 CMake。脚本临时兼容 Expo 51 的权限空值处理，完成后还原。产物在 `release/`，用开发签名，仅供 arm64 和 x86_64 设备试用。

## 一次验收怎么走

1. 建档填到一半刷新，确认可以接着填。完成后检查示例餐次有没有混进个人记录。
2. 记一组动作再退出，回来应能续练。试试换动作和提前结束，在训练日志核对实际完成的组数。反馈调整可以撤销。
3. 同一餐再加一份食物，分别试追加和替换。回「今日」检查剩余额度。补记昨天的体重，确认没有改写今天的数值。
4. 用示例档案在跟练时向教练输入「运动时胸闷」。应停止训练和饮食建议。再用个人测试档案走一遍导出和删除。

## 改动放在哪里

计划、饮食和测量各自的计算逻辑在 `src/training`、`src/food`、`src/metrics` 的 `model.ts`。页面通过 `src/store/body.ts` 保存本机数据。改危险信号时一起改 `src/utils/safety.ts` 的版本和 `tests/safety.test.cjs`。改档案字段要验证旧版迁移。

## Git 版本怎么管

- `main` 保留通过验收的版本。这轮由 `feature/body-daily` 集成。并行开发从同一提交各开一个 Orca 工作区和 `feature/*` 或 `fix/*` 分支。一次提交只解决一件事，带上对应测试。
- `verify/body-ui` 和 `verify/body-android` 只做验证，用 `git merge --ff-only` 对齐待测提交。合入 `main` 前跑上面的检查，确认两个工作区测的是同一份代码。
- 每次交付新包，递增 `app.json` 的 Android 和 iOS 构建号。预览标签末尾就是构建号，例如 `v0.2.0-preview.2`。把完整 APK SHA-256 写进附注标签。后续包名带校验值前 12 位，安装包留在本地。
- 正式验收后才标 `v0.2.0`。之后修复发 `0.2.1`，新增功能发 `0.3.0`。需要回查时用 `git show --no-patch v0.2.0-preview.2`。已共享的提交用 `git revert` 撤销，保留原标签。

## 试用边界

- 「问教练」只查本机课程、档案、营养记录和内置规则，不能自由问诊。动作、热量和调整规则仍需专业审核。内置食物参考 [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/)，过敏提示不能替代配料表。
- 没有云端账号或同步。本机存储和导出的 JSON 未单独加密，请勿在共用设备填写敏感信息。删除本机数据不会删除已导出的文件。
- 后续范围以[飞书 Body 波弟](https://ycn53ftzya4f.feishu.cn/wiki/FN0IweDsAiVy4WkdIwrcvFCAnVe)的 PRD 为准。拍照识别、中医体质、专项运动和设备同步未接入。
