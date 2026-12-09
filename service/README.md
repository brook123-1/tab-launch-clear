# 可选飞书每日便签服务

本组件独立于扩展，本地便签不依赖它。当前代码及模拟测试已完成；**尚未在真实 Cloudflare 账户部署，尚未连接真实飞书账户**。模拟成功不代表真实飞书验收通过。

## 部署与账号前提

需要可部署 Workers + SQLite-backed Durable Objects 的 Cloudflare 账户，以及有权创建/使用飞书自建应用并批准相应权限的飞书账户/组织。不要假设个人飞书账号必然具有此权限。Cloudflare 费用与额度由账户方案决定，不保证永久免费；没有本轮指定部署目标，因此未开启付费、未修改其他项目服务。

服务只使用飞书 user access token 操作授权用户已有的固定文件夹。tenant token 对既有目录存在限制，不能通过填文件夹 URL 代替真实授权。创建文档、目录枚举、块读取/追加和用户身份必须获准。开发者控制台需开通并发布/审批：

- `docx:document`：读取、新建云文档与追加内容。
- `drive:drive:readonly`：校验用户对既有目录的访问、列出候选文档以处理未知结果。
- `contact:user.base:readonly`：识别授权用户，绑定集合所有者。
- OAuth `offline_access`：获取可刷新授权。

实际可用性以飞书应用类型、租户审批、授权弹窗及接口返回为准；未审批时不要用更大的权限绕过。

## 最短接入流程

1. 飞书中预建一个专用文件夹，复制完整链接；创建上述应用，取得 App ID、App Secret。Secret 只在自己的 Cloudflare secret 配置中输入，**不要发到聊天、写入扩展或提交仓库**。
2. 在 `service/` 执行 `npm install`。建议复制 `wrangler.jsonc` 为 `wrangler.local.jsonc`（已在 `.gitignore` 中忽略），在本地副本中填写真实服务名称、`FEISHU_APP_ID` 和 `COLLECTION_ID`（切勿提交真实标识到仓库）；集合标识生成一次后固定，不含个人信息。公司与家里共用这个部署，不各部署一套隐藏集合。`npm run check`、`npm test` 后按目标账户执行 `npx wrangler login`。
3. 用 `npx wrangler secret put FEISHU_APP_SECRET -c wrangler.local.jsonc` 存飞书 Secret，用 `npx wrangler secret put ADMIN_TOKEN -c wrangler.local.jsonc` 存至少 32 字符的随机管理员凭证。执行 `npx wrangler deploy -c wrangler.local.jsonc`。不要把真实配置复制回示例文件；本地开发使用忽略的 `.dev.vars`，格式见 `.env.example`。
4. 飞书应用安全设置中添加精确回调 `https://你的服务/oauth/callback`。打开同服务 `/admin`，输入管理员凭证解锁；填写 HTTPS 根地址、固定文件夹完整链接及允许的扩展来源。扩展来源为 `chrome-extension://` 加 Chrome/Edge 扩展详情页各自 32 位 ID。两台电脑 ID 可以不同，分别列入。
5. 管理页获取授权链接，用同一个飞书账号授权，返回刷新状态。服务实际枚举文件夹确认访问权，绑定该账号。为家里和公司分别生成一次性配对码（10 分钟有效、各只能用一次）。扩展便签设置填写同一个服务 HTTPS 地址及自己的配对码，同意仅此服务的可选联网权限。
6. 先用非敏感测试文字完成下方真实验收，再正式记录。撤销设备在管理页进行；扩展“断开连接”必须获得服务端撤销确认，离线时会提示管理员处理。换机先撤销旧设备，再新配对。飞书授权失效只需在管理页重新授权同一账号，然后重试；设备令牌本身失效才需撤销并重新配对。

固定文件夹和服务 URL 首次配置后不可原地更改，避免离线旧队列写错集合。迁移到另一目标请独立部署新的集合，保留旧部署和文档；原内容不会搬迁或删除，切换前应完成/导出旧队列。不要直接修改旧部署的 COLLECTION_ID，否则它指向新的日索引。

## 持久化、安全与范围

一个部署控制的 COLLECTION_ID 对应一个 Durable Object。SQLite-backed DO 存储保存单日日索引、设备归属、操作意图、授权、同步映射与基线；只用强一致事务 API，不以 worker 内存为唯一事实来源。服务绑定由部署决定，客户端不能传 owner/collection 选择写到别的集合。

设备与一次性码保存 SHA-256 摘要；管理员凭证、App Secret 用平台 secrets。飞书刷新令牌轮换记录意图，结果未知不重用旧 refresh token，要求重新 OAuth。OAuth state 单次、10 分钟、绑定配置版本；拒绝其他账号接管已有集合。CORS 限制来源但不是身份认证，所有业务接口另验 Bearer 设备令牌。管理凭证只留管理页内存，刷新即清除。

