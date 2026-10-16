# 每日便签：实现决策（2026-10-16）

版本采用 3.1.0。原工作区 schemaVersion=3 不变；便签使用独立的 IndexedDB schema 1。便签不随工作区切换。

- 浏览器：IndexedDB 为记录、发件队列、文件授权句柄提供结构化克隆和跨页面事务。每条记录乐观版本检查；竞争修改保留草稿，不整页覆盖。带入使用来源与目标日的唯一标识，历史事实留在原日期。
- 文件：用户点击 File System Access 目录选择器；句柄只入 IndexedDB。Web Locks 串行同源页面写盘。每日 JSON 与 Markdown 分别在 close 后校验，再更新索引；写前对比保存哈希，检测外部改动。持久写入意图支持中断后识别本次已写文件。文件权限不等于永久授权。
- 飞书：可选 Cloudflare Worker + SQLite-backed Durable Object。一个部署对应一个稳定日记集合；设备令牌绑定集合和本机身份。采用飞书 user OAuth，适配用户已有目录；App Secret 和飞书长效授权只在可选服务端。未部署、未授权时全部本地功能可用。
- 并发：云端日索引与操作意图持久化；文档创建没有官方幂等参数，结果未知时先对账，无法确认即暂停并提供管理员恢复入口。块创建使用官方 client_token 语义，保留稳定操作标识。不承诺跨服务 exactly-once。
- 手机保护：不能证实文档 revision 参数是原子 CAS，因此不无条件改写已上传正文。修订采用追加，并检查最近基线；手机改变原记录时保留双方内容并暂停该记录。新增的手机段落和其他设备内容不动。
- 后台：便签用自己的同步租约和持久队列；不进入标签页 context 队列。停止输入约 4 秒触发，MV3 alarms 补偿页面关闭和重启。只有实际确认的版本才显示已同步。
- 权限：新增 alarms；联网为可选 HTTPS 主机权限，仅在用户连接服务时请求该服务来源。原标签/历史不会进入便签请求或备份。没有新增扩展构建步骤。

依据：[Chrome 文件系统](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access)、[目录授权生命周期](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api)、[MV3 生命周期](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)、[Cloudflare SQLite 持久化](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)、[Cloudflare 计费与额度](https://developers.cloudflare.com/durable-objects/platform/pricing/)。飞书接口证据、恢复边界和接入步骤详见可选服务说明。Cloudflare 有账户与额度条件，不承诺永久免费，不在本轮擅自部署或开启付费。
