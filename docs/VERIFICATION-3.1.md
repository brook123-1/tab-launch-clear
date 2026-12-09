# 3.1.0 每日便签验证记录

日期：2026-10-16，Windows，Asia/Shanghai。源目录为用户原项目，保留原配置、已有 Bing 搜索改动和浏览器数据。所有实测使用独立测试 profile 和测试记录，未接管日常浏览器。没有部署服务或连接真实飞书。

## 自动检查与模拟测试

- `node scripts/sync-edge.cjs`：通过。Chrome/Edge 共用代码逐字节一致，独立 manifest 身份与 config.local.js 保留。
- `node scripts/verify.cjs`：**51 项通过，0 失败**。含原 25 项上下文/DOM 回归，12 项便签日期/格式测试，5 项文件适配模拟，9 项同步队列模拟。校验版本、精确权限列表、全部 JS 语法、manifest JSON、HTML 本地资源及源码一致性。
- `node --test service/tests/*.test.mjs`：**19 项通过，0 失败**。包含设备认证、范围限制、同日创建竞争、持久操作意图、丢失返回恢复、手机修改保护、刷新令牌、分页请求、12,000 字符中文、原块删除、同名文档不自动接管。
- Wrangler **4.151.0**：`wrangler deploy --dry-run --outdir .wrangler/dry-run` 成功（约 51 KiB，gzip 14 KiB）；仅本地编译，不是实际部署，不是账户权限验收。

文件/网络错误、401/403/429、关闭/写入中断、未来 schema 等检查有模拟覆盖；不能等同所有物理故障均已发生并实测。

## 真实 Chrome / Edge

Chrome **155.0.8059.40**，Edge **155.0.4283.45**，实际 MV3 新标签页，真实 IndexedDB、chrome.tabs 和 service worker。使用 Playwright 开发期依赖，依赖不随扩展发布。

已通过：

- 未连接飞书、未选择目录时，多行工作待办/个人随记保存，刷新恢复。
- 两个新标签页争改同一版本：一个成功，一个 CONFLICT；不是整页最后写入获胜。
- 昨天三项归档，只带入一项；两页面同时带入结果同一个 ID，昨天原文留存。普通旧随记不按任务过期。
- 旧同步结果不清除新修订队列；固定展开刷新保留；工作区切换不改变便签 ID。
- 独立第二 profile 归档导入，ID 保留，零外设备上传队列，不能编辑原设备记录。
- 520px 窄窗口便签范围正确，Esc 收起；1920px 日夜截图已目视检查，与原视觉保持一致。
- 日文即时切换、左便签和右历史同时展开，无页面脚本错误。
- 浏览器 textarea 的 Ctrl+Z、保存通知后选区保持；真实浏览器内模拟 composition 事件，组合结束前不提交半成品，结束后持久化。主题/语言的最终回归通过真实页面事件绑定触发，并查看真实渲染截图，不把它当作全套原生鼠标命中测试。
- 真实 worker 的工作区隔离、Park/Resume（当前脚本含此项）：只关闭 A 工作区两页，B 页保留；恢复两页，再恢复不新增页，便签未改变。测试网页响应在本地截获，不对外搜索/提交。

### 自动目录写入（独立报告，不以下载替代）

已在两浏览器的真实扩展 new-tab 环境中，经过系统目录选择和浏览器写入授权，将测试记录写入项目下独立的普通测试子文件夹。实际读取磁盘 Markdown/JSON/index 确认内容；再次更改仍写相同日期文件。外部修改 Markdown 后，便签下一次保存报 FILE_CONFLICT，原磁盘内容保持，浏览器新内容仍在。页面刷新后 IDB 目录句柄仍能读回名称。

该轮 Chrome 证据目录：`.tabout-notes-test-files-3tPtar/Tab-out-Notes/`；Edge：`.tabout-notes-test-files-f4F6dT/Tab-out-Notes/`。这些只含测试文字，非个人备份。专用测试目录保留在本机、已由 gitignore 排除，不随代码提交；收尾删除被执行策略阻止，没有绕过。该轮完整脚本后续曾因抽屉入场动画瞬间取边界而失败，已改为等待稳定；文件断言在失败前已通过，不能把它写成当时整个脚本绿色。

原生 UI 自动化存在不稳定性：首次新标签页设置确认会挡住目录授权，部分重跑需等待/人工确认；脚本严格等实际保存结果，不把 helper 的“已点击”当作成功。AppData/Temp 选目录被 Chromium 敏感目录保护阻止，改用普通测试子目录。此限制不以下载文件冒充自动目录保存。当前测试助手仅允许选择本项目的专用测试子文件夹。