`/health` 匿名仅返回版本；`/pair` 仅能消费有效一次性码；`/sync`、`/daily`、`DELETE /device` 必须设备认证。管理员接口 `/admin/status|config|oauth|pair|revoke|resolve` 必须独立管理员凭证。不记录正文、密钥或请求体日志；错误不泄漏 upstream 原响应和堆栈。DO 存储含笔记正文和授权，访问 Cloudflare 控制台也应做好账号保护；不要启用包含请求体的额外日志。

## 幂等、手机编辑与剩余边界

- 持久化集合级租约、事务、fencing 保护同一天首次创建；第二设备稍后退避重试。Park/Resume 与该队列无关。
- 创建文档 API 没有可用的 client_token。先存创建意图，再调用；已确认即存 documentId，不再依赖标题。相同标题不代表同一集合：若已有候选，或请求结果未知，即暂停，请管理员核对后绑定已有文档，不盲目重建。
- 块追加使用官方 client_token，并在操作意图中持久化；返回丢失先读取内容定位短校验码，再核对正文和勾选状态。无法唯一确认则暂停。正文不夹带完整设备/记录 UUID。分区用自然标题，文档标题为 `YYYY-MM-DD 每日便签`。
- 每条本机记录只确认对应修订号；重复确认不再写入。正文基线变化报冲突。不能证实 revision 参数具有所需原子 CAS，因此**不 PATCH/替换/删除任何已上传正文块**，本机后续修改追加带标注的修订，最新版本插入所属分区前部；用户输入使用红色，系统状态/修订说明及顺延信息使用灰色，时间/设备/校验码为灰色斜体辅助信息，旧版原文保留。修订是可见行为，不是无痕云端更新。手机在检查后又改旧块也不会被追加操作覆盖。
- 由于云端块不原地更新，当前“最新内容优先”是分区内新修订置前、旧版本留在后方，并非动态重建的单一当前状态/折叠历史视图；后者必须先有可验证的原子更新策略或另建快照数据模型，不能以风险性覆盖来模拟。
- 手机新增、另一设备正文不动；本机删除只是追加已删除状态，撤销仍可追加新修订。手机删除文档或分区时暂停，不自动建新替代品。
- 默认自动同步只重试网络/限流；401 要重新授权，403/参数错误暂停，409 等管理员处理。点“立即同步”会重新请求协调层，但不等于允许覆盖云端；协调层仍执行全部基线/未知结果检查。
- 未知结果在 `/admin` 中处理：有文档选“绑定已存在的同日文档”；确实没有结果且已核对时才选“允许重新发送”；手机冲突选“保留手机原文，允许追加修订”。后者需填管理状态/本地备份可查的设备与便签 ID。处理后回插件立即同步。
- 跨服务没有天然 exactly-once。客户端请求超时后服务器可能仍完成；DO 长操作可能超过租约，后续只对账，不盲目重建。管理员确认无结果后显式重试仍有极端晚到边界，必须先核对飞书。不要手工删除 DO 日索引来“清缓存”。

单条最大 12,000 字符；HTTP JSON 上限 128 KiB，避免中文 UTF-8 在常见 32 KiB 限制下误拒绝。长正文拆成较小 text_run，不拆成多个重复便签。

## 开发与真实验收清单

```powershell
cd service
npm run check
npm test
# 仅编译打包检查，不部署：
npx wrangler deploy --dry-run --outdir .wrangler/dry-run
```

目前测试是本地假飞书 API/持久存储仿真，不是账号联调。部署后必须补测：同日两设备同时首次同步只有一份文档；中文多行正文；修改/勾选/撤销只追加本条修订；手机新增及改原块保护；离线旧日期；文档改名与手动删除；OAuth 到期/撤销、403、429；创建/追加返回丢失后的管理恢复；手机阅读排版。确认这些之前不能称为飞书完整验收。

## 官方接口依据

- [创建文档](https://open.feishu.cn/document/server-docs/docs/docs/docx-v1/document/create)：title、folder_token；官方 Go SDK CreateDocumentReqBody 没有 client_token，且注释说明 tenant token 的既有文件夹限制。
- [创建嵌套块](https://open.feishu.cn/document/server-docs/docs/docs/docx-v1/document-block-children/create)：client_token、document_revision_id 为请求参数；children、index 为正文。该参数不是已证明的 compare-and-swap。
- [用户 OAuth 凭证](https://open.feishu.cn/document/authentication-management/access-token/get-user-access-token)、[刷新凭证](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/refresh-user-access-token)。实现使用 authen/v2/oauth/token，申请 offline_access。
- [飞书官方 Go SDK docx 模型](https://github.com/larksuite/oapi-sdk-go/blob/v3_main/service/docx/v1/model.go)、[drive 模型](https://github.com/larksuite/oapi-sdk-go/blob/v3_main/service/drive/v1/model.go)：核对请求字段、分页字段和权限说明。
- [Cloudflare SQLite DO](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)、[DO 费用](https://developers.cloudflare.com/durable-objects/platform/pricing/)：使用持久对象并非普通无状态 worker 全局变量，也不承诺永久零费用。
