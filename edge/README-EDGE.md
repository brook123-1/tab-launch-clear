# Tab-Launch&Clear for Microsoft Edge

这是可直接带到其他 Windows 电脑使用的 Microsoft Edge 本地扩展版本。

## 安装

1. 把整个 `Tab-Launch&Clear_edge` 文件夹复制到公司电脑的本地磁盘；不要只复制其中某几个文件。
2. 用 Edge 打开 `edge://extensions`。
3. 打开页面左下角的 **开发人员模式**。
4. 点击 **加载解压缩的扩展**。
5. 在文件选择器中选择本文件夹内的 `extension` 文件夹（其中必须能看到 `manifest.json`）。
6. 打开一个新标签页，即可使用 Tab-Launch&Clear。

## 更新或排查

- 修改文件后，在 `edge://extensions` 点击扩展卡片上的“重新加载”。
- 若新标签页没有被替换，请先停用其他会接管新标签页的扩展。
- 如果“开发人员模式”无法打开或“加载解压缩的扩展”不可用，这通常是公司的 Edge 管理策略限制；请向 IT 申请允许安装该本地扩展。不要尝试绕过公司策略。

## 内容

```text
extension/        Edge 实际加载的扩展目录
LICENSE           上游 MIT 许可证
README-EDGE.md    本说明文件
```

此版本为本地加载版：快捷网址和“Saved for later”数据保存在该电脑的 Edge 扩展存储中，不随 U 盘自动迁移。
