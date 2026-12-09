# Tab-Launch&Clear

[English](README.md)

**一个本地优先（Local-First）的 Chrome / Microsoft Edge 新标签页工作台：按工作区管理标签页、安全收起与恢复上下文、用 `Ctrl/Cmd+K` 全局召回，并内置支持本地文件夹导出与可选飞书同步的「今日便签」。**

Tab-Launch&Clear 基于开源项目 [Tab Out](https://github.com/zarazhangrui/tab-out) 深度演进而来，坚持「无构建步骤、无需注册账号、不强制依赖云端服务」的设计：安装即用，所有标签页、工作区和便签数据默认只保存在你自己的浏览器本地。

## 界面概览

![Tab-Launch&Clear 仪表盘界面](docs/images/preview-dark.png)

- **左侧浮动标签【今日便签】**：一键展开每日事项抽屉，支持工作与个人分区、任务清单、草稿防丢、日历追溯，以及可选的本地文件夹自动备份和飞书云文档（个人 SNS/协作空间）同步。
- **中间主体【工作区控制台】**：
  - **顶部**：工作区切换（自定义工作区/待整理 Inbox）、Beijing 时钟、日夜主题切换与中/英/日语言选项。
  - **工作区状态与快捷操作**：支持对当前打开的标签进行安全暂存（Park）与恢复（Resume），隔离多任务场景。
  - **全局召回搜索栏 (`Ctrl/Cmd+K`)**：秒级搜索打开的标签页、已保存链接、快照与本地 30 天浏览历史。
  - **快捷入口与会话快照**：配置常用网址分组，或将当前网页集合保存为可随时一键恢复的命名会话。
- **右侧侧边栏【历史记录】**：快速展开最近 7 天的本地浏览足迹，按天回溯查阅，无需跳转到繁琐的浏览器历史页面。

## 核心功能

### 1. 工作区与标签页上下文管理
- **物理标签页归属**：每个打开的标签页都可归属到指定工作区，可在「全部」「待整理（Inbox）」与自定义工作区之间切换。运行时 `tabId` 仅保存在 `chrome.storage.session`，所有上下文变更由 [background.js](extension/background.js) 串行队列执行。
- **安全 Park（收起）与 Resume（恢复）**：
  - **收起（Park）**：必须先把完整快照写入本地存储并校验成功，才会关闭对应标签页（单次最多 500 个，每个工作区保留最近 20 份快照）；默认保护固定标签页和其他工作区的标签页。
  - **恢复（Resume）**：恢复前预览「已打开 / 待打开 / 缺失」明细，优先复用当前窗口中未分配的同 URL 页面，绝不抢占其他工作区已有的页面；若中途部分失败，可安全重试而不重复打开。
- **域名卡片与快捷入口**：按域名整理当前标签页、识别重复标签（`2x` 徽标）、清理邮箱未读数等标题噪音、置顶常用快捷网址、保存「稍后阅读」清单，并支持通过 `config.local.js` 配置个人常驻站点分组。
- **命名会话与 7 天历史**：保存可复用的网页集合（最多 200 个 URL），并在右侧抽屉中直接按天浏览最近 7 天的本地浏览历史。
- **全局召回（`Ctrl/Cmd+K`）**：一站搜索当前标签页、快捷网址、稍后阅读及已归档链接、命名会话、已收起快照和最近 30 天本地历史，也可直接发起网页搜索。
- **日/夜主题与三语界面**：支持暖白纸张（日间）与深灰夜色（夜间）主题，以及简体中文、English、日本語切换。

### 2. 今日便签、置顶浮窗与本地目录备份
- **左侧「今日便签」抽屉**：区分「工作事项」与「个人随记」，支持普通随记和可勾选待办；按配置时区（默认上海时区）切分每天记录，带月历视图与全文检索，支持手动挑选昨日未完成待办顺延至今天。
- **草稿与正式提交分离**：新建或修改正文时约 350ms 自动保存为 IndexedDB 中的**本机恢复草稿**，不会污染导出或云同步；只有点击「记下来」（`Ctrl/Cmd+Enter`）或「保存修改」才会成为正式记录。
- **置顶便签板（Document Picture-in-Picture）**：在支持该 API 的桌面版 Chrome / Edge 中，可将任意便签或待办钉入全局置顶浮窗，边看其他网页边勾选完成或记录想法。
- **可选本地文件夹同步**：通过浏览器原生目录授权，自动在指定文件夹下生成可直接阅读的 `YYYY-MM-DD.md`、可恢复的 `YYYY-MM-DD.json` 及完整性索引 `index.json`。若检测到你在外部手工改过 Markdown，会提示冲突而不会静默覆盖。

### 3. 可选多设备飞书同步（`service/`）
- **默认完全关闭**：不连接飞书时，所有本地功能和本地文件夹导出均正常可用。
- 如需将公司电脑与家里电脑的「今日便签」汇总到同一份飞书云文档（每天自动创建 `YYYY-MM-DD 每日便签`），可自行部署 [service/](service/README.md) 中的 Cloudflare Worker + Durable Object 协调服务。
- 采用**非破坏性追加机制**：新修订插入对应分区顶部（用户输入为红色，系统状态与校验信息为灰色斜体，保留旧版本追溯），不会静默覆盖你在飞书手机端做过的修改。

## 隐私与数据边界

| 功能模块 | 数据存储位置 | 是否会离开你的设备？ |
| --- | --- | --- |
| 工作区、快捷网址、会话与收起快照 | 浏览器 `chrome.storage.local` 与 `chrome.storage.session` | **否**（除非你自己点击导出 JSON 备份） |
| 今日便签、草稿与置顶板状态 | 浏览器 IndexedDB（`schema 1`） | **否** |
| 本地文件夹导出（Markdown / JSON） | 你手动授权的本地文件夹（File System Access API） | **否** |
| 网站图标与界面字体 | 浏览器内置 `/_favicon/` 接口与本机系统字体 | **否**（无 Google 图标或字体外链请求） |
| 可选飞书同步服务（`service/`） | 你自己部署的 Cloudflare Worker + 你的飞书云空间文件夹 | **仅在你主动配对启用时**（只同步已提交便签，不含草稿、标签页、快捷网址或浏览历史） |

更多安全与隐私边界说明请参见 [PRIVACY.md](PRIVACY.md) 与 [SECURITY.md](SECURITY.md)。

## 整体架构

```mermaid
flowchart LR
    UI["新标签页前端 (extension/ & edge/extension/)"] -->|"串行队列操作"| BG["后台 Service Worker (context-core.js)"]
    BG -->|"运行时 tabId 归属"| SS["chrome.storage.session"]
    BG -->|"工作区 / 快照 / 快捷网址"| LS["chrome.storage.local"]
    UI -->|"便签与草稿 (NotesStore)"| IDB["IndexedDB (便签库与同步队列)"]
    UI -->|"Document PiP"| PIP["置顶便签浮窗"]
    IDB -->|"File System Access"| FS["本地文件夹 (.md / .json)"]
    IDB -.->|"可选：显式配对后触发"| CF["自托管 Cloudflare Worker (service/)"]
    CF -.->|"OAuth + 追加写块"| FEI["飞书每日便签文档"]
```

延伸阅读：[3.0 架构说明](docs/ARCHITECTURE-3.0.md)、[今日便签使用说明](docs/DAILY-NOTES.md)、[便签设计决策](docs/DAILY-NOTES-DECISION.md)、[飞书服务端接入说明](service/README.md)。

## 安装方式（Chrome 与 Microsoft Edge）

要求桌面版 **Chrome 112+** 或 **Microsoft Edge 112+**（建议使用较新正式版以获得 Document Picture-in-Picture 与本地文件夹授权支持）。

### 方式一：直接下载安装包（推荐日常使用，无需任何开发环境）
1. 前往本仓库的 [Releases 页面](https://github.com/brook123-1/tab-launch-clear/releases) 下载对应版本的 `Tab-out-Chrome-*.zip` 或 `Tab-out-Edge-*.zip`。
2. 右键压缩包选择**全部解压缩**，放到一个以后不会轻易移动或删除的固定目录（例如 `文档\Tab-Launch-Clear`）。
3. 打开浏览器的扩展管理页：Chrome 访问 `chrome://extensions`，Edge 访问 `edge://extensions`，并打开右上角**开发者模式**。
4. 点击**加载已解压的扩展程序**（或“加载未打包的扩展程序”），选择解压后包含 `manifest.json` 的 `extension` 文件夹。
5. 新建一个标签页即可开始使用；若浏览器询问是否保留新标签页更改，点击保留。

### 方式二：克隆源码加载（适合开发者）
```bash
git clone https://github.com/brook123-1/tab-launch-clear.git
```
- Chrome 加载仓库下的 `extension/` 文件夹。
- Edge 加载仓库下的 `edge/extension/` 文件夹（两者功能一致，仅 Edge 版的命令中心网页搜索默认使用 Bing，Chrome 版使用 Google）。

### 已有旧版本时如何更新（保留全部数据）
- **千万不要先卸载旧扩展**（卸载会清空浏览器的 `chrome.storage.local` 和 IndexedDB 数据）。
- 将新版本文件直接覆盖复制到**原来加载的同一个目录路径**，注意保留你原有的 `config.local.js`。
- 回到 `chrome://extensions` 或 `edge://extensions` 点击该扩展卡片上的**重新加载**按钮即可。
- 建议定期在主界面点击**备份**导出工作区数据，并在便签设置中导出便签备份。

## 开发与自检

浏览器扩展本体没有任何构建工具或第三方 npm 运行时依赖，本机安装 Node.js（20+ / 22+）即可运行全部自动化校验：

```bash
# 修改 extension/ 后，同步共享代码到 edge/extension/（会保留 Edge 独立标识和 config.local.js）
node scripts/sync-edge.cjs

# 运行语法检查、Manifest 校验、本地资源检查、Chrome/Edge 一致性比对及 51 项单元测试
node scripts/verify.cjs

# 运行飞书协调服务端的 21 项单元测试
node --test service/tests/*.test.mjs
```

真实浏览器手测清单见 [3.0 验证记录](docs/VERIFICATION-3.0.md) 与 [3.1 验证记录](docs/VERIFICATION-3.1.md)。

## 已知边界与限制

- **Resume（恢复）**：在当前窗口恢复唯一的 URL，不还原多窗口排版、重复标签副本、网页表单填写内容或滚动条位置。
- **数量上限**：单次 Park 最多处理 500 个标签页；命名会话最多保存 200 个 URL。
- **排除页面**：无痕/隐私窗口及浏览器内部页面（`chrome://`、`edge://`）不会纳入工作区管理。
- **重启后恢复归属**：浏览器重启后 `tabId` 会重新分配，扩展会依据无歧义的 URL 提示自动恢复工作区归属；同一网址跨多个工作区出现时，会保守留待人工移动。

## 开源协议与致谢

- 本项目基于 [MIT License](LICENSE) 开源。
- 衍生自 Zara Zhang 创作的 [Tab Out](https://github.com/zarazhangrui/tab-out)（`Copyright (c) 2026 Zara Zhang`），所有分发副本均保留上游 MIT 版权声明。