尚未真实验收：关闭整个浏览器后目录权限是否继续授予、拒绝/撤回真实权限、可移动磁盘拔出、公司受管理 Edge 的策略、用户日常 profile 的扩展原地重载；这些保留本机数据的异常路径有模拟检查，仍需实际设备确认。

## 尚未完成的真实外部验收

飞书 **未连接/未实测**。OAuth、同日两电脑写入、手机云端修改、真实 403/429、Cloudflare 实际持久重启与部署权限，需要按 `service/README.md` 在指定账户完成后验收。服务 mock 不算飞书验收通过，Wrangler dry-run 也不算部署成功。

Windows 中文输入法候选窗口、真实跨午夜连续输入与长时间睡眠唤醒未做人工耐久验收。实现处理 compositionstart/end、保留原日期与稳定 textarea；自动化模拟组合事件已通过，但不能冒充真人输入法候选操作。实际浏览器的撤销/选区测试已通过。

## 2026-10-18：置顶便签板

- `node scripts/sync-edge.cjs` 已将新增的共享置顶模块及便签改动同步至 Edge；Edge 独立 manifest 身份和本机配置保留。
- `node scripts/verify.cjs`：51 项通过，0 失败；`node --test service/tests/*.test.mjs`：21 项通过，0 失败。
- Chrome 与 Edge 桌面版均在独立临时测试 profile 中做了真实扩展页验证：从便签记录打开 Document Picture-in-Picture 浮窗、编辑原记录、勾选待办、关闭浮窗后回到对应日期/记录，并取消置顶；验证数据保存在原 IndexedDB 记录中。
- 置顶面板排版复测：两浏览器中标题栏约 41 CSS px；随记完成控件与空状态均确实隐藏；100 字符正文编辑区从约 85 px 缩至 32 px；待办仍显示完成控件；无置顶记录时空状态约 38 px，不再撑满列表。
- 置顶 ID 仅保存在本机 IndexedDB 的 UI 元数据中，不进入便签 revision、同步 outbox、备份或飞书内容；未增加扩展权限，也未提升版本号。关闭来源浏览器页时，浏览器会同时关闭该浮窗。
- 以上是本机桌面 Chrome/Edge 的实测；其他 Chromium 衍生浏览器及移动端是否暴露 Document Picture-in-Picture API，尚未逐一验收。

## 2026-10-19：明确提交便签草稿

- 新建输入与已有正文编辑现在先写入 IndexedDB 的本机 `meta` 草稿；只有点击“记下来”/“保存修改”才写入正式 entries 与 outbox。完成勾选、删除等独立操作不会捎带提交正文草稿。
- 置顶浮窗也采用同一规则；点击“保存修改”才提交正文。关闭/取消置顶会将可恢复草稿转回侧栏；草稿不进入 Markdown/JSON 日档、导出备份或飞书。
- `node scripts/sync-edge.cjs`、`node scripts/verify.cjs`：51 项通过；`node --test service/tests/*.test.mjs`：21 项通过；`node --check scripts/browser-notes-smoke.cjs` 通过。
- `scripts/browser-notes-smoke.cjs` 已扩展覆盖新建草稿、提交前 entries/outbox 不变、刷新恢复、浮窗草稿保存/返回侧栏及显式提交；本轮未运行真实 Chrome/Edge 自动化：本机未发现 Playwright 模块。故 UI 行为仍需用户重载扩展后实测。
- 本次仅更新扩展代码与说明；未提升版本号、制作 ZIP 或部署 Worker。

## 复现

扩展本体无需 npm 安装。可选浏览器自动化：在开发目录外安装 playwright-core，指定模块路径，然后逐个运行（不要并发操作原生目录弹窗）：

```powershell
$env:PLAYWRIGHT_MODULE='实际的 playwright-core 模块目录'
node scripts/browser-notes-smoke.cjs
node scripts/browser-notes-smoke.cjs --edge
node scripts/browser-notes-smoke.cjs --pick-folder
node scripts/browser-notes-smoke.cjs --edge --pick-folder
```

`--pick-folder` 会创建独立测试目录、操控该测试浏览器的系统选择器；首次新标签页和文件许可确认可由测试人员完成。不要把此脚本用于日常 profile。完成后关闭的仅为脚本创建的浏览器上下文。

## 发布边界

3.1.0 新增 alarms 和按连接请求的可选服务来源权限；无扩展前端依赖。运行时 Secret 不写入仓库，示例只有占位符，测试令牌是假数据。没有提供新 Windows 更新包，因此没有要求双击 PS1；直接在原路径重载扩展。详细行为、备份和文件目录边界见 `DAILY-NOTES.md`。
